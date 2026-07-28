from __future__ import annotations

import time
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException

from app.core.supabase_client import supabase_admin


PAGE_SIZE = 1000
QUERY_RETRY_ATTEMPTS = 3
QUERY_RETRY_DELAY_SECONDS = 0.35
RESET_BLOCKED_RUN_STATUSES = {"queued", "clustering", "optimizing", "running"}
RESET_BLOCKED_ROUTE_STATUSES = {
    "pending_driver_confirmation",
    "confirmed",
    "dispatched",
    "in_progress",
    "pickup_completed",
    "completed",
}
RESET_BLOCKED_EXECUTION_STATUSES = {"in_progress", "completed", "interrupted"}
RESET_BLOCKED_JOB_STATUSES = {"assigned", "dispatched", "completed"}
RESET_INACTIVE_RUN_STATUSES = {"cancelled", "superseded"}


def _execute_with_retry(query, action_label: str):
    last_error = None

    for attempt in range(1, QUERY_RETRY_ATTEMPTS + 1):
        try:
            return query.execute()
        except (httpx.HTTPError, TimeoutError) as error:
            last_error = error
            if attempt == QUERY_RETRY_ATTEMPTS:
                break
            time.sleep(QUERY_RETRY_DELAY_SECONDS * attempt)

    raise HTTPException(
        status_code=503,
        detail=f"Temporary data service issue while {action_label}. Please try again.",
    ) from last_error


def _fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(
            start,
            start + PAGE_SIZE - 1,
        )

        if order_by:
            query = query.order(order_by)

        response = _execute_with_retry(query, f"fetching rows from {table_name}")
        batch = response.data or []
        rows.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    return rows


def _build_node_map():
    nodes = _fetch_all_rows(
        "pickup_nodes",
        "id,node_code,node_name,address,service_area,latitude,longitude",
    )
    return {str(node["id"]): node for node in nodes}


def _normalize_datetime(value):
    if not value:
        return None

    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).isoformat()

    return str(value)


def _normalize_date(value):
    if value is None:
        return None
    return str(value)


def _serialize_pickup_job(job, node):
    node = node or {}
    return {
        "id": str(job["id"]),
        "job_code": job["job_code"],
        "node_code": node.get("node_code") or "-",
        "node_name": node.get("node_name") or "-",
        "location": node.get("address") or "-",
        "service_area": node.get("service_area"),
        "service_date": _normalize_date(job.get("service_date")),
        "estimated_bag_count": int(job.get("estimated_bag_count") or 0),
        "request_status": job.get("request_status") or "draft",
        "optimization_status": job.get("optimization_status") or "waiting",
        "priority": job.get("priority") or "normal",
        "notes": job.get("notes"),
        "latitude": float(node["latitude"]) if node and node.get("latitude") is not None else 0.0,
        "longitude": float(node["longitude"]) if node and node.get("longitude") is not None else 0.0,
        "created_at": _normalize_datetime(job.get("created_at")),
    }


def list_pickup_jobs():
    # Database-backed contract for Pick Up Data.
    # Optimization flow beyond queueing is still being finalized in the route foundation.
    jobs = _fetch_all_rows("pickup_jobs", order_by="service_date")
    node_map = _build_node_map()

    serialized = []
    for job in jobs:
        node = node_map.get(str(job.get("pickup_node_id")))
        serialized.append(_serialize_pickup_job(job, node))

    serialized.sort(
        key=lambda item: (
            item["service_date"] or "",
            item["created_at"] or "",
            item["job_code"],
        ),
        reverse=True,
    )
    return serialized


def get_pickup_job_detail(job_code: str):
    query = (
        supabase_admin.table("pickup_jobs")
        .select("*")
        .eq("job_code", job_code)
        .single()
    )
    response = _execute_with_retry(query, "fetching pickup job detail")
    job = response.data

    if not job:
        raise HTTPException(status_code=404, detail="Pickup job not found")

    node_query = (
        supabase_admin.table("pickup_nodes")
        .select("id,node_code,node_name,address,service_area,latitude,longitude")
        .eq("id", job["pickup_node_id"])
        .single()
    )
    node_response = _execute_with_retry(node_query, "fetching pickup node detail")

    return _serialize_pickup_job(job, node_response.data)


def queue_pickup_jobs(job_codes: list[str]):
    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code")
        .in_("job_code", job_codes)
    )
    existing_response = _execute_with_retry(existing_query, "loading pickup jobs for queueing")
    existing_jobs = existing_response.data or []
    existing_codes = {job["job_code"] for job in existing_jobs}
    missing_codes = [job_code for job_code in job_codes if job_code not in existing_codes]

    if missing_codes:
        raise HTTPException(
            status_code=404,
            detail=f"Pickup job not found: {', '.join(missing_codes)}",
        )

    update_query = (
        supabase_admin.table("pickup_jobs")
        .update(
            {
                "optimization_status": "waiting",
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .in_("job_code", job_codes)
    )
    _execute_with_retry(update_query, "queueing pickup jobs")

    return {
        "message": "Pickup jobs queued for optimization",
        "queued_job_codes": job_codes,
        "total_queued": len(job_codes),
    }


def _load_reset_safety_context(service_date: str, existing_jobs: list[dict]):
    run_rows = _execute_with_retry(
        supabase_admin.table("optimization_runs")
        .select("id,run_code,run_status,service_date")
        .eq("service_date", service_date),
        "loading optimization runs for reset safety check",
    ).data or []
    run_ids = [row["id"] for row in run_rows]
    route_rows = []
    if run_ids:
        route_rows = _execute_with_retry(
            supabase_admin.table("routes")
            .select("id,route_code,route_status,optimization_run_id")
            .in_("optimization_run_id", run_ids),
            "loading routes for reset safety check",
        ).data or []

    route_ids = [row["id"] for row in route_rows]
    job_ids = [row["id"] for row in existing_jobs]
    execution_rows = []
    route_issue_rows = []
    job_issue_rows = []
    if route_ids:
        execution_rows = _execute_with_retry(
            supabase_admin.table("route_executions")
            .select("id,route_id,execution_status")
            .in_("route_id", route_ids),
            "loading route executions for reset safety check",
        ).data or []
        route_issue_rows = _execute_with_retry(
            supabase_admin.table("issues")
            .select("id,route_id,pickup_job_id")
            .in_("route_id", route_ids),
            "loading route issues for reset safety check",
        ).data or []
    if job_ids:
        job_issue_rows = _execute_with_retry(
            supabase_admin.table("issues")
            .select("id,route_id,pickup_job_id")
            .in_("pickup_job_id", job_ids),
            "loading pickup job issues for reset safety check",
        ).data or []

    blocked_runs = [
        row
        for row in run_rows
        if str(row.get("run_status") or "").lower() in RESET_BLOCKED_RUN_STATUSES
    ]
    blocked_routes = [
        row
        for row in route_rows
        if str(row.get("route_status") or "").lower() in RESET_BLOCKED_ROUTE_STATUSES
    ]
    blocked_executions = [
        row
        for row in execution_rows
        if str(row.get("execution_status") or "").lower() in RESET_BLOCKED_EXECUTION_STATUSES
    ]
    blocked_jobs = [
        row
        for row in existing_jobs
        if str(row.get("optimization_status") or "").lower() in RESET_BLOCKED_JOB_STATUSES
    ]
    issue_rows_by_id = {
        str(row.get("id")): row
        for row in route_issue_rows + job_issue_rows
        if row.get("id")
    }
    issue_rows = list(issue_rows_by_id.values())
    blockers = []
    if blocked_runs:
        blockers.append(
            {
                "type": "active_optimization_run",
                "count": len(blocked_runs),
                "run_codes": [row.get("run_code") for row in blocked_runs[:10]],
            }
        )
    if blocked_routes:
        blockers.append(
            {
                "type": "active_or_completed_route",
                "count": len(blocked_routes),
                "route_codes": [row.get("route_code") for row in blocked_routes[:10]],
            }
        )
    if blocked_executions:
        blockers.append(
            {
                "type": "route_execution",
                "count": len(blocked_executions),
                "route_ids": [row.get("route_id") for row in blocked_executions[:10]],
            }
        )
    if blocked_jobs:
        blockers.append(
            {
                "type": "assigned_dispatched_or_completed_job",
                "count": len(blocked_jobs),
                "job_codes": [row.get("job_code") for row in blocked_jobs[:10]],
            }
        )
    if issue_rows:
        blockers.append(
            {
                "type": "route_or_pickup_issue",
                "count": len(issue_rows),
                "issue_ids": [row.get("id") for row in issue_rows[:10]],
            }
        )

    safety = {
        "service_date": service_date,
        "optimization_runs": len(run_rows),
        "pickup_jobs": len(existing_jobs),
        "routes": len(route_rows),
        "route_executions": len(execution_rows),
        "issues": len(issue_rows),
        "blockers": blockers,
    }
    return {
        "safety": safety,
        "runs": run_rows,
        "routes": route_rows,
    }


def _supersede_optimization_runs(run_rows: list[dict], *, service_date: str, reason: str, actor: str | None, reset_at: str):
    superseded_runs = [
        row
        for row in run_rows
        if str(row.get("run_status") or "").lower() not in RESET_INACTIVE_RUN_STATUSES
    ]
    run_ids = [row["id"] for row in superseded_runs]
    if not run_ids:
        return []

    _execute_with_retry(
        supabase_admin.table("optimization_runs")
        .update(
            {
                "run_status": "superseded",
                "queued_task": None,
                "worker_started_at": None,
                "worker_heartbeat_at": None,
                "finished_at": reset_at,
            }
        )
        .in_("id", run_ids),
        "superseding optimization runs for batch reset",
    )

    audit_rows = [
        {
            "optimization_run_id": row["id"],
            "event_type": "batch_reset_superseded",
            "message": f"Optimization run {row.get('run_code') or row['id']} superseded by batch reset",
            "payload_json": {
                "service_date": service_date,
                "previous_status": row.get("run_status"),
                "reason": reason,
                "actor": actor,
            },
        }
        for row in superseded_runs
    ]
    _execute_with_retry(
        supabase_admin.table("optimization_audit_logs").insert(audit_rows),
        "writing optimization reset audit log",
    )

    # Cached runs must be discarded so direct reads cannot keep returning a
    # pre-reset success/clustered snapshot after the database status changed.
    from app.services.optimization.state import _RUNS

    for row in superseded_runs:
        _RUNS.pop(row.get("run_code"), None)

    return superseded_runs


def _cancel_superseded_routes(route_rows: list[dict], superseded_run_ids: list[str], reset_at: str):
    route_ids = [
        row["id"]
        for row in route_rows
        if row.get("optimization_run_id") in superseded_run_ids
        and str(row.get("route_status") or "").lower() not in {"cancelled"}
    ]
    if not route_ids:
        return 0

    _execute_with_retry(
        supabase_admin.table("routes")
        .update({"route_status": "cancelled", "updated_at": reset_at})
        .in_("id", route_ids),
        "cancelling superseded routes for batch reset",
    )
    return len(route_ids)


def _insert_pickup_reset_audit_log(
    service_date: str,
    *,
    reason: str,
    actor: str | None,
    job_codes: list[str],
    superseded_run_codes: list[str],
    cancelled_routes: int,
    safety: dict,
):
    _execute_with_retry(
        supabase_admin.table("pickup_generation_audit_logs").insert(
            {
                "service_date": service_date,
                "action": "reset",
                "actor": actor,
                "reason": reason,
                "payload_json": {
                    "job_codes": job_codes,
                    "total_jobs": len(job_codes),
                    "superseded_run_codes": superseded_run_codes,
                    "cancelled_routes": cancelled_routes,
                    "safety": safety,
                },
            }
        ),
        "writing pickup batch reset audit log",
    )


def reset_pickup_batch(service_date: str, *, reason: str | None, actor: str | None = None):
    clean_reason = str(reason or "").strip()
    if not clean_reason:
        raise HTTPException(status_code=422, detail="A reason is required before resetting a pickup batch.")

    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code,optimization_status")
        .eq("service_date", service_date)
    )
    existing_jobs = _execute_with_retry(existing_query, "loading pickup batch for reset").data or []

    if not existing_jobs:
        raise HTTPException(status_code=404, detail="No pickup jobs found for the selected service date")

    reset_context = _load_reset_safety_context(service_date, existing_jobs)
    safety = reset_context["safety"]
    if safety["blockers"]:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "Pickup batch reset is blocked because optimization or route operations are already active, completed, or have issues.",
                "safety": safety,
            },
        )

    job_ids = [job["id"] for job in existing_jobs]
    job_codes = [job["job_code"] for job in existing_jobs]
    reset_at = datetime.now(timezone.utc).isoformat()
    superseded_runs = _supersede_optimization_runs(
        reset_context["runs"],
        service_date=service_date,
        reason=clean_reason,
        actor=actor,
        reset_at=reset_at,
    )
    superseded_run_ids = [row["id"] for row in superseded_runs]
    cancelled_routes = _cancel_superseded_routes(
        reset_context["routes"],
        superseded_run_ids,
        reset_at,
    )

    update_query = (
        supabase_admin.table("pickup_jobs")
        .update(
            {
                "optimization_status": "waiting",
                "locked_by_run_id": None,
                "updated_at": reset_at,
            }
        )
        .eq("service_date", service_date)
    )
    _execute_with_retry(update_query, "resetting pickup batch")
    superseded_run_codes = [row.get("run_code") for row in superseded_runs]
    _insert_pickup_reset_audit_log(
        service_date,
        reason=clean_reason,
        actor=actor,
        job_codes=job_codes,
        superseded_run_codes=superseded_run_codes,
        cancelled_routes=cancelled_routes,
        safety=safety,
    )

    return {
        "message": f"Pickup batch reset for {service_date}",
        "queued_job_codes": job_codes,
        "total_queued": len(job_ids),
        "superseded_run_codes": superseded_run_codes,
        "cancelled_routes": cancelled_routes,
        "safety": safety,
    }


def validate_pickup_batch(service_date: str):
    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code,request_status")
        .eq("service_date", service_date)
    )
    existing_jobs = _execute_with_retry(existing_query, "loading pickup batch for validation").data or []

    if not existing_jobs:
        raise HTTPException(status_code=404, detail="No pickup jobs found for the selected service date")

    draft_jobs = [job for job in existing_jobs if (job.get("request_status") or "draft") == "draft"]
    job_ids = [job["id"] for job in draft_jobs]
    job_codes = [job["job_code"] for job in draft_jobs]

    if draft_jobs:
        update_query = (
            supabase_admin.table("pickup_jobs")
            .update(
                {
                    "request_status": "validated",
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            .eq("service_date", service_date)
            .eq("request_status", "draft")
        )
        _execute_with_retry(update_query, "validating pickup batch")

    return {
        "message": f"Pickup batch validated for {service_date}",
        "queued_job_codes": job_codes,
        "total_queued": len(job_ids),
    }

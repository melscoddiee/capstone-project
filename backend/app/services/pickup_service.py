from __future__ import annotations

import time
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException

from app.core.supabase_client import supabase_admin


PAGE_SIZE = 1000
QUERY_RETRY_ATTEMPTS = 3
QUERY_RETRY_DELAY_SECONDS = 0.35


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


def reset_pickup_batch(service_date: str):
    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code,optimization_status")
        .eq("service_date", service_date)
    )
    existing_jobs = _execute_with_retry(existing_query, "loading pickup batch for reset").data or []

    if not existing_jobs:
        raise HTTPException(status_code=404, detail="No pickup jobs found for the selected service date")

    job_ids = [job["id"] for job in existing_jobs]
    job_codes = [job["job_code"] for job in existing_jobs]

    update_query = (
        supabase_admin.table("pickup_jobs")
        .update(
            {
                "optimization_status": "waiting",
                "locked_by_run_id": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .eq("service_date", service_date)
    )
    _execute_with_retry(update_query, "resetting pickup batch")

    return {
        "message": f"Pickup batch reset for {service_date}",
        "queued_job_codes": job_codes,
        "total_queued": len(job_ids),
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

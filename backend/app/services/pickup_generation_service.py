from __future__ import annotations

import time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from socket import gethostname
from uuid import uuid4

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.core.supabase_client import supabase_admin


PAGE_SIZE = 1000
QUERY_RETRY_ATTEMPTS = 3
QUERY_RETRY_DELAY_SECONDS = 0.35
LOCK_TTL_SECONDS = 600
LOCK_OWNER = f"{gethostname()}:{uuid4()}"
REGENERATE_BLOCKED_ROUTE_STATUSES = {"pending_driver_confirmation", "confirmed", "in_progress", "dispatched", "completed"}
REGENERATE_BLOCKED_EXECUTION_STATUSES = {"in_progress", "completed", "interrupted"}
VALID_WEEKDAYS = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
    "thrusday": 3,
}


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


def _is_unique_violation(error: Exception) -> bool:
    return getattr(error, "code", None) == "23505" or "duplicate key" in str(error).lower()


def _lock_key(service_date: date) -> str:
    return f"pickup-generation:{service_date.isoformat()}"


def _acquire_generation_lock(service_date: date) -> bool:
    response = _execute_with_retry(
        supabase_admin.rpc(
            "try_acquire_app_job_lock",
            {
                "p_lock_key": _lock_key(service_date),
                "p_ttl_seconds": LOCK_TTL_SECONDS,
                "p_locked_by": LOCK_OWNER,
            },
        ),
        "acquiring pickup generation lock",
    )
    return bool(response.data)


def _release_generation_lock(service_date: date) -> None:
    try:
        _execute_with_retry(
            supabase_admin.rpc(
                "release_app_job_lock",
                {
                    "p_lock_key": _lock_key(service_date),
                    "p_locked_by": LOCK_OWNER,
                },
            ),
            "releasing pickup generation lock",
        )
    except Exception as exc:  # pragma: no cover - cleanup guard
        print(f"[pickup-generation] failed to release lock for {service_date.isoformat()}: {exc}")


def _fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None, filters=None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)

        if filters:
            for filter_type, column_name, value in filters:
                if filter_type == "eq":
                    query = query.eq(column_name, value)
                elif filter_type == "in":
                    query = query.in_(column_name, value)

        if order_by:
            query = query.order(order_by)

        response = _execute_with_retry(query, f"fetching rows from {table_name}")
        batch = response.data or []
        rows.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    return rows


def _insert_rows_in_chunks(table_name: str, rows: list[dict], chunk_size: int = 200):
    inserted = []
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        try:
            response = _execute_with_retry(
                supabase_admin.table(table_name).insert(chunk),
                f"inserting rows into {table_name}",
            )
            inserted.extend(response.data or [])
        except APIError as error:
            if not _is_unique_violation(error):
                raise
            for row in chunk:
                try:
                    response = _execute_with_retry(
                        supabase_admin.table(table_name).insert(row),
                        f"inserting row into {table_name}",
                    )
                    inserted.extend(response.data or [])
                except APIError as row_error:
                    if not _is_unique_violation(row_error):
                        raise
    return inserted


def _delete_rows_in_chunks(table_name: str, column_name: str, ids: list[str], chunk_size: int = 200):
    deleted = 0
    for start in range(0, len(ids), chunk_size):
        chunk = ids[start : start + chunk_size]
        _execute_with_retry(
            supabase_admin.table(table_name).delete().in_(column_name, chunk),
            f"deleting rows from {table_name}",
        )
        deleted += len(chunk)
    return deleted


def parse_service_date(value: str | date):
    if isinstance(value, date):
        return value
    return datetime.strptime(str(value), "%Y-%m-%d").date()


def parse_iso_date(value: str | None):
    text = str(value or "").strip()
    if not text or text.lower() == "nan":
        return None
    try:
        return datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError:
        return None


def safe_int(value, default: int = 0):
    try:
        if value is None or str(value).strip() == "":
            return default
        return int(float(str(value).strip()))
    except (TypeError, ValueError):
        return default


def weekday_occurrence_in_month(target_date: date):
    return ((target_date.day - 1) // 7) + 1


def normalize_frequency(raw_value: str | None):
    return (raw_value or "").strip().lower()


def is_due_by_frequency(service_date: date, metadata_row: dict):
    freq = normalize_frequency(metadata_row.get("subscription_frequency"))
    start_date = parse_iso_date(metadata_row.get("subscription_start_date"))

    if not freq or freq.isdigit():
        return True, "weekly_schedule"

    if freq in {"2 week", "2 weeks"}:
        if not start_date:
            return False, "missing_anchor_for_biweekly"
        delta_days = (service_date - start_date).days
        if delta_days < 0:
            return False, "before_start_date"
        return (delta_days // 7) % 2 == 0, "biweekly_rule"

    if freq == "1 month":
        if not start_date:
            return False, "missing_anchor_for_monthly"
        same_weekday = service_date.weekday() == start_date.weekday()
        same_occurrence = weekday_occurrence_in_month(service_date) == weekday_occurrence_in_month(start_date)
        return same_weekday and same_occurrence, "monthly_rule"

    return False, f"unsupported_frequency:{freq}"


def load_metadata_by_node_id():
    rows = _fetch_all_rows(
        "pickup_node_metadata",
        "pickup_node_id,legacy_node_id,subscription_frequency,subscription_start_date,subscription_due_date,derived_subscription_end_date,subscription_package_months,estimated_bag_count_default,service_type_source",
    )
    return {row["pickup_node_id"]: row for row in rows}


def build_due_candidates(service_date: date, metadata_by_node_id: dict):
    nodes = _fetch_all_rows("pickup_nodes", "id,node_code,legacy_node_id,active")
    schedules = _fetch_all_rows(
        "pickup_node_schedules",
        "id,pickup_node_id,pickup_day,active,effective_start_date,effective_end_date",
    )
    existing_jobs = _execute_with_retry(
        supabase_admin.table("pickup_jobs")
        .select("id,job_code,pickup_node_id,service_date")
        .eq("service_date", service_date.isoformat()),
        "loading existing pickup jobs for service date",
    ).data or []

    node_map = {row["id"]: row for row in nodes}
    existing_by_node_id = {row["pickup_node_id"]: row for row in existing_jobs}
    service_weekday = service_date.weekday()
    due_candidates = []
    skipped = Counter()

    for schedule in schedules:
        if not schedule.get("active"):
            skipped["inactive_schedule"] += 1
            continue

        pickup_day = (schedule.get("pickup_day") or "").strip()
        weekday_key = pickup_day.lower()
        if weekday_key not in VALID_WEEKDAYS:
            skipped[f"invalid_pickup_day:{pickup_day or 'blank'}"] += 1
            continue

        if VALID_WEEKDAYS[weekday_key] != service_weekday:
            skipped["different_weekday"] += 1
            continue

        node = node_map.get(schedule.get("pickup_node_id"))
        if not node:
            skipped["missing_node"] += 1
            continue
        if not node.get("active"):
            skipped["inactive_node"] += 1
            continue
        if node["id"] in existing_by_node_id:
            skipped["already_exists_for_date"] += 1
            continue

        metadata = metadata_by_node_id.get(node["id"])
        if not metadata:
            skipped["missing_node_metadata"] += 1
            continue

        start_date = parse_iso_date(metadata.get("subscription_start_date"))
        end_date = parse_iso_date(
            metadata.get("derived_subscription_end_date") or metadata.get("subscription_due_date")
        )
        if start_date and service_date < start_date:
            skipped["before_start_date"] += 1
            continue
        if end_date and service_date > end_date:
            skipped["after_end_date"] += 1
            continue

        effective_start = parse_iso_date(schedule.get("effective_start_date"))
        effective_end = parse_iso_date(schedule.get("effective_end_date"))
        if effective_start and service_date < effective_start:
            skipped["before_effective_start"] += 1
            continue
        if effective_end and service_date > effective_end:
            skipped["after_effective_end"] += 1
            continue

        due_by_frequency, frequency_reason = is_due_by_frequency(service_date, metadata)
        if not due_by_frequency:
            skipped[frequency_reason] += 1
            continue

        due_candidates.append(
            {
                "pickup_node_id": node["id"],
                "node_code": node.get("node_code"),
                "legacy_node_id": node.get("legacy_node_id"),
                "pickup_day": pickup_day,
                "estimated_bag_count": safe_int(metadata.get("estimated_bag_count_default")) or 1,
                "service_type": metadata.get("service_type_source") or "Anorganic",
                "notes": f"Generated from client schedule ({pickup_day}); frequency={metadata.get('subscription_frequency') or '-'}",
            }
        )

    return due_candidates, skipped, existing_jobs


def build_job_code(service_date: date, sequence: int):
    return f"PJ-{service_date.isoformat()}-{sequence:03d}"


def next_sequence(existing_jobs: list[dict]):
    numbers = []
    for row in existing_jobs:
        code = row.get("job_code") or ""
        suffix = code.rsplit("-", 1)[-1]
        if suffix.isdigit():
            numbers.append(int(suffix))
    return (max(numbers) if numbers else 0) + 1


def generate_pickup_jobs_for_date(
    service_date_value: str | date,
    write: bool = True,
    *,
    use_lock: bool = True,
    lock_conflict: str = "raise",
):
    service_date = parse_service_date(service_date_value)
    lock_acquired = False
    if write and use_lock:
        lock_acquired = _acquire_generation_lock(service_date)
        if not lock_acquired:
            if lock_conflict == "skip":
                return {
                    "service_date": service_date.isoformat(),
                    "weekday": service_date.strftime("%A"),
                    "metadata_rows": 0,
                    "existing_jobs": 0,
                    "new_due_jobs": 0,
                    "generated_job_codes": [],
                    "inserted_count": 0,
                    "skipped": {"generation_lock_busy": 1},
                    "message": f"Pickup generation skipped because another worker owns {service_date.isoformat()}.",
                }
            raise HTTPException(status_code=409, detail=f"Pickup generation is already running for {service_date.isoformat()}.")

    try:
        return _generate_pickup_jobs_for_date_unlocked(service_date, write=write)
    finally:
        if lock_acquired:
            _release_generation_lock(service_date)


def _generate_pickup_jobs_for_date_unlocked(service_date: date, write: bool = True):
    metadata_by_node_id = load_metadata_by_node_id()
    candidates, skipped, existing_jobs = build_due_candidates(service_date, metadata_by_node_id)

    sequence = next_sequence(existing_jobs)
    now_iso = datetime.now(timezone.utc).isoformat()
    payload = []

    for candidate in candidates:
        payload.append(
            {
                "job_code": build_job_code(service_date, sequence),
                "pickup_node_id": candidate["pickup_node_id"],
                "service_date": service_date.isoformat(),
                "source_type": "scheduled",
                "request_status": "validated",
                "optimization_status": "waiting",
                "priority": "normal",
                "estimated_bag_count": candidate["estimated_bag_count"],
                "notes": candidate["notes"],
                "created_at": now_iso,
                "updated_at": now_iso,
            }
        )
        sequence += 1

    inserted = []
    if write and payload:
        inserted = _insert_rows_in_chunks("pickup_jobs", payload)

    return {
        "service_date": service_date.isoformat(),
        "weekday": service_date.strftime("%A"),
        "metadata_rows": len(metadata_by_node_id),
        "existing_jobs": len(existing_jobs),
        "new_due_jobs": len(payload),
        "generated_job_codes": [row["job_code"] for row in payload],
        "inserted_count": len(inserted),
        "skipped": dict(skipped),
    }


def _cleanup_generated_batch_for_date(service_date: date):
    existing_jobs = _fetch_all_rows(
        "pickup_jobs",
        filters=[("eq", "service_date", service_date.isoformat()), ("eq", "source_type", "scheduled")],
    )
    job_ids = [row["id"] for row in existing_jobs]

    run_rows = _fetch_all_rows(
        "optimization_runs",
        filters=[("eq", "service_date", service_date.isoformat())],
    )
    run_ids = [row["id"] for row in run_rows]
    cluster_rows = _fetch_all_rows("clusters", filters=[("in", "optimization_run_id", run_ids)]) if run_ids else []
    route_rows = _fetch_all_rows("routes", filters=[("in", "optimization_run_id", run_ids)]) if run_ids else []
    cluster_ids = [row["id"] for row in cluster_rows]
    route_ids = [row["id"] for row in route_rows]

    deleted = {
        "route_stops": _delete_rows_in_chunks("route_stops", "route_id", route_ids) if route_ids else 0,
        "routes": _delete_rows_in_chunks("routes", "id", route_ids) if route_ids else 0,
        "cluster_jobs": _delete_rows_in_chunks("cluster_jobs", "cluster_id", cluster_ids) if cluster_ids else 0,
        "clusters": _delete_rows_in_chunks("clusters", "id", cluster_ids) if cluster_ids else 0,
        "optimization_audit_logs": _delete_rows_in_chunks("optimization_audit_logs", "optimization_run_id", run_ids) if run_ids else 0,
        "optimization_run_jobs": _delete_rows_in_chunks("optimization_run_jobs", "optimization_run_id", run_ids) if run_ids else 0,
        "optimization_runs": _delete_rows_in_chunks("optimization_runs", "id", run_ids) if run_ids else 0,
        "pickup_jobs": _delete_rows_in_chunks("pickup_jobs", "id", job_ids) if job_ids else 0,
    }
    return deleted


def _insert_pickup_generation_audit_log(service_date: date, action: str, *, reason: str | None, actor: str | None, payload: dict):
    _execute_with_retry(
        supabase_admin.table("pickup_generation_audit_logs").insert(
            {
                "service_date": service_date.isoformat(),
                "action": action,
                "actor": actor,
                "reason": reason,
                "payload_json": payload,
            }
        ),
        "writing pickup generation audit log",
    )


def _regenerate_safety_report(service_date: date) -> dict:
    existing_jobs = _fetch_all_rows(
        "pickup_jobs",
        filters=[("eq", "service_date", service_date.isoformat()), ("eq", "source_type", "scheduled")],
    )
    job_ids = [row["id"] for row in existing_jobs]
    run_rows = _fetch_all_rows("optimization_runs", filters=[("eq", "service_date", service_date.isoformat())])
    run_ids = [row["id"] for row in run_rows]
    route_rows = _fetch_all_rows("routes", filters=[("in", "optimization_run_id", run_ids)]) if run_ids else []
    route_ids = [row["id"] for row in route_rows]
    execution_rows = _fetch_all_rows("route_executions", filters=[("in", "route_id", route_ids)]) if route_ids else []
    issue_rows = _fetch_all_rows("issues", filters=[("in", "route_id", route_ids)]) if route_ids else []
    job_issue_rows = _fetch_all_rows("issues", filters=[("in", "pickup_job_id", job_ids)]) if job_ids else []

    blocked_routes = [
        row
        for row in route_rows
        if str(row.get("route_status") or "").lower() in REGENERATE_BLOCKED_ROUTE_STATUSES
    ]
    blocked_executions = [
        row
        for row in execution_rows
        if str(row.get("execution_status") or "").lower() in REGENERATE_BLOCKED_EXECUTION_STATUSES
    ]
    blockers = []
    if blocked_routes:
        blockers.append(
            {
                "type": "blocked_route_status",
                "count": len(blocked_routes),
                "route_codes": [row.get("route_code") for row in blocked_routes[:10]],
            }
        )
    if blocked_executions:
        blockers.append(
            {
                "type": "blocked_route_execution",
                "count": len(blocked_executions),
                "route_ids": [row.get("route_id") for row in blocked_executions[:10]],
            }
        )
    if issue_rows or job_issue_rows:
        blockers.append(
            {
                "type": "route_or_pickup_issue",
                "count": len(issue_rows) + len(job_issue_rows),
                "issue_ids": [row.get("id") for row in (issue_rows + job_issue_rows)[:10]],
            }
        )

    return {
        "service_date": service_date.isoformat(),
        "existing_scheduled_jobs": len(existing_jobs),
        "optimization_runs": len(run_rows),
        "routes": len(route_rows),
        "route_executions": len(execution_rows),
        "issues": len(issue_rows) + len(job_issue_rows),
        "blockers": blockers,
    }


def regenerate_pickup_jobs_for_date(
    service_date_value: str | date,
    *,
    dry_run: bool = True,
    reason: str | None = None,
    actor: str | None = None,
):
    service_date = parse_service_date(service_date_value)
    safety_report = _regenerate_safety_report(service_date)
    preview = generate_pickup_jobs_for_date(service_date, write=False, use_lock=False)

    if dry_run:
        result = {
            **preview,
            "dry_run": True,
            "safety": safety_report,
            "deleted": {},
            "message": f"Dry run completed for scheduled pickup regeneration on {service_date.isoformat()}.",
        }
        _insert_pickup_generation_audit_log(service_date, "regenerate_dry_run", reason=reason, actor=actor, payload=result)
        return result

    if not reason or not reason.strip():
        raise HTTPException(status_code=422, detail="A reason is required before regenerating pickup jobs.")
    if safety_report["blockers"]:
        raise HTTPException(
            status_code=409,
            detail={
                "message": "Pickup regeneration is blocked because routes are active/completed or have issues.",
                "safety": safety_report,
            },
        )

    if not _acquire_generation_lock(service_date):
        raise HTTPException(status_code=409, detail=f"Pickup regeneration is already running for {service_date.isoformat()}.")

    try:
        deleted = _cleanup_generated_batch_for_date(service_date)
        generated = generate_pickup_jobs_for_date(service_date, write=True, use_lock=False)
    finally:
        _release_generation_lock(service_date)

    generated["deleted"] = deleted
    generated["dry_run"] = False
    generated["safety"] = safety_report
    generated["message"] = f"Scheduled pickup jobs regenerated for {service_date.isoformat()}"
    _insert_pickup_generation_audit_log(service_date, "regenerate", reason=reason, actor=actor, payload=generated)
    return generated


def auto_generate_daily_pickup_jobs(lookahead_days: int = 1):
    today = datetime.now(timezone.utc).date()
    results = []
    for offset in range(0, max(lookahead_days, 0) + 1):
        target_date = today + timedelta(days=offset)
        results.append(generate_pickup_jobs_for_date(target_date, write=True, lock_conflict="skip"))
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "lookahead_days": lookahead_days,
        "results": results,
    }


def run_pickup_generation_scheduler(stop_event, lookahead_days: int = 1, interval_minutes: int = 30):
    while not stop_event.is_set():
        try:
            auto_generate_daily_pickup_jobs(lookahead_days=lookahead_days)
        except Exception as exc:  # pragma: no cover - long-running scheduler guard
            print(f"[pickup-generation-scheduler] generation cycle failed: {exc}")

        stop_event.wait(max(interval_minutes, 1) * 60)

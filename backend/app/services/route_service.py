from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from urllib.parse import unquote, urlparse
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin
from app.services import optimization_service
from app.services.optimization.common import _execute_with_retry
from app.services.route_runtime import build_navigation_url, get_tracking_runtime_config
from app.services.resource_service import sync_driver_master_records


ACTIVE_ROUTE_STATUSES = {"pending_driver_confirmation", "confirmed", "in_progress", "pickup_completed"}
ASSIGNMENT_BLOCKING_ROUTE_STATUSES = {"confirmed", "in_progress", "pickup_completed"}
DRIVER_ASSIGNMENT_HARD_BLOCK_STATUSES = {"in_progress", "pickup_completed"}
INACTIVE_OPTIMIZATION_RUN_STATUSES = {"cancelled", "superseded"}
AVAILABILITY_FULL_THRESHOLD = 3

DRIVER_SCORE_ALREADY_ASSIGNED_BONUS = 60
DRIVER_SCORE_AVAILABLE_BONUS = 40
DRIVER_SCORE_NO_SAME_DATE_ROUTE_BONUS = 18
DRIVER_SCORE_ONE_SAME_DATE_ROUTE_BONUS = 8
DRIVER_SCORE_BUSY_PENALTY = 100
DRIVER_SCORE_UNAVAILABLE_PENALTY = 1000
DRIVER_SCORE_UNFINISHED_ROUTE_PENALTY = 20
OPERATIONAL_TIMEZONE = os.getenv("APP_OPERATIONAL_TIMEZONE", "Asia/Jakarta")
LOCATION_UPDATE_MIN_INTERVAL_SECONDS = max(1, int(os.getenv("DRIVER_LOCATION_MIN_INTERVAL_SECONDS", "15")))
INTERNAL_STORAGE_BUCKETS = {"documents", "vendor-docs"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _operational_today_iso() -> str:
    try:
        return datetime.now(ZoneInfo(OPERATIONAL_TIMEZONE)).date().isoformat()
    except Exception:
        return datetime.now(timezone.utc).date().isoformat()


def _parse_json_array(value) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value if item]

    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
        except Exception:
            return []
        if isinstance(parsed, list):
            return [str(item) for item in parsed if item]

    return []


def _parse_datetime(value) -> datetime | None:
    if not value:
        return None

    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _normalize_storage_reference(file_reference: str | None) -> str:
    if not file_reference:
        return ""

    reference = str(file_reference).strip()
    if reference.startswith("storage://"):
        reference = reference[len("storage://") :]

    try:
        parsed = urlparse(reference)
        storage_markers = (
            "/storage/v1/object/public/",
            "/storage/v1/object/sign/",
            "/storage/v1/object/authenticated/",
        )
        marker = next((item for item in storage_markers if item in parsed.path), None)
        if marker:
            reference = parsed.path.split(marker, 1)[1]
        elif parsed.scheme and parsed.path:
            reference = parsed.path.lstrip("/")
    except Exception:
        reference = reference.lstrip("/")

    reference = unquote(reference)
    parts = [part for part in reference.split("/") if part]
    if parts and parts[0] in INTERNAL_STORAGE_BUCKETS:
        parts = parts[1:]
    return "/".join(parts)


def _validate_driver_evidence_reference(file_reference: str | None, route_id: str, field_name: str) -> str | None:
    if not file_reference:
        return None

    normalized = _normalize_storage_reference(file_reference)
    parts = normalized.split("/")
    if len(parts) < 3 or parts[0] != "driver-route-evidence":
        raise HTTPException(status_code=422, detail=f"{field_name} must point to internal driver route evidence storage")
    if parts[1] != str(route_id):
        raise HTTPException(status_code=422, detail=f"{field_name} must belong to the active route")
    return normalized


def _validate_driver_evidence_list(file_references: list[str] | None, route_id: str, field_name: str) -> list[str]:
    normalized_references = []
    for reference in file_references or []:
        normalized = _validate_driver_evidence_reference(reference, route_id, field_name)
        if normalized:
            normalized_references.append(normalized)
    return normalized_references


def create_route_evidence_signed_url(file_reference: str, expires_in: int = 600) -> dict:
    normalized = _normalize_storage_reference(file_reference)
    parts = normalized.split("/")
    if len(parts) < 3 or parts[0] != "driver-route-evidence":
        raise HTTPException(status_code=422, detail="Evidence file must point to internal driver route evidence storage")

    last_error = None
    for bucket_name in ("documents", "vendor-docs"):
        try:
            data = supabase_admin.storage.from_(bucket_name).create_signed_url(normalized, expires_in)
            signed_url = data.get("signedURL") or data.get("signedUrl") or data.get("signed_url")
            if signed_url:
                return {"signed_url": signed_url, "bucket": bucket_name, "path": normalized}
        except Exception as exc:
            last_error = exc

    raise HTTPException(status_code=404, detail=f"Evidence photo could not be opened: {last_error or 'file not found'}")


def _create_customer_pickup_photo_signed_url(file_reference: str | None, expires_in: int = 900) -> str | None:
    normalized = _normalize_storage_reference(file_reference)
    parts = normalized.split("/")
    if len(parts) < 4 or parts[0] != "profiles" or parts[2] != "customer-pickup-points":
        return None

    try:
        data = supabase_admin.storage.from_("documents").create_signed_url(normalized, expires_in)
        return data.get("signedURL") or data.get("signedUrl") or data.get("signed_url")
    except Exception:
        return None


def _fetch_single(table_name: str, filters: list[tuple[str, str, object]], select_query: str = "*"):
    query = supabase_admin.table(table_name).select(select_query)

    for operator, column, value in filters:
        if operator == "eq":
            query = query.eq(column, value)
        elif operator == "neq":
            query = query.neq(column, value)
        elif operator == "in":
            query = query.in_(column, value)

    response = _execute_with_retry(lambda: query.limit(1).execute())
    return (response.data or [None])[0]


def _fetch_rows(table_name: str, filters: list[tuple[str, str, object]] | None = None, select_query: str = "*", order_by: str | None = None, desc: bool = False):
    query = supabase_admin.table(table_name).select(select_query)

    for operator, column, value in filters or []:
        if operator == "eq":
            query = query.eq(column, value)
        elif operator == "neq":
            query = query.neq(column, value)
        elif operator == "in":
            query = query.in_(column, value)

    if order_by:
        query = query.order(order_by, desc=desc)

    response = _execute_with_retry(query.execute)
    return response.data or []


def _get_available_run_service_dates():
    run_rows = _fetch_rows(
        "optimization_runs",
        select_query="service_date",
        order_by="service_date",
        desc=True,
    )
    dates = []
    seen = set()
    for row in run_rows:
        service_date = row.get("service_date")
        if not service_date:
            continue
        service_date_text = str(service_date)
        if service_date_text in seen:
            continue
        seen.add(service_date_text)
        dates.append(service_date_text)
    return dates


def _update_route_cache(route_id: str, *, driver_code: str | None = None, route_status: str | None = None, stop_status_updates: dict[str, str] | None = None):
    cached_route = optimization_service._ROUTES.get(route_id)
    if cached_route:
        if driver_code is not None:
            cached_route["driver_code"] = driver_code
        if route_status is not None:
            cached_route["route_status"] = route_status
        if stop_status_updates:
            for stop in cached_route.get("stops", []):
                if stop.get("stop_id") in stop_status_updates:
                    stop["stop_status"] = stop_status_updates[stop["stop_id"]]

    for run in optimization_service._RUNS.values():
        for route in run.get("routes", []):
            if route.get("route_id") == route_id:
                if driver_code is not None:
                    route["driver_code"] = driver_code
                if route_status is not None:
                    route["route_status"] = route_status


def _get_driver_record_by_id(driver_id: str):
    sync_driver_master_records()
    driver = _fetch_single("drivers", [("eq", "id", driver_id)])
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    return driver


def _get_driver_record_by_profile(profile_id: str):
    sync_driver_master_records()
    driver = _fetch_single("drivers", [("eq", "profile_id", profile_id)])
    if not driver:
        raise HTTPException(status_code=404, detail="Driver profile is not linked to driver master data yet")
    return driver


def _get_route_record(route_id: str):
    route = _fetch_single("routes", [("eq", "id", route_id)])
    if route:
        return route

    route = _fetch_single("routes", [("eq", "route_code", route_id)])
    if route:
        return route

    raise HTTPException(status_code=404, detail="Route not found")


def _get_latest_driver_locations(route_ids: list[str] | None = None):
    filters = [("in", "route_id", route_ids)] if route_ids else None
    rows = _fetch_rows(
        "driver_locations",
        filters=filters,
        select_query="route_id,driver_id,latitude,longitude,heading,speed_kph,source,recorded_at,updated_at",
        order_by="recorded_at",
        desc=True,
    )
    latest_by_route = {}
    for row in rows:
        route_id = row.get("route_id")
        if route_id and route_id not in latest_by_route:
            latest_by_route[route_id] = row
    return latest_by_route


def _upsert_driver_location(route_id: str, driver_id: str, latitude: float, longitude: float, *, heading: float | None = None, speed_kph: float | None = None, source: str = "driver_device"):
    now_iso = _now_iso()
    existing = _fetch_single(
        "driver_locations",
        [("eq", "route_id", route_id), ("eq", "driver_id", driver_id)],
    )
    payload = {
        "latitude": latitude,
        "longitude": longitude,
        "heading": heading,
        "speed_kph": speed_kph,
        "source": source,
        "recorded_at": now_iso,
        "updated_at": now_iso,
    }

    if existing:
        (
            supabase_admin.table("driver_locations")
            .update(payload)
            .eq("id", existing["id"])
            .execute()
        )
        return {
            "route_id": route_id,
            "driver_id": driver_id,
            **payload,
        }

    (
        supabase_admin.table("driver_locations")
        .insert(
            {
                "route_id": route_id,
                "driver_id": driver_id,
                **payload,
            }
        )
        .execute()
    )
    return {
        "route_id": route_id,
        "driver_id": driver_id,
        **payload,
    }


def _enforce_location_update_rate_limit(route_id: str, driver_id: str):
    existing = _fetch_single(
        "driver_locations",
        [("eq", "route_id", route_id), ("eq", "driver_id", driver_id)],
        select_query="recorded_at",
    )
    last_recorded_at = _parse_datetime(existing.get("recorded_at")) if existing else None
    if not last_recorded_at:
        return

    elapsed_seconds = (datetime.now(timezone.utc) - last_recorded_at.astimezone(timezone.utc)).total_seconds()
    if elapsed_seconds < LOCATION_UPDATE_MIN_INTERVAL_SECONDS:
        raise HTTPException(
            status_code=429,
            detail=f"Driver location updates are limited to one every {LOCATION_UPDATE_MIN_INTERVAL_SECONDS} seconds.",
        )


def _ensure_driver_has_no_other_active_route(driver_id: str, excluded_route_id: str, service_date: str | None = None):
    rows = _fetch_rows(
        "routes",
        filters=[
            ("eq", "driver_id", driver_id),
            ("in", "route_status", list(DRIVER_ASSIGNMENT_HARD_BLOCK_STATUSES)),
            ("neq", "id", excluded_route_id),
        ],
        select_query="id,route_code,route_status",
    )
    if rows and service_date:
        route_ids = [row.get("id") for row in rows if row.get("id")]
        run_rows = _fetch_rows(
            "optimization_runs",
            filters=[("eq", "service_date", service_date)],
            select_query="id",
        )
        service_date_run_ids = {row.get("id") for row in run_rows if row.get("id")}
        same_date_routes = _fetch_rows(
            "routes",
            filters=[("in", "id", route_ids)],
            select_query="id,optimization_run_id",
        )
        same_date_route_ids = {
            row.get("id")
            for row in same_date_routes
            if row.get("optimization_run_id") in service_date_run_ids
        }
        rows = [row for row in rows if row.get("id") in same_date_route_ids]
    if rows:
        active_route_code = optimization_service._display_code(
            rows[0].get("route_code")
        )
        raise HTTPException(
            status_code=409,
            detail=f"Driver is currently executing another route on this service date ({active_route_code}). Finish or reassign it first.",
        )


def _upsert_driver_confirmation(route_id: str, driver_id: str, status: str, *, rejection_reason: str | None = None, confirmed_at: str | None = None):
    existing = _fetch_single(
        "driver_confirmations",
        [("eq", "route_id", route_id), ("eq", "driver_id", driver_id)],
    )
    payload = {
        "confirmation_status": status,
        "rejection_reason": rejection_reason,
    }
    if confirmed_at is not None:
        payload["confirmed_at"] = confirmed_at

    if existing:
        (
            supabase_admin.table("driver_confirmations")
            .update(payload)
            .eq("id", existing["id"])
            .execute()
        )
        return

    (
        supabase_admin.table("driver_confirmations")
        .insert(
            {
                "route_id": route_id,
                "driver_id": driver_id,
                "confirmation_status": status,
                "rejection_reason": rejection_reason,
                "confirmed_at": confirmed_at,
            }
        )
        .execute()
    )


def _upsert_route_execution(route_id: str, execution_status: str, *, started_at: str | None = None, finished_at: str | None = None):
    existing = _fetch_single("route_executions", [("eq", "route_id", route_id)])
    payload = {"execution_status": execution_status, "updated_at": _now_iso()}
    if started_at is not None:
        payload["started_at"] = started_at
    if finished_at is not None:
        payload["finished_at"] = finished_at

    if existing:
        (
            supabase_admin.table("route_executions")
            .update(payload)
            .eq("id", existing["id"])
            .execute()
        )
        return

    (
        supabase_admin.table("route_executions")
        .insert(
            {
                "route_id": route_id,
                "execution_status": execution_status,
                "started_at": started_at,
                "finished_at": finished_at,
            }
        )
        .execute()
    )


def _upsert_stop_execution(
    route_stop_id: str,
    *,
    actual_bag_count: int | None = None,
    issue_note: str | None = None,
    proof_photo_url: str | None = None,
):
    completed_at = _now_iso()
    existing = _fetch_single("stop_executions", [("eq", "route_stop_id", route_stop_id)])
    payload = {
        "pickup_completed_at": completed_at,
        "execution_status": "completed",
        "actual_bag_count": actual_bag_count,
        "issue_note": issue_note,
        "proof_photo_url": proof_photo_url,
        "updated_at": _now_iso(),
    }

    if existing:
        (
            supabase_admin.table("stop_executions")
            .update(payload)
            .eq("id", existing["id"])
            .execute()
        )
        return

    (
        supabase_admin.table("stop_executions")
        .insert(
            {
                "route_stop_id": route_stop_id,
                "pickup_completed_at": completed_at,
                "execution_status": "completed",
                "actual_bag_count": actual_bag_count,
                "issue_note": issue_note,
                "proof_photo_url": proof_photo_url,
            }
        )
        .execute()
    )


def _insert_route_issue(
    route_id: str,
    driver: dict,
    issue_type: str,
    severity: str,
    note: str,
    *,
    evidence_photo_urls: list[str] | None = None,
):
    (
        supabase_admin.table("issues")
        .insert(
            {
                "route_id": route_id,
                "issue_type": issue_type,
                "severity": severity,
                "note": note,
                "evidence_photo_urls": json.dumps(evidence_photo_urls or []),
                "reported_by": driver.get("driver_code") or driver.get("profile_id"),
            }
        )
        .execute()
    )


def _log_assignment_decision(route, driver, override_reason, assigned_by):
    """Best-effort accountability log (Layer 2). Never blocks the assignment:
    the snapshot is captured before the route is mutated, and any failure here
    (e.g. table not migrated yet) is swallowed so drivers still get assigned."""
    try:
        snapshot = get_route_driver_recommendations(route["id"])
    except Exception:
        return

    all_ranked = snapshot.get("all_ranked", [])
    chosen = next((item for item in all_ranked if item.get("driver_id") == driver["id"]), None)
    recommended = (snapshot.get("recommended") or [None])[0]

    chosen_score = chosen.get("score") if chosen else None
    recommended_score = recommended.get("score") if recommended else None
    is_override = bool(recommended) and driver["id"] != recommended.get("driver_id")
    score_delta = (
        recommended_score - chosen_score
        if chosen_score is not None and recommended_score is not None
        else None
    )

    record = {
        "route_id": route["id"],
        "route_code": route.get("route_code"),
        "service_date": snapshot.get("service_date"),
        "chosen_driver_id": driver["id"],
        "chosen_driver_code": driver.get("driver_code"),
        "chosen_score": chosen_score,
        "chosen_rank": chosen.get("rank") if chosen else None,
        "chosen_availability": chosen.get("availability") if chosen else None,
        "chosen_active_route_count": (chosen.get("active_route_code") is not None) if chosen else False,
        "chosen_today_route_count": chosen.get("same_date_assignment_count", 0) if chosen else 0,
        "recommended_driver_id": recommended.get("driver_id") if recommended else None,
        "recommended_driver_code": recommended.get("driver_code") if recommended else None,
        "recommended_score": recommended_score,
        "is_override": is_override,
        "score_delta": score_delta,
        "override_reason": (override_reason or None) if is_override else None,
        "assigned_by": assigned_by,
    }
    # active_route_count is an integer column; coerce the boolean check above.
    record["chosen_active_route_count"] = 1 if record["chosen_active_route_count"] else 0

    try:
        supabase_admin.table("driver_assignment_decisions").insert(record).execute()
    except Exception:
        pass


def assign_route_to_driver(route_id: str, driver_id: str, override_reason: str = None, assigned_by: str = None):
    route = _get_route_record(route_id)
    driver = _get_driver_record_by_id(driver_id)

    if driver.get("status") != "active":
        raise HTTPException(status_code=400, detail="Only active drivers can receive route assignments")

    if route.get("route_status") in {"completed", "cancelled"}:
        raise HTTPException(status_code=400, detail="Completed or cancelled routes cannot be reassigned")

    vehicle = None
    if route.get("vehicle_id"):
        vehicle = _fetch_single(
            "vehicles",
            [("eq", "id", route["vehicle_id"])],
            select_query="id,vehicle_code,vehicle_type,required_sim_class,active,status",
        )
    from app.services.driver_competency_service import assert_driver_route_eligible

    assert_driver_route_eligible(driver, vehicle)

    service_date = _route_service_date(route)
    availability_date = _assignment_availability_date(service_date)
    _ensure_driver_has_no_other_active_route(driver["id"], route["id"], availability_date)

    if driver["id"] in get_unavailable_driver_ids(availability_date):
        raise HTTPException(
            status_code=409,
            detail="Driver is on leave (unavailable) for this assignment date. Choose another driver.",
        )

    # Capture the decision snapshot BEFORE mutating the route, so recommended vs.
    # chosen scores reflect the state the operator actually decided against.
    _log_assignment_decision(route, driver, override_reason, assigned_by)

    assigned_at = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": driver["id"],
                "route_status": "pending_driver_confirmation",
                "updated_at": assigned_at,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "pending")
    _upsert_route_execution(route["id"], "pending")
    _update_route_cache(
        route["id"],
        driver_code=driver.get("driver_code"),
        route_status="pending_driver_confirmation",
    )

    return {
        "route_id": route["id"],
        "route_code": route.get("route_code"),
        "driver_id": driver["id"],
        "driver_code": driver.get("driver_code"),
        "message": "Route assigned to driver",
    }


def compute_driver_workload(reference_date=None, exclude_route_id=None):
    """Per-driver operational load, shared by the route recommendation and the
    driver resource view so both read the same numbers (single source of truth).

    Returns a dict keyed by driver id with:
      - active_route_count: routes currently in_progress/pickup_completed (locks a driver)
      - active_route_code: one such route code, for display
      - date_route_count: routes scheduled on ``reference_date`` (0 when not given)
    ``exclude_route_id`` skips the route being assigned so it does not count itself.
    """
    workload = {}

    def _entry(driver_id):
        return workload.setdefault(
            driver_id,
            {
                "active_route_count": 0,
                "active_route_code": None,
                "date_route_count": 0,
                "selected_date_active_route_count": 0,
                "selected_date_active_route_code": None,
                "unfinished_previous_route_count": 0,
                "unfinished_previous_route_code": None,
                "unfinished_previous_route_service_date": None,
                "unfinished_previous_route_completed_stops": 0,
                "unfinished_previous_route_total_stops": 0,
            },
        )

    active_routes = _fetch_rows(
        "routes",
        filters=[("in", "route_status", list(DRIVER_ASSIGNMENT_HARD_BLOCK_STATUSES))],
        select_query="id,route_code,driver_id,route_status",
    )
    for row in active_routes:
        driver_id = row.get("driver_id")
        if not driver_id or row.get("id") == exclude_route_id:
            continue
        entry = _entry(driver_id)
        entry["active_route_count"] += 1
        if entry["active_route_code"] is None:
            entry["active_route_code"] = optimization_service._display_code(
                row.get("route_code")
            )

    if reference_date:
        date_runs = _fetch_rows(
            "optimization_runs",
            filters=[("eq", "service_date", reference_date)],
            select_query="id",
        )
        date_run_ids = [row["id"] for row in date_runs if row.get("id")]
        if date_run_ids:
            date_routes = _fetch_rows(
                "routes",
                filters=[("in", "optimization_run_id", date_run_ids)],
                select_query="id,route_code,driver_id,route_status",
            )
            for row in date_routes:
                driver_id = row.get("driver_id")
                if not driver_id or row.get("id") == exclude_route_id:
                    continue
                entry = _entry(driver_id)
                entry["date_route_count"] += 1
                if row.get("route_status") in DRIVER_ASSIGNMENT_HARD_BLOCK_STATUSES:
                    entry["selected_date_active_route_count"] += 1
                    if entry["selected_date_active_route_code"] is None:
                        entry["selected_date_active_route_code"] = (
                            optimization_service._display_code(row.get("route_code"))
                        )

    if reference_date:
        previous_route_rows = _fetch_rows(
            "routes",
            filters=[("in", "route_status", list(DRIVER_ASSIGNMENT_HARD_BLOCK_STATUSES))],
            select_query="id,route_code,driver_id,optimization_run_id,route_status",
        )
        previous_run_ids = list({row.get("optimization_run_id") for row in previous_route_rows if row.get("optimization_run_id")})
        previous_run_map = {}
        if previous_run_ids:
            previous_runs = _fetch_rows(
                "optimization_runs",
                filters=[("in", "id", previous_run_ids)],
                select_query="id,service_date",
            )
            previous_run_map = {row["id"]: str(row.get("service_date") or "") for row in previous_runs}
        previous_route_ids = [
            row.get("id")
            for row in previous_route_rows
            if row.get("id") != exclude_route_id
            and previous_run_map.get(row.get("optimization_run_id"))
            and previous_run_map.get(row.get("optimization_run_id")) != reference_date
        ]
        stop_summary = {}
        if previous_route_ids:
            previous_stops = _fetch_rows(
                "route_stops",
                filters=[("in", "route_id", previous_route_ids)],
                select_query="route_id,stop_status",
            )
            for stop in previous_stops:
                summary = stop_summary.setdefault(stop["route_id"], {"total": 0, "completed": 0})
                summary["total"] += 1
                if stop.get("stop_status") == "completed":
                    summary["completed"] += 1
        for row in previous_route_rows:
            driver_id = row.get("driver_id")
            route_id = row.get("id")
            route_service_date = previous_run_map.get(row.get("optimization_run_id"))
            if not driver_id or not route_id or route_id == exclude_route_id or not route_service_date or route_service_date == reference_date:
                continue
            entry = _entry(driver_id)
            summary = stop_summary.get(route_id, {"total": 0, "completed": 0})
            entry["unfinished_previous_route_count"] += 1
            if entry["unfinished_previous_route_code"] is None:
                entry["unfinished_previous_route_code"] = (
                    optimization_service._display_code(row.get("route_code"))
                )
                entry["unfinished_previous_route_service_date"] = route_service_date
                entry["unfinished_previous_route_completed_stops"] = summary["completed"]
                entry["unfinished_previous_route_total_stops"] = summary["total"]

    return workload


def derive_availability(
    active_route_count,
    date_route_count,
    is_unavailable=False,
    driver_status="active",
):
    """Quick-glance operational state derived from workload numbers.
    An inactive driver or date-scoped leave wins over workload state."""
    if driver_status != "active" or is_unavailable:
        return "unavailable"
    if date_route_count >= AVAILABILITY_FULL_THRESHOLD:
        return "full"
    if active_route_count >= 1:
        return "busy"
    return "available"


def get_unavailable_driver_ids(reference_date):
    """Set of driver ids on leave for ``reference_date``. Degrades to an empty
    set if the table is missing (e.g. migration 024 not run yet)."""
    if not reference_date:
        return set()
    try:
        rows = _fetch_rows(
            "driver_unavailability",
            filters=[("eq", "unavailable_date", reference_date), ("eq", "status", "active")],
            select_query="driver_id",
        )
    except Exception:
        return set()
    return {row["driver_id"] for row in rows if row.get("driver_id")}


def _route_service_date(route):
    if not route.get("optimization_run_id"):
        return None
    run = _fetch_single(
        "optimization_runs",
        [("eq", "id", route["optimization_run_id"])],
        select_query="service_date",
    )
    return str(run.get("service_date")) if run and run.get("service_date") else None


def _assignment_availability_date(service_date: str | None) -> str | None:
    """Use the route service date so resource views and recommendations agree."""
    return str(service_date) if service_date else _operational_today_iso()


def _format_unavailability_reason(reason_type: str | None) -> str:
    labels = {
        "sick": "Sick",
        "accident": "Accident",
        "medical_emergency": "Medical emergency",
        "driver_cannot_continue": "Cannot continue route",
        "driver_emergency_stop": "Emergency stop",
        "personal": "Personal / family",
        "other": "Other",
    }
    return labels.get(reason_type or "other", str(reason_type or "other").replace("_", " ").title())


def _release_driver_routes_for_date(driver, unavailable_date, reason_type, reason_note):
    """Release the driver's not-yet-finished routes on ``unavailable_date`` back
    to the assignable pool (status ``optimized``) and log a route issue so admin
    sees a "needs replacement" alert. Mirrors interrupt/reject release semantics."""
    if not unavailable_date:
        return []
    runs = _fetch_rows(
        "optimization_runs",
        filters=[("eq", "service_date", unavailable_date)],
        select_query="id",
    )
    run_ids = [row["id"] for row in runs if row.get("id")]
    if not run_ids:
        return []
    routes = _fetch_rows(
        "routes",
        filters=[("in", "optimization_run_id", run_ids), ("eq", "driver_id", driver["id"])],
        select_query="id,route_code,route_status",
    )
    released = []
    now_iso = _now_iso()
    reason_label = _format_unavailability_reason(reason_type)
    issue_note = (
        f"Driver unavailable ({reason_label}). {reason_note.strip()}"
        if reason_note and reason_note.strip()
        else f"Driver unavailable ({reason_label}). Route returned to admin for reassignment."
    )
    for route in routes:
        if route.get("route_status") in {"completed", "cancelled"}:
            continue
        (
            supabase_admin.table("routes")
            .update({"driver_id": None, "route_status": "optimized", "updated_at": now_iso})
            .eq("id", route["id"])
            .execute()
        )
        _upsert_route_execution(route["id"], "reassignment_needed")
        _insert_route_issue(
            route["id"],
            driver,
            "driver_unavailable",
            "high",
            issue_note,
        )
        _update_route_cache(route["id"], driver_code="", route_status="optimized")
        released.append(route)
    return released


def create_driver_unavailability(
    driver,
    unavailable_date,
    *,
    reason_type="other",
    reason_note=None,
    source="admin",
    created_by=None,
):
    if not unavailable_date:
        raise HTTPException(status_code=400, detail="unavailable_date is required")

    existing = _fetch_single(
        "driver_unavailability",
        [
            ("eq", "driver_id", driver["id"]),
            ("eq", "unavailable_date", unavailable_date),
            ("eq", "status", "active"),
        ],
    )
    if existing:
        raise HTTPException(status_code=409, detail="Driver is already marked unavailable for this date")

    released = _release_driver_routes_for_date(driver, unavailable_date, reason_type, reason_note)
    record = {
        "driver_id": driver["id"],
        "unavailable_date": unavailable_date,
        "reason_type": reason_type or "other",
        "reason_note": reason_note,
        "source": source,
        "status": "active",
        "released_route_ids": [route["id"] for route in released],
        "created_by": created_by,
    }
    result = supabase_admin.table("driver_unavailability").insert(record).execute()
    saved = (result.data or [record])[0]
    return {
        "unavailability": saved,
        "released_routes": [
            {"route_id": route["id"], "route_code": route.get("route_code")} for route in released
        ],
    }


def report_driver_unavailability(profile_id, unavailable_date, *, reason_type="other", reason_note=None):
    driver = _get_driver_record_by_profile(profile_id)
    result = create_driver_unavailability(
        driver,
        unavailable_date,
        reason_type=reason_type,
        reason_note=reason_note,
        source="driver_self",
        created_by=profile_id,
    )
    result["dashboard"] = _build_driver_dashboard_payload(driver)
    return result


def list_driver_unavailability_for_profile(profile_id):
    driver = _get_driver_record_by_profile(profile_id)
    return _fetch_rows(
        "driver_unavailability",
        filters=[("eq", "driver_id", driver["id"]), ("eq", "status", "active")],
        select_query="*",
        order_by="unavailable_date",
    )


def cancel_driver_unavailability_for_profile(profile_id, unavailability_id):
    driver = _get_driver_record_by_profile(profile_id)
    row = _fetch_single("driver_unavailability", [("eq", "id", unavailability_id)])
    if not row or row.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=404, detail="Unavailability record not found")
    (
        supabase_admin.table("driver_unavailability")
        .update({"status": "cancelled"})
        .eq("id", unavailability_id)
        .execute()
    )
    return {"cancelled": unavailability_id}


def admin_list_driver_unavailability():
    rows = _fetch_rows(
        "driver_unavailability",
        filters=[("eq", "status", "active")],
        select_query="*",
        order_by="unavailable_date",
    )
    drivers_by_id = {driver["id"]: driver for driver in sync_driver_master_records()}
    for row in rows:
        driver = drivers_by_id.get(row.get("driver_id"))
        row["driver_code"] = driver.get("driver_code") if driver else None
        row["full_name"] = driver.get("full_name") if driver else None
    return rows


def admin_create_driver_unavailability(driver_id, unavailable_date, *, reason_type="other", reason_note=None, created_by=None):
    driver = _get_driver_record_by_id(driver_id)
    return create_driver_unavailability(
        driver,
        unavailable_date,
        reason_type=reason_type,
        reason_note=reason_note,
        source="admin",
        created_by=created_by,
    )


def admin_cancel_driver_unavailability(unavailability_id):
    row = _fetch_single("driver_unavailability", [("eq", "id", unavailability_id)])
    if not row:
        raise HTTPException(status_code=404, detail="Unavailability record not found")
    (
        supabase_admin.table("driver_unavailability")
        .update({"status": "cancelled"})
        .eq("id", unavailability_id)
        .execute()
    )
    return {"cancelled": unavailability_id}


def get_route_driver_recommendations(route_id: str):
    route = _get_route_record(route_id)
    run = _fetch_single(
        "optimization_runs",
        [("eq", "id", route["optimization_run_id"])],
        select_query="id,service_date",
    )
    service_date = str(run.get("service_date")) if run and run.get("service_date") else None
    availability_date = _assignment_availability_date(service_date)

    drivers = [
        driver
        for driver in sync_driver_master_records()
        if driver.get("status") == "active"
    ]
    vehicles = _fetch_rows(
        "vehicles",
        select_query="id,vehicle_code,vehicle_type,required_sim_class,active,status",
    )
    vehicle_code_by_id = {row["id"]: row.get("vehicle_code") for row in vehicles}
    vehicle_by_id = {row["id"]: row for row in vehicles}
    route_vehicle = vehicle_by_id.get(route.get("vehicle_id"))

    workload = compute_driver_workload(
        reference_date=availability_date,
        exclude_route_id=route["id"],
    )
    unavailable_driver_ids = get_unavailable_driver_ids(availability_date)

    recommendations = []
    busy_drivers = []
    for driver in drivers:
        driver_id = driver["id"]
        driver_workload = workload.get(driver_id, {})
        active_route_code = driver_workload.get("selected_date_active_route_code")
        has_active_route = driver_workload.get("selected_date_active_route_count", 0) > 0
        same_date_assignment_count = driver_workload.get("date_route_count", 0)
        unfinished_previous_route_count = driver_workload.get("unfinished_previous_route_count", 0)
        is_unavailable = driver_id in unavailable_driver_ids
        default_vehicle_match = bool(
            route.get("vehicle_id")
            and driver.get("default_vehicle_id")
            and driver.get("default_vehicle_id") == route.get("vehicle_id")
        )
        already_assigned = route.get("driver_id") == driver_id
        from app.services.driver_competency_service import get_route_eligibility

        competency_eligibility = get_route_eligibility(driver, route_vehicle)

        score = 0
        score_breakdown = []
        reasons = []
        highlights = []
        availability = "available"

        if not competency_eligibility.get("eligible"):
            availability = "ineligible"
            score -= 200
            score_breakdown.append(
                {
                    "criterion": "competency_ineligible",
                    "points": -200,
                }
            )
            reasons.extend(competency_eligibility.get("blockers") or ["competency_ineligible"])
        elif already_assigned:
            score += DRIVER_SCORE_ALREADY_ASSIGNED_BONUS
            score_breakdown.append(
                {
                    "criterion": "already_assigned",
                    "points": DRIVER_SCORE_ALREADY_ASSIGNED_BONUS,
                }
            )
            reasons.append("already_assigned")
            highlights.append("already_assigned")
        if is_unavailable:
            availability = "unavailable"
            score -= DRIVER_SCORE_UNAVAILABLE_PENALTY
            score_breakdown.append(
                {
                    "criterion": "unavailable",
                    "points": -DRIVER_SCORE_UNAVAILABLE_PENALTY,
                }
            )
            reasons.append("on_leave")
        elif has_active_route:
            availability = "busy"
            score -= DRIVER_SCORE_BUSY_PENALTY
            score_breakdown.append(
                {
                    "criterion": "busy",
                    "points": -DRIVER_SCORE_BUSY_PENALTY,
                }
            )
        else:
            score += DRIVER_SCORE_AVAILABLE_BONUS
            score_breakdown.append(
                {
                    "criterion": "available",
                    "points": DRIVER_SCORE_AVAILABLE_BONUS,
                }
            )
            reasons.append("no_active_route")
            highlights.append("available_now")

        if same_date_assignment_count == 0:
            score += DRIVER_SCORE_NO_SAME_DATE_ROUTE_BONUS
            score_breakdown.append(
                {
                    "criterion": "same_date_route_load",
                    "points": DRIVER_SCORE_NO_SAME_DATE_ROUTE_BONUS,
                    "count": 0,
                }
            )
            reasons.append("no_same_date_route")
            highlights.append("light_load")
        elif same_date_assignment_count == 1:
            score += DRIVER_SCORE_ONE_SAME_DATE_ROUTE_BONUS
            score_breakdown.append(
                {
                    "criterion": "same_date_route_load",
                    "points": DRIVER_SCORE_ONE_SAME_DATE_ROUTE_BONUS,
                    "count": 1,
                }
            )
            reasons.append("light_same_date_load")
            highlights.append("light_load")
        else:
            score_breakdown.append(
                {
                    "criterion": "same_date_route_load",
                    "points": 0,
                    "count": same_date_assignment_count,
                }
            )
            reasons.append("same_date_load")

        if unfinished_previous_route_count > 0:
            unfinished_route_penalty = (
                DRIVER_SCORE_UNFINISHED_ROUTE_PENALTY
                * unfinished_previous_route_count
            )
            score -= unfinished_route_penalty
            score_breakdown.append(
                {
                    "criterion": "unfinished_previous_route",
                    "points": -unfinished_route_penalty,
                    "count": unfinished_previous_route_count,
                }
            )
            reasons.append("unfinished_previous_route")

        payload = {
            "driver_id": driver_id,
            "driver_code": driver.get("driver_code"),
            "full_name": driver.get("full_name"),
            "phone": driver.get("phone"),
            "default_vehicle_code": vehicle_code_by_id.get(driver.get("default_vehicle_id")) or "-",
            "default_vehicle_match": default_vehicle_match,
            "same_date_assignment_count": same_date_assignment_count,
            "active_route_code": active_route_code if has_active_route else None,
            "unfinished_previous_route_count": unfinished_previous_route_count,
            "unfinished_previous_route_code": driver_workload.get("unfinished_previous_route_code"),
            "unfinished_previous_route_service_date": driver_workload.get("unfinished_previous_route_service_date"),
            "unfinished_previous_route_completed_stops": driver_workload.get("unfinished_previous_route_completed_stops", 0),
            "unfinished_previous_route_total_stops": driver_workload.get("unfinished_previous_route_total_stops", 0),
            "already_assigned": already_assigned,
            "availability": availability,
            "score": score,
            "score_breakdown": score_breakdown,
            "reasons": reasons,
            "highlights": highlights,
            "competency_eligibility": competency_eligibility,
            "vehicle_type": competency_eligibility.get("vehicle_type"),
            "required_sim_class": competency_eligibility.get("required_sim_class"),
            "sim_class": competency_eligibility.get("sim_class"),
            "competency_status": competency_eligibility.get("competency_status"),
        }

        if availability == "available":
            recommendations.append(payload)
        else:
            busy_drivers.append(payload)

    recommendations.sort(
        key=lambda item: (
            -item["score"],
            item["same_date_assignment_count"],
            item["driver_code"] or "",
        )
    )
    busy_drivers.sort(key=lambda item: (item["driver_code"] or ""))

    if recommendations and (
        len(recommendations) == 1
        or recommendations[0]["score"] > recommendations[1]["score"]
    ):
        recommendations[0]["highlights"] = ["best_match", *recommendations[0]["highlights"]]

    # Full ranked list (available + busy) so the manual dropdown can show every
    # driver's rank/score instead of leaving the operator to pick blindly.
    all_ranked = sorted(
        recommendations + busy_drivers,
        key=lambda item: (
            -item["score"],
            item["same_date_assignment_count"],
            item["driver_code"] or "",
        ),
    )
    for index, item in enumerate(all_ranked):
        item["rank"] = index + 1

    return {
        "route_id": route["id"],
        "service_date": service_date,
        "availability_date": availability_date,
        "recommended": recommendations[:5],
        "all_ranked": all_ranked,
        "busy_driver_count": len(busy_drivers),
        "total_active_drivers": len(drivers),
    }


def _maybe_mark_self_unavailable(driver, profile_id, reason_note, also_unavailable, *, reason_type="other"):
    """Opsi B bridge: when a driver reports a route issue AND flags they cannot
    work the rest of the day, create today's leave so remaining routes are freed
    and no new route is assigned. Safe to ignore if already marked (409)."""
    if not also_unavailable:
        return
    try:
        create_driver_unavailability(
            driver,
            _operational_today_iso(),
            reason_type=reason_type or "other",
            reason_note=(f"Auto from route issue report: {reason_note}")[:500],
            source="route_issue",
            created_by=profile_id,
        )
    except Exception:
        # Best-effort: the route interrupt already succeeded; never fail it just
        # because the leave record could not be created (already exists, table
        # not migrated, etc.).
        pass


def reject_driver_route(
    profile_id: str,
    route_id: str,
    *,
    reason: str,
    issue_type: str | None = None,
    evidence_photo_urls: list[str] | None = None,
    also_unavailable: bool = False,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)
    clean_reason = (reason or "").strip()

    if not clean_reason:
        raise HTTPException(status_code=400, detail="Reason is required")

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    if route.get("route_status") in {"completed", "cancelled"}:
        raise HTTPException(status_code=400, detail="Completed or cancelled routes cannot be rejected")

    normalized_evidence_photo_urls = _validate_driver_evidence_list(
        evidence_photo_urls,
        route["id"],
        "evidence_photo_urls",
    )

    if route.get("route_status") in {"in_progress", "pickup_completed"}:
        return interrupt_driver_route(
            profile_id,
            route["id"],
            reason=clean_reason,
            issue_type=issue_type or "driver_cannot_continue",
            evidence_photo_urls=normalized_evidence_photo_urls,
            also_unavailable=also_unavailable,
        )

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": None,
                "route_status": "optimized",
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "rejected", rejection_reason=clean_reason)
    _upsert_route_execution(route["id"], "reassignment_needed")
    _insert_route_issue(
        route["id"],
        driver,
        issue_type or "driver_rejected_route",
        "medium",
        clean_reason,
        evidence_photo_urls=normalized_evidence_photo_urls,
    )
    _update_route_cache(route["id"], driver_code="", route_status="optimized")

    _maybe_mark_self_unavailable(
        driver,
        profile_id,
        clean_reason,
        also_unavailable,
        reason_type=issue_type or "other",
    )
    return _build_driver_dashboard_payload(driver)


def interrupt_driver_route(
    profile_id: str,
    route_id: str,
    *,
    reason: str,
    issue_type: str | None = None,
    evidence_photo_urls: list[str] | None = None,
    also_unavailable: bool = False,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)
    clean_reason = (reason or "").strip()

    if not clean_reason:
        raise HTTPException(status_code=400, detail="Reason is required")

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    if route.get("route_status") in {"completed", "cancelled"}:
        raise HTTPException(status_code=400, detail="Completed or cancelled routes cannot be interrupted")

    normalized_evidence_photo_urls = _validate_driver_evidence_list(
        evidence_photo_urls,
        route["id"],
        "evidence_photo_urls",
    )

    now_iso = _now_iso()
    interrupted_issue_type = issue_type or "driver_emergency_stop"
    should_mark_unavailable = also_unavailable or interrupted_issue_type in {"accident", "medical_emergency"}

    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": None,
                "route_status": "interrupted",
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "interrupted", rejection_reason=clean_reason)
    _upsert_route_execution(route["id"], "interrupted")
    _insert_route_issue(
        route["id"],
        driver,
        interrupted_issue_type,
        "high",
        clean_reason,
        evidence_photo_urls=normalized_evidence_photo_urls,
    )
    _update_route_cache(route["id"], driver_code="", route_status="interrupted")

    _maybe_mark_self_unavailable(
        driver,
        profile_id,
        clean_reason,
        should_mark_unavailable,
        reason_type=interrupted_issue_type,
    )
    return _build_driver_dashboard_payload(driver)


def _resolve_driver_service_date(service_date: str | None = None) -> str:
    return service_date or _operational_today_iso()


def _build_driver_dashboard_payload(driver: dict, service_date: str | None = None):
    selected_service_date = _resolve_driver_service_date(service_date)
    available_service_dates = _get_available_run_service_dates()
    profile = (
        _fetch_single(
            "profiles",
            [("eq", "id", driver.get("profile_id"))],
            select_query="*",
        )
        if driver.get("profile_id")
        else None
    )
    assigned_route_rows = _fetch_rows(
        "routes",
        filters=[("eq", "driver_id", driver["id"])],
        select_query="id,route_code,optimization_run_id,driver_id,vehicle_id,route_status,total_distance_km,estimated_duration_min,estimated_fuel_l,confirmed_at,updated_at",
        order_by="updated_at",
        desc=True,
    )
    confirmation_rows = _fetch_rows(
        "driver_confirmations",
        filters=[("eq", "driver_id", driver["id"])],
        select_query="route_id,confirmation_status,confirmed_at,rejection_reason,created_at",
        order_by="created_at",
        desc=True,
    )
    confirmed_route_ids = [row["route_id"] for row in confirmation_rows if row.get("route_id")]
    confirmed_route_rows = _fetch_rows(
        "routes",
        filters=[("in", "id", confirmed_route_ids)] if confirmed_route_ids else None,
        select_query="id,route_code,optimization_run_id,driver_id,vehicle_id,route_status,total_distance_km,estimated_duration_min,estimated_fuel_l,confirmed_at,updated_at",
        order_by="updated_at",
        desc=True,
    ) if confirmed_route_ids else []

    route_by_id = {}
    for row in [*assigned_route_rows, *confirmed_route_rows]:
        route_by_id[row["id"]] = row
    route_rows = list(route_by_id.values())
    route_ids = [row["id"] for row in route_rows]

    run_ids = list({row.get("optimization_run_id") for row in route_rows if row.get("optimization_run_id")})
    run_rows = _fetch_rows(
        "optimization_runs",
        filters=[("in", "id", run_ids)] if run_ids else None,
        select_query="id,service_date,run_code",
    ) if run_ids else []
    run_map = {row["id"]: row for row in run_rows}

    confirmation_map = {}
    for row in confirmation_rows:
        route_id = row.get("route_id")
        if route_id and route_id not in confirmation_map:
            confirmation_map[route_id] = row

    route_execution_rows = _fetch_rows(
        "route_executions",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="route_id,execution_status,started_at,finished_at,updated_at",
    ) if route_ids else []
    route_execution_map = {row["route_id"]: row for row in route_execution_rows}

    route_stop_rows = _fetch_rows(
        "route_stops",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="id,route_id,stop_status",
    ) if route_ids else []
    route_stop_summary: dict[str, dict] = {}
    for row in route_stop_rows:
        summary = route_stop_summary.setdefault(row["route_id"], {"total": 0, "completed": 0})
        summary["total"] += 1
        if row.get("stop_status") == "completed":
            summary["completed"] += 1

    issue_rows = _fetch_rows(
        "issues",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="id,route_id,issue_type,severity,note,reported_by,reported_at",
        order_by="reported_at",
        desc=True,
    ) if route_ids else []
    issue_rows_by_route: dict[str, list[dict]] = {}
    for issue in issue_rows:
        if issue.get("route_id"):
            issue_rows_by_route.setdefault(issue["route_id"], []).append(issue)

    active_route_candidates = [
        row
        for row in route_rows
        if row.get("driver_id") == driver["id"] and row.get("route_status") in ACTIVE_ROUTE_STATUSES
    ]
    for row in active_route_candidates:
        row["_service_date"] = str(run_map.get(row.get("optimization_run_id"), {}).get("service_date") or "")
    active_route_priority = {
        "pending_driver_confirmation": 0,
        "pickup_completed": 1,
        "in_progress": 2,
        "confirmed": 3,
    }
    active_route_candidates.sort(key=lambda row: str(row.get("updated_at") or ""), reverse=True)
    active_route_candidates.sort(key=lambda row: active_route_priority.get(row.get("route_status"), 9))
    active_route_candidates.sort(key=lambda row: 0 if row.get("_service_date") == selected_service_date else 1)
    active_route_row = active_route_candidates[0] if active_route_candidates else None
    active_route = optimization_service.get_route_detail(active_route_row["id"]) if active_route_row else None
    latest_location_map = _get_latest_driver_locations([active_route_row["id"]]) if active_route_row else {}
    latest_location = latest_location_map.get(active_route_row["id"]) if active_route_row else None
    next_stop = None
    vehicle_ids = list(
        {
            vehicle_id
            for vehicle_id in [
                driver.get("default_vehicle_id"),
                active_route_row.get("vehicle_id") if active_route_row else None,
            ]
            if vehicle_id
        }
    )
    vehicle_rows = _fetch_rows(
        "vehicles",
        filters=[("in", "id", vehicle_ids)] if vehicle_ids else None,
        select_query="id,vehicle_code,plate_number,vehicle_type,active,depot_id",
    ) if vehicle_ids else []
    vehicle_map = {row["id"]: row for row in vehicle_rows}
    depot_ids = list({row.get("depot_id") for row in vehicle_rows if row.get("depot_id")})
    depot_rows = _fetch_rows(
        "depots",
        filters=[("in", "id", depot_ids)] if depot_ids else None,
        select_query="id,depot_code,name",
    ) if depot_ids else []
    depot_map = {row["id"]: row for row in depot_rows}

    def serialize_vehicle(vehicle_row: dict | None):
        if not vehicle_row:
            return None

        depot = depot_map.get(vehicle_row.get("depot_id"), {})
        return {
            "id": vehicle_row["id"],
            "vehicle_code": vehicle_row.get("vehicle_code") or "-",
            "plate_number": vehicle_row.get("plate_number") or "-",
            "vehicle_type": vehicle_row.get("vehicle_type") or "-",
            "status": "active" if vehicle_row.get("active") else "inactive",
            "depot_code": depot.get("depot_code") or "-",
            "depot_name": depot.get("name") or "-",
        }

    if active_route:
        for stop in active_route.get("stops", []):
            stop["pickup_point_photo_signed_url"] = _create_customer_pickup_photo_signed_url(
                stop.get("pickup_point_photo_url")
            )
        active_route_service_date = str(run_map.get(active_route_row.get("optimization_run_id"), {}).get("service_date") or "-")
        is_replacement_route = bool(issue_rows_by_route.get(active_route_row["id"])) or (
            bool(active_route_service_date and active_route_service_date != "-")
            and active_route_service_date != selected_service_date
        )
        pending_stops = [
            stop
            for stop in active_route.get("stops", [])
            if stop.get("stop_status") not in {"completed", "cancelled"}
        ]
        next_stop = pending_stops[0] if pending_stops else None
        active_route["navigation_url"] = active_route.get("route_navigation_url")
        active_route["service_date"] = active_route_service_date
        active_route["original_service_date"] = active_route_service_date
        active_route["assigned_at"] = active_route_row.get("updated_at")
        active_route["is_replacement_route"] = is_replacement_route
        active_route["is_carry_over_route"] = active_route_service_date != selected_service_date
        active_route["tracking"] = {
            **get_tracking_runtime_config(),
            "latest_location": latest_location,
        }

    route_history_flat = []
    for row in sorted(
        route_rows,
        key=lambda item: (
            str(run_map.get(item.get("optimization_run_id"), {}).get("service_date") or ""),
            str(item.get("updated_at") or ""),
        ),
        reverse=True,
    ):
        execution = route_execution_map.get(row["id"], {})
        confirmation = confirmation_map.get(row["id"], {})
        issues = issue_rows_by_route.get(row["id"], [])
        latest_issue = issues[0] if issues else {}
        stop_summary = route_stop_summary.get(row["id"], {"total": 0, "completed": 0})
        derived_status = (
            "interrupted"
            if confirmation.get("confirmation_status") == "interrupted" or execution.get("execution_status") == "interrupted"
            else "rejected"
            if confirmation.get("confirmation_status") == "rejected"
            else row.get("route_status") or execution.get("execution_status") or "optimized"
        )
        route_history_flat.append(
            {
                "route_id": row["id"],
                "route_code": optimization_service._display_code(row.get("route_code")),
                "service_date": str(run_map.get(row.get("optimization_run_id"), {}).get("service_date") or "-"),
                "route_status": derived_status,
                "execution_status": execution.get("execution_status") or derived_status,
                "total_distance_km": float(row.get("total_distance_km") or 0),
                "completed_stops": stop_summary["completed"],
                "total_stops": stop_summary["total"],
                "issue_count": len(issues),
                "latest_issue_type": latest_issue.get("issue_type"),
                "latest_issue_severity": latest_issue.get("severity"),
                "latest_issue_note": latest_issue.get("note"),
                "has_warning": bool(issues) or derived_status in {"interrupted", "rejected", "cancelled"},
                "started_at": execution.get("started_at") or row.get("confirmed_at") or confirmation.get("confirmed_at"),
                "finished_at": execution.get("finished_at"),
                "updated_at": execution.get("updated_at") or row.get("updated_at") or confirmation.get("created_at"),
            }
        )

    route_history_groups = []
    for row in route_history_flat:
        if not route_history_groups or route_history_groups[-1]["service_date"] != row["service_date"]:
            route_history_groups.append({"service_date": row["service_date"], "routes": []})
        route_history_groups[-1]["routes"].append(row)

    unfinished_previous_routes = [
        row
        for row in route_history_flat
        if row.get("service_date") != selected_service_date
        and row.get("route_status") in {"pending_driver_confirmation", "confirmed", "in_progress", "pickup_completed"}
    ]

    notifications = []
    if active_route:
        notification_type = "replacement_route_assigned" if active_route.get("is_replacement_route") else "route_assigned"
        notifications.append(
            {
                "id": f"{notification_type}-{active_route['route_id']}-{active_route.get('assigned_at') or ''}",
                "type": notification_type,
                "tone": "amber" if active_route.get("is_replacement_route") else "emerald",
                "route_id": active_route.get("route_id"),
                "route_code": active_route.get("route_code"),
                "area_label": active_route.get("area_label") or active_route.get("cluster_code") or "-",
                "original_service_date": active_route.get("original_service_date"),
                "assigned_at": active_route.get("assigned_at"),
                "route_status": active_route.get("route_status"),
                "stop_count": len(active_route.get("stops", [])),
                "target_path": "/driver/route",
                "created_at": active_route.get("assigned_at"),
            }
        )
    if next_stop:
        notifications.append(
            {
                "id": f"stop-{next_stop['stop_id']}",
                "type": "next_stop",
                "tone": "sky",
                "route_id": active_route.get("route_id") if active_route else None,
                "route_code": active_route.get("route_code") if active_route else None,
                "node_code": next_stop.get("node_code"),
                "node_name": next_stop.get("node_name"),
                "target_path": "/driver/route",
            }
        )
    completed_count = sum(1 for row in route_history_flat if row.get("route_status") == "completed")
    if completed_count:
        notifications.append(
            {
                "id": "history-summary",
                "type": "history_summary",
                "tone": "slate",
                "completed_count": completed_count,
                "target_path": "/driver/history",
            }
        )

    competency_summary = None
    try:
        from app.services.driver_competency_service import get_driver_competency_summary

        competency_summary = get_driver_competency_summary(str(driver.get("profile_id")))
        for test in competency_summary.get("latest_tests") or []:
            effective_status = test.get("effective_status") or test.get("status")
            if effective_status == "scheduled":
                notifications.append(
                    {
                        "id": f"competency-scheduled-{test.get('id')}",
                        "type": "competency_test_scheduled",
                        "tone": "sky",
                        "vehicle_type": test.get("vehicle_type"),
                        "scheduled_at": test.get("scheduled_at"),
                        "test_location": test.get("test_location"),
                        "assessor_name": test.get("assessor_name"),
                        "contact_phone": test.get("contact_phone"),
                        "target_path": "/driver/profile",
                        "created_at": test.get("created_at"),
                    }
                )
            elif effective_status in {"retest_required", "failed", "expired", "under_review", "suspended"}:
                notifications.append(
                    {
                        "id": f"competency-action-{test.get('id')}-{effective_status}",
                        "type": "competency_action_required",
                        "tone": "rose" if effective_status in {"failed", "suspended"} else "amber",
                        "vehicle_type": test.get("vehicle_type"),
                        "competency_status": effective_status,
                        "target_path": "/driver/profile",
                        "created_at": test.get("updated_at") or test.get("created_at"),
                    }
                )
    except Exception:
        competency_summary = None

    return {
        "driver": {
            "id": driver["id"],
            "driver_code": driver.get("driver_code"),
            "profile_id": driver.get("profile_id"),
            "full_name": profile.get("full_name") if profile else driver.get("full_name"),
            "username": profile.get("username") if profile else None,
            "email": profile.get("email") if profile else None,
            "phone": driver.get("phone") or (profile.get("phone") if profile else None),
            "site": profile.get("site") if profile else None,
            "plate": profile.get("plate") if profile else None,
            "vehicle_type": profile.get("vehicle_type") if profile else None,
            "sim_url": profile.get("sim_url") if profile else None,
            "photo_url": profile.get("photo_url") if profile else None,
            "status": driver.get("status"),
            "default_vehicle": serialize_vehicle(vehicle_map.get(driver.get("default_vehicle_id"))),
            "assigned_vehicle": serialize_vehicle(vehicle_map.get(active_route_row.get("vehicle_id"))) if active_route_row else None,
        },
        "selected_service_date": selected_service_date,
        "available_service_dates": available_service_dates,
        "active_route": active_route,
        "next_stop": {
            **next_stop,
            "navigation_url": build_navigation_url(next_stop.get("latitude"), next_stop.get("longitude")) if next_stop else None,
        } if next_stop else None,
        "recent_routes": route_history_flat[:5],
        "route_history": route_history_groups,
        "route_history_flat": route_history_flat,
        "unfinished_previous_routes": unfinished_previous_routes,
        "tracking_config": get_tracking_runtime_config(),
        "notifications": notifications,
        "competency": competency_summary,
    }


def get_driver_dashboard(profile_id: str, service_date: str | None = None):
    driver = _get_driver_record_by_profile(profile_id)
    return _build_driver_dashboard_payload(driver, service_date=service_date)


def start_driver_route(profile_id: str, route_id: str):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "route_status": "in_progress",
                "confirmed_at": now_iso,
                "dispatched_at": route.get("dispatched_at") or now_iso,
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "confirmed", confirmed_at=now_iso)
    _upsert_route_execution(route["id"], "in_progress", started_at=now_iso)
    _update_route_cache(route["id"], driver_code=driver.get("driver_code"), route_status="in_progress")

    return _build_driver_dashboard_payload(driver)


def complete_driver_stop(
    profile_id: str,
    route_id: str,
    stop_id: str,
    *,
    actual_bag_count: int | None = None,
    issue_note: str | None = None,
    proof_photo_url: str | None = None,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    if route.get("route_status") in {"pending_driver_confirmation", "confirmed"}:
        start_driver_route(profile_id, route["id"])
        route = _get_route_record(route["id"])
    elif route.get("route_status") != "in_progress":
        raise HTTPException(status_code=409, detail="Stops can only be completed while the route is in progress")

    stop = _fetch_single(
        "route_stops",
        [("eq", "id", stop_id), ("eq", "route_id", route["id"])],
    )
    if not stop:
        raise HTTPException(status_code=404, detail="Route stop not found")

    if stop.get("stop_status") == "completed":
        return _build_driver_dashboard_payload(driver)

    ordered_stops = _fetch_rows(
        "route_stops",
        filters=[("eq", "route_id", route["id"])],
        select_query="id,stop_order,stop_status",
        order_by="stop_order",
    )
    next_pending_stop = next(
        (item for item in ordered_stops if item.get("stop_status") not in {"completed", "cancelled"}),
        None,
    )
    if next_pending_stop and next_pending_stop.get("id") != stop["id"]:
        raise HTTPException(
            status_code=409,
            detail="Stops must be completed in their planned order.",
        )

    normalized_proof_photo_url = _validate_driver_evidence_reference(
        proof_photo_url,
        route["id"],
        "proof_photo_url",
    )

    now_iso = _now_iso()
    (
        supabase_admin.table("route_stops")
        .update({"stop_status": "completed", "updated_at": now_iso})
        .eq("id", stop["id"])
        .execute()
    )
    _upsert_stop_execution(
        stop["id"],
        actual_bag_count=actual_bag_count,
        issue_note=issue_note,
        proof_photo_url=normalized_proof_photo_url,
    )

    remaining_stops = _fetch_rows(
        "route_stops",
        filters=[("eq", "route_id", route["id"])],
        select_query="id,stop_status",
        order_by="stop_order",
    )
    pending_remaining = [row for row in remaining_stops if row.get("stop_status") not in {"completed", "cancelled"}]
    new_route_status = "pickup_completed" if not pending_remaining else "in_progress"

    route_update_payload = {"route_status": new_route_status, "updated_at": now_iso}
    (
        supabase_admin.table("routes")
        .update(route_update_payload)
        .eq("id", route["id"])
        .execute()
    )

    _upsert_route_execution(route["id"], new_route_status)

    _update_route_cache(
        route["id"],
        driver_code=driver.get("driver_code"),
        route_status=new_route_status,
        stop_status_updates={stop["id"]: "completed"},
    )

    return _build_driver_dashboard_payload(driver)


def close_driver_route(profile_id: str, route_id: str):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    if route.get("route_status") != "pickup_completed":
        raise HTTPException(status_code=409, detail="Route can only be closed after all pickups are completed")

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update({"route_status": "completed", "updated_at": now_iso})
        .eq("id", route["id"])
        .execute()
    )
    _upsert_route_execution(route["id"], "completed", finished_at=now_iso)
    _update_route_cache(route["id"], driver_code=driver.get("driver_code"), route_status="completed")

    return _build_driver_dashboard_payload(driver)


def update_driver_location(profile_id: str, route_id: str, *, latitude: float, longitude: float, heading: float | None = None, speed_kph: float | None = None, source: str = "driver_device"):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")
    if route.get("route_status") not in ACTIVE_ROUTE_STATUSES:
        raise HTTPException(status_code=409, detail="Driver location can only be updated for an active route")

    _enforce_location_update_rate_limit(route["id"], driver["id"])

    location = _upsert_driver_location(
        route["id"],
        driver["id"],
        latitude,
        longitude,
        heading=heading,
        speed_kph=speed_kph,
        source=source,
    )

    return location


def get_route_monitoring(service_date: str | None = None):
    available_service_dates = _get_available_run_service_dates()

    # Monitoring is always read one service date at a time: every dashboard
    # tile scopes itself to a single date, and the monitoring board asks the
    # operator to pick one before it shows anything useful. Resolving the date
    # here lets the database do the filtering. Previously this pulled every
    # route ever created and discarded all but one day of it in Python, so the
    # endpoint grew heavier with each day the system ran.
    selected_service_date = service_date or (
        available_service_dates[0] if available_service_dates else None
    )

    run_rows = (
        _fetch_rows(
            "optimization_runs",
            filters=[("eq", "service_date", selected_service_date)],
            select_query="id,service_date,run_code,run_status",
        )
        if selected_service_date
        else []
    )
    run_map = {
        row["id"]: row
        for row in run_rows
        if str(row.get("run_status") or "").lower() not in INACTIVE_OPTIMIZATION_RUN_STATUSES
    }
    run_ids = list(run_map.keys())

    route_rows = (
        _fetch_rows(
            "routes",
            filters=[("in", "optimization_run_id", run_ids)],
            select_query="id,route_code,optimization_run_id,cluster_id,vehicle_id,driver_id,route_status,total_distance_km,estimated_duration_min,estimated_fuel_l,dispatched_at,confirmed_at,updated_at",
            order_by="updated_at",
            desc=True,
        )
        if run_ids
        else []
    )

    if not route_rows:
        return {
            "selected_service_date": selected_service_date,
            "available_service_dates": available_service_dates,
            "summary": {
                "total_routes": 0,
                "in_progress": 0,
                "pending_driver_confirmation": 0,
                "completed": 0,
                "active_issues": 0,
            },
            "tracking_config": get_tracking_runtime_config(),
            "routes": [],
        }

    # Derived from the already-filtered routes, so the lookup queries below
    # only carry ids for the selected date.
    cluster_ids = list({row["cluster_id"] for row in route_rows if row.get("cluster_id")})
    vehicle_ids = list({row["vehicle_id"] for row in route_rows if row.get("vehicle_id")})
    driver_ids = list({row["driver_id"] for row in route_rows if row.get("driver_id")})
    route_ids = [row["id"] for row in route_rows]

    cluster_rows = _fetch_rows(
        "clusters",
        filters=[("in", "id", cluster_ids)] if cluster_ids else None,
        select_query="id,cluster_code,area_label",
    )
    cluster_map = {row["id"]: row for row in cluster_rows}

    vehicle_rows = _fetch_rows(
        "vehicles",
        filters=[("in", "id", vehicle_ids)] if vehicle_ids else None,
        select_query="id,vehicle_code",
    )
    vehicle_map = {row["id"]: row for row in vehicle_rows}

    driver_rows = _fetch_rows(
        "drivers",
        filters=[("in", "id", driver_ids)] if driver_ids else None,
        select_query="id,driver_code,full_name",
    )
    driver_map = {row["id"]: row for row in driver_rows}

    route_stop_rows = _fetch_rows(
        "route_stops",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="id,route_id,pickup_job_id,stop_order,arrival_eta,stop_status",
        order_by="stop_order",
    )
    route_stops_map: dict[str, list[dict]] = {}
    pickup_job_ids = []
    route_stop_map: dict[str, dict] = {}
    for row in route_stop_rows:
        route_stops_map.setdefault(row["route_id"], []).append(row)
        pickup_job_ids.append(row["pickup_job_id"])
        route_stop_map[row["id"]] = row

    jobs_by_id = optimization_service._fetch_enriched_jobs_by_ids(pickup_job_ids) if pickup_job_ids else {}
    driver_location_map = _get_latest_driver_locations(route_ids)
    stop_execution_rows = []
    if route_stop_map:
        try:
            stop_execution_rows = _fetch_rows(
                "stop_executions",
                filters=[("in", "route_stop_id", list(route_stop_map.keys()))],
                select_query="route_stop_id,pickup_completed_at,proof_photo_url,actual_bag_count,issue_note,updated_at",
                order_by="pickup_completed_at",
                desc=True,
            )
        except Exception:
            # Keep monitoring available even if a legacy stop_executions schema
            # has not been updated yet. The latest stop-execution snapshot is
            # optional for rendering the monitoring overview.
            stop_execution_rows = []
    latest_stop_execution_by_route: dict[str, dict] = {}
    for execution in stop_execution_rows:
        route_stop = route_stop_map.get(execution.get("route_stop_id"))
        route_id = route_stop.get("route_id") if route_stop else None
        if not route_id or route_id in latest_stop_execution_by_route:
            continue
        latest_stop_execution_by_route[route_id] = execution

    issue_rows = _fetch_rows(
        "issues",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="id,route_id,issue_type,severity,note,reported_by,reported_at,evidence_photo_urls",
        order_by="reported_at",
        desc=True,
    )
    issue_rows_by_route: dict[str, list[dict]] = {}
    for issue in issue_rows:
        if issue.get("route_id"):
            issue_rows_by_route.setdefault(issue["route_id"], []).append(issue)

    serialized_routes = []
    for row in route_rows:
        stops = route_stops_map.get(row["id"], [])
        total_stops = len(stops)
        completed_stops = sum(1 for stop in stops if stop.get("stop_status") == "completed")
        next_stop_row = next(
            (stop for stop in stops if stop.get("stop_status") not in {"completed", "cancelled"}),
            None,
        )
        next_stop_job = jobs_by_id.get(next_stop_row["pickup_job_id"], {}) if next_stop_row else {}
        run = run_map.get(row.get("optimization_run_id"), {})
        cluster = cluster_map.get(row.get("cluster_id"), {})
        vehicle = vehicle_map.get(row.get("vehicle_id"), {})
        driver = driver_map.get(row.get("driver_id"), {})
        latest_location = driver_location_map.get(row["id"])
        route_issues = issue_rows_by_route.get(row["id"], [])
        latest_issue = route_issues[0] if route_issues else {}
        latest_execution = latest_stop_execution_by_route.get(row["id"], {})
        latest_execution_stop = route_stop_map.get(latest_execution.get("route_stop_id")) if latest_execution else None
        latest_execution_job = jobs_by_id.get(latest_execution_stop.get("pickup_job_id"), {}) if latest_execution_stop else {}

        serialized_routes.append(
            {
                "route_id": row["id"],
                "route_code": optimization_service._display_code(row.get("route_code")),
                "service_date": str(run.get("service_date") or "-"),
                "run_code": run.get("run_code"),
                "cluster_code": optimization_service._display_code(cluster.get("cluster_code")) if cluster else "-",
                "area_label": cluster.get("area_label") or "-",
                "vehicle_code": vehicle.get("vehicle_code") or "-",
                "driver_code": driver.get("driver_code") or "-",
                "driver_name": driver.get("full_name") or "-",
                "route_status": row.get("route_status") or "optimized",
                "total_distance_km": float(row.get("total_distance_km") or 0),
                "estimated_duration_min": int(row.get("estimated_duration_min") or 0),
                "total_stops": total_stops,
                "completed_stops": completed_stops,
                "remaining_stops": max(total_stops - completed_stops, 0),
                "progress_ratio": round((completed_stops / total_stops), 2) if total_stops else 0,
                "next_stop_code": next_stop_job.get("node_code") or "-",
                "next_stop_name": next_stop_job.get("node_name") or "-",
                "next_stop_eta": next_stop_row.get("arrival_eta") if next_stop_row else None,
                "navigation_url": build_navigation_url(next_stop_job.get("latitude"), next_stop_job.get("longitude")),
                "latest_location": latest_location,
                "issue_count": len(route_issues),
                "latest_issue_type": latest_issue.get("issue_type"),
                "latest_issue_severity": latest_issue.get("severity"),
                "latest_issue_note": latest_issue.get("note"),
                "latest_issue_reported_by": latest_issue.get("reported_by"),
                "latest_issue_reported_at": latest_issue.get("reported_at"),
                "latest_issue_photo_urls": _parse_json_array(latest_issue.get("evidence_photo_urls")),
                "latest_stop_proof_photo_url": latest_execution.get("proof_photo_url"),
                "latest_stop_completed_at": latest_execution.get("pickup_completed_at"),
                "latest_stop_actual_bag_count": latest_execution.get("actual_bag_count"),
                "latest_stop_issue_note": latest_execution.get("issue_note"),
                "latest_stop_code": latest_execution_job.get("node_code") or "-",
                "latest_stop_name": latest_execution_job.get("node_name") or "-",
                "confirmed_at": row.get("confirmed_at"),
                "updated_at": row.get("updated_at"),
            }
        )

    return {
        "selected_service_date": selected_service_date,
        "available_service_dates": available_service_dates,
        "summary": {
            "total_routes": len(serialized_routes),
            "in_progress": sum(1 for row in serialized_routes if row["route_status"] in {"in_progress", "pickup_completed"}),
            "pending_driver_confirmation": sum(1 for row in serialized_routes if row["route_status"] == "pending_driver_confirmation"),
            "completed": sum(1 for row in serialized_routes if row["route_status"] == "completed"),
            "active_issues": sum(1 for row in serialized_routes if row["issue_count"] > 0),
        },
        "tracking_config": get_tracking_runtime_config(),
        "routes": serialized_routes,
    }


def _derive_route_issue_status(route_status: str, reported_driver_code: str | None, current_driver_code: str | None) -> str:
    normalized_status = route_status or "optimized"
    if normalized_status in {"completed", "cancelled"}:
        if normalized_status == "completed" and current_driver_code and reported_driver_code and current_driver_code != reported_driver_code:
            return "completed_by_replacement"
        return "closed"
    if normalized_status == "pending_driver_confirmation":
        return "reassigned" if current_driver_code else "open"
    if normalized_status in {"confirmed", "in_progress", "pickup_completed"}:
        if current_driver_code and reported_driver_code and current_driver_code != reported_driver_code:
            return "accepted_by_replacement"
        return "resolved"
    if normalized_status == "interrupted":
        return "open"
    return "open" if not current_driver_code else "reassigned"


def _route_issue_action_note(issue_status: str, route_status: str) -> str | None:
    if issue_status == "completed_by_replacement":
        return "completed_after_reassignment"
    if route_status in {"completed", "cancelled"}:
        return "route_closed"
    if issue_status == "accepted_by_replacement":
        return "resolved_after_reassignment"
    if issue_status == "reassigned":
        return "waiting_replacement_acceptance"
    if issue_status == "resolved":
        return "resolved"
    return None


def get_route_issues(service_date: str | None = None, active_only: bool = True):
    available_service_dates = _get_available_run_service_dates()
    run_filters = [("eq", "service_date", service_date)] if service_date else None
    run_rows = _fetch_rows(
        "optimization_runs",
        filters=run_filters,
        select_query="id,run_code,service_date",
        order_by="service_date",
        desc=True,
    )
    run_ids = [row["id"] for row in run_rows]
    if service_date and not run_ids:
        return {
            "selected_service_date": service_date,
            "available_service_dates": available_service_dates,
            "summary": {
                "total_issues": 0,
                "high_severity": 0,
                "emergency_stops": 0,
                "route_rejections": 0,
            },
            "issues": [],
        }

    route_filters = [("in", "optimization_run_id", run_ids)] if run_ids else None
    route_rows = _fetch_rows(
        "routes",
        filters=route_filters,
        select_query="id,route_code,optimization_run_id,cluster_id,vehicle_id,driver_id,route_status",
        order_by="updated_at",
        desc=True,
    )
    route_ids = [row["id"] for row in route_rows]

    all_issue_rows = _fetch_rows(
        "issues",
        select_query="id,route_id,pickup_job_id,issue_type,severity,note,reported_by,reported_at,evidence_photo_urls",
        order_by="reported_at",
        desc=True,
    )
    if service_date:
        issue_rows = [
            issue
            for issue in all_issue_rows
            if issue.get("route_id") in route_ids or str(issue.get("reported_at") or "").startswith(service_date)
        ]
    elif route_ids:
        issue_rows = [issue for issue in all_issue_rows if issue.get("route_id") in route_ids]
    else:
        issue_rows = all_issue_rows

    extra_issue_route_ids = list({issue.get("route_id") for issue in issue_rows if issue.get("route_id") and issue.get("route_id") not in route_ids})
    if extra_issue_route_ids:
        extra_route_rows = _fetch_rows(
            "routes",
            filters=[("in", "id", extra_issue_route_ids)],
            select_query="id,route_code,optimization_run_id,cluster_id,vehicle_id,driver_id,route_status",
            order_by="updated_at",
            desc=True,
        )
        route_rows.extend(extra_route_rows)
        route_ids.extend([row["id"] for row in extra_route_rows])

    if not route_ids or not issue_rows:
        return {
            "selected_service_date": service_date,
            "available_service_dates": available_service_dates,
            "summary": {
                "total_issues": 0,
                "high_severity": 0,
                "emergency_stops": 0,
                "route_rejections": 0,
                "historical_issues": 0,
            },
            "issues": [],
        }

    missing_run_ids = list({row.get("optimization_run_id") for row in route_rows if row.get("optimization_run_id") and row.get("optimization_run_id") not in run_ids})
    if missing_run_ids:
        run_rows.extend(
            _fetch_rows(
                "optimization_runs",
                filters=[("in", "id", missing_run_ids)],
                select_query="id,run_code,service_date",
            )
        )
    run_map = {row["id"]: row for row in run_rows}
    route_map = {row["id"]: row for row in route_rows}
    cluster_ids = list({row.get("cluster_id") for row in route_rows if row.get("cluster_id")})
    vehicle_ids = list({row.get("vehicle_id") for row in route_rows if row.get("vehicle_id")})
    driver_ids = list({row.get("driver_id") for row in route_rows if row.get("driver_id")})
    reported_driver_codes = list({issue.get("reported_by") for issue in issue_rows if issue.get("reported_by")})

    cluster_rows = _fetch_rows(
        "clusters",
        filters=[("in", "id", cluster_ids)] if cluster_ids else None,
        select_query="id,cluster_code,area_label",
    )
    cluster_map = {row["id"]: row for row in cluster_rows}
    vehicle_rows = _fetch_rows(
        "vehicles",
        filters=[("in", "id", vehicle_ids)] if vehicle_ids else None,
        select_query="id,vehicle_code",
    )
    vehicle_map = {row["id"]: row for row in vehicle_rows}
    driver_rows = _fetch_rows(
        "drivers",
        filters=[("in", "id", driver_ids)] if driver_ids else None,
        select_query="id,driver_code,full_name",
    )
    driver_map = {row["id"]: row for row in driver_rows}
    driver_by_code = {row.get("driver_code"): row for row in driver_rows if row.get("driver_code")}
    missing_driver_codes = [code for code in reported_driver_codes if code not in driver_by_code]
    if missing_driver_codes:
        reported_driver_rows = _fetch_rows(
            "drivers",
            filters=[("in", "driver_code", missing_driver_codes)],
            select_query="id,driver_code,full_name",
        )
        driver_by_code.update({row.get("driver_code"): row for row in reported_driver_rows if row.get("driver_code")})

    serialized_issues = []
    for issue in issue_rows:
        route = route_map.get(issue.get("route_id"), {})
        run = run_map.get(route.get("optimization_run_id"), {})
        cluster = cluster_map.get(route.get("cluster_id"), {})
        vehicle = vehicle_map.get(route.get("vehicle_id"), {})
        current_driver = driver_map.get(route.get("driver_id"), {}) or {}
        reported_driver = driver_by_code.get(issue.get("reported_by"), {}) or {}
        display_driver = current_driver or reported_driver
        route_status = route.get("route_status") or "optimized"
        issue_status = _derive_route_issue_status(
            route_status,
            issue.get("reported_by"),
            current_driver.get("driver_code"),
        )
        route_can_reassign = route_status not in {"completed", "cancelled"}
        issue_actionable = issue_status in {"open", "reassigned"} and route_can_reassign

        serialized_issues.append(
            {
                "issue_id": issue["id"],
                "route_id": route.get("id"),
                "route_code": optimization_service._display_code(route.get("route_code")),
                "route_status": route_status,
                "run_code": run.get("run_code"),
                "service_date": str(run.get("service_date") or "-"),
                "cluster_code": optimization_service._display_code(cluster.get("cluster_code")) if cluster else "-",
                "area_label": cluster.get("area_label") or "-",
                "vehicle_code": vehicle.get("vehicle_code") or "-",
                "driver_code": display_driver.get("driver_code") or issue.get("reported_by") or "-",
                "driver_name": display_driver.get("full_name") or "-",
                "original_driver_code": issue.get("reported_by") or current_driver.get("driver_code") or "-",
                "original_driver_name": reported_driver.get("full_name") or "-",
                "reported_by_driver_code": issue.get("reported_by") or "-",
                "reported_by_driver_name": reported_driver.get("full_name") or "-",
                "current_driver_code": current_driver.get("driver_code") or "-",
                "current_driver_name": current_driver.get("full_name") or "-",
                "replacement_driver_code": (
                    current_driver.get("driver_code")
                    if current_driver.get("driver_code") and current_driver.get("driver_code") != issue.get("reported_by")
                    else "-"
                ),
                "replacement_driver_name": (
                    current_driver.get("full_name")
                    if current_driver.get("driver_code") and current_driver.get("driver_code") != issue.get("reported_by")
                    else "-"
                ),
                "issue_type": issue.get("issue_type") or "unknown",
                "severity": issue.get("severity") or "medium",
                "note": issue.get("note") or "-",
                "reported_by": issue.get("reported_by") or "-",
                "reported_at": issue.get("reported_at"),
                "evidence_photo_urls": _parse_json_array(issue.get("evidence_photo_urls")),
                "issue_status": issue_status,
                "issue_actionable": issue_actionable,
                "route_can_reassign": route_can_reassign,
                "action_note": _route_issue_action_note(issue_status, route_status),
            }
        )

    board_issues = [
        issue
        for issue in serialized_issues
        if not active_only or issue["issue_status"] in {"open", "reassigned", "accepted_by_replacement", "completed_by_replacement"}
    ]

    return {
        "selected_service_date": service_date,
        "available_service_dates": available_service_dates,
        "summary": {
            "total_issues": len(board_issues),
            "high_severity": sum(1 for issue in board_issues if issue["severity"] == "high"),
            "emergency_stops": sum(1 for issue in board_issues if issue["issue_type"] == "driver_emergency_stop"),
            "route_rejections": sum(1 for issue in board_issues if issue["issue_type"] == "driver_rejected_route"),
            "historical_issues": len(serialized_issues),
        },
        "issues": board_issues,
    }


def get_route_history(service_date: str | None = None):
    available_service_dates = _get_available_run_service_dates()
    run_filters = [("eq", "service_date", service_date)] if service_date else None
    run_rows = _fetch_rows(
        "optimization_runs",
        filters=run_filters,
        select_query="id,run_code,service_date,trigger_type,run_status,total_jobs,total_clusters,total_routes,started_at,finished_at,created_at",
        order_by="started_at",
        desc=True,
    )

    if not run_rows:
        return {
            "selected_service_date": service_date,
            "available_service_dates": available_service_dates,
            "summary": {
                "total_runs": 0,
                "successful_runs": 0,
                "clustered_runs": 0,
                "executed_routes": 0,
                "completed_routes": 0,
            },
            "run_history": [],
            "execution_history": [],
        }

    run_ids = [row["id"] for row in run_rows]
    route_rows = _fetch_rows(
        "routes",
        filters=[("in", "optimization_run_id", run_ids)],
        select_query="id,route_code,optimization_run_id,cluster_id,vehicle_id,driver_id,route_status,total_distance_km,estimated_duration_min,estimated_fuel_l,confirmed_at,optimized_at,updated_at",
        order_by="updated_at",
        desc=True,
    )
    cluster_ids = list({row.get("cluster_id") for row in route_rows if row.get("cluster_id")})
    vehicle_ids = list({row.get("vehicle_id") for row in route_rows if row.get("vehicle_id")})
    driver_ids = list({row.get("driver_id") for row in route_rows if row.get("driver_id")})
    route_ids = [row["id"] for row in route_rows]

    cluster_rows = _fetch_rows(
        "clusters",
        filters=[("in", "id", cluster_ids)] if cluster_ids else None,
        select_query="id,cluster_code,area_label",
    )
    cluster_map = {row["id"]: row for row in cluster_rows}

    vehicle_rows = _fetch_rows(
        "vehicles",
        filters=[("in", "id", vehicle_ids)] if vehicle_ids else None,
        select_query="id,vehicle_code",
    )
    vehicle_map = {row["id"]: row for row in vehicle_rows}

    driver_rows = _fetch_rows(
        "drivers",
        filters=[("in", "id", driver_ids)] if driver_ids else None,
        select_query="id,driver_code,full_name",
    )
    driver_map = {row["id"]: row for row in driver_rows}

    route_execution_rows = _fetch_rows(
        "route_executions",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="route_id,execution_status,started_at,finished_at,updated_at",
    )
    route_execution_map = {row["route_id"]: row for row in route_execution_rows}

    route_stop_rows = _fetch_rows(
        "route_stops",
        filters=[("in", "route_id", route_ids)] if route_ids else None,
        select_query="id,route_id,stop_status",
    )
    route_stop_summary: dict[str, dict] = {}
    for row in route_stop_rows:
        summary = route_stop_summary.setdefault(row["route_id"], {"total": 0, "completed": 0})
        summary["total"] += 1
        if row.get("stop_status") == "completed":
            summary["completed"] += 1

    route_rows_by_run: dict[str, list[dict]] = {}
    for row in route_rows:
        route_rows_by_run.setdefault(row["optimization_run_id"], []).append(row)

    run_history = []
    for row in run_rows:
        related_routes = route_rows_by_run.get(row["id"], [])
        completed_routes = sum(1 for route in related_routes if route.get("route_status") == "completed")
        in_progress_routes = sum(1 for route in related_routes if route.get("route_status") == "in_progress")
        pending_routes = sum(
            1
            for route in related_routes
            if route.get("route_status") in {"optimized", "pending_driver_confirmation", "confirmed"}
        )
        run_history.append(
            {
                "run_id": row["id"],
                "run_code": row.get("run_code"),
                "service_date": str(row.get("service_date") or "-"),
                "trigger_type": row.get("trigger_type") or "manual",
                "run_status": row.get("run_status") or "queued",
                "total_jobs": int(row.get("total_jobs") or 0),
                "total_clusters": int(row.get("total_clusters") or 0),
                "total_routes": int(row.get("total_routes") or 0),
                "completed_routes": completed_routes,
                "in_progress_routes": in_progress_routes,
                "pending_execution_routes": pending_routes,
                "started_at": row.get("started_at") or row.get("created_at"),
                "finished_at": row.get("finished_at"),
                "updated_at": row.get("finished_at") or row.get("started_at") or row.get("created_at"),
            }
        )

    run_map = {row["id"]: row for row in run_rows}
    execution_history = []
    for row in route_rows:
        run = run_map.get(row.get("optimization_run_id"), {})
        cluster = cluster_map.get(row.get("cluster_id"), {})
        vehicle = vehicle_map.get(row.get("vehicle_id"), {})
        driver = driver_map.get(row.get("driver_id"), {})
        execution = route_execution_map.get(row["id"], {})
        stop_summary = route_stop_summary.get(row["id"], {"total": 0, "completed": 0})

        execution_history.append(
            {
                "route_id": row["id"],
                "route_code": optimization_service._display_code(row.get("route_code")),
                "run_code": run.get("run_code"),
                "service_date": str(run.get("service_date") or "-"),
                "cluster_code": optimization_service._display_code(cluster.get("cluster_code")) if cluster else "-",
                "area_label": cluster.get("area_label") or "-",
                "vehicle_code": vehicle.get("vehicle_code") or "-",
                "driver_code": driver.get("driver_code") or "-",
                "driver_name": driver.get("full_name") or "-",
                "route_status": row.get("route_status") or "optimized",
                "execution_status": execution.get("execution_status") or row.get("route_status") or "optimized",
                "total_distance_km": float(row.get("total_distance_km") or 0),
                "estimated_duration_min": int(row.get("estimated_duration_min") or 0),
                "estimated_fuel_l": float(row.get("estimated_fuel_l") or 0),
                "completed_stops": stop_summary["completed"],
                "total_stops": stop_summary["total"],
                "started_at": execution.get("started_at") or row.get("confirmed_at"),
                "finished_at": execution.get("finished_at"),
                "updated_at": execution.get("updated_at") or row.get("updated_at"),
            }
        )

    return {
        "selected_service_date": service_date,
        "available_service_dates": available_service_dates,
        "summary": {
            "total_runs": len(run_history),
            "successful_runs": sum(1 for row in run_history if row["run_status"] == "success"),
            "clustered_runs": sum(1 for row in run_history if row["run_status"] == "clustered"),
            "executed_routes": len(execution_history),
            "completed_routes": sum(1 for row in execution_history if row["route_status"] == "completed"),
        },
        "run_history": run_history,
        "execution_history": execution_history,
    }

from __future__ import annotations

import math
import time
from datetime import datetime, timezone

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin
from app.services.optimization.constants import IN_FILTER_CHUNK_SIZE, PAGE_SIZE
from app.services.optimization.state import _OPTIMIZATION_STATUS, _RUNS


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _is_transient_supabase_error(exc: Exception) -> bool:
    message = str(exc).lower()
    transient_markers = (
        "server disconnected",
        "remoteprotocolerror",
        "readtimeout",
        "connecterror",
        "connection reset",
        "temporarily unavailable",
        "connection aborted",
        "timed out",
        "timeout",
    )
    return any(marker in message for marker in transient_markers)


def _execute_with_retry(operation, attempts: int = 3, base_delay_seconds: float = 0.35):
    last_error = None

    for attempt in range(attempts):
        try:
            return operation()
        except Exception as exc:  # pragma: no cover - runtime retry protection
            last_error = exc
            if attempt >= attempts - 1 or not _is_transient_supabase_error(exc):
                raise
            time.sleep(base_delay_seconds * (attempt + 1))

    raise last_error


def _fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)
        if order_by:
            query = query.order(order_by)

        response = _execute_with_retry(query.execute)
        batch = response.data or []
        rows.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    return rows


def _fetch_rows_by_ids_in_chunks(table_name: str, select_query: str, column_name: str, ids: list[str | int]):
    if not ids:
        return []

    rows = []
    for start in range(0, len(ids), IN_FILTER_CHUNK_SIZE):
        chunk = ids[start : start + IN_FILTER_CHUNK_SIZE]
        response = _execute_with_retry(
            lambda chunk=chunk: (
                supabase_admin.table(table_name)
                .select(select_query)
                .in_(column_name, chunk)
                .execute()
            )
        )
        rows.extend(response.data or [])

    return rows


def _insert_rows_in_chunks(table_name: str, rows: list[dict], chunk_size: int = IN_FILTER_CHUNK_SIZE):
    if not rows:
        return []

    inserted = []
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        response = _execute_with_retry(lambda chunk=chunk: supabase_admin.table(table_name).insert(chunk).execute())
        inserted.extend(response.data or [])
    return inserted


def _update_rows_in_chunks(table_name: str, ids: list[str], payload: dict, id_column: str = "id", chunk_size: int = IN_FILTER_CHUNK_SIZE):
    if not ids:
        return

    for start in range(0, len(ids), chunk_size):
        chunk = ids[start : start + chunk_size]
        _execute_with_retry(
            lambda chunk=chunk: (
                supabase_admin.table(table_name)
                .update(payload)
                .in_(id_column, chunk)
                .execute()
            )
        )


def _insert_audit_log(optimization_run_id: str, event_type: str, message: str, payload_json: dict | None = None):
    _execute_with_retry(
        lambda: supabase_admin.table("optimization_audit_logs").insert(
            {
                "optimization_run_id": optimization_run_id,
                "event_type": event_type,
                "message": message,
                "payload_json": payload_json,
            }
        ).execute()
    )


def _display_code(code: str | None) -> str:
    if not code:
        return "-"
    return code.split("::", 1)[-1]


def _safe_float(value, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _safe_int(value, default: int = 0) -> int:
    try:
        if value is None:
            return default
        return int(value)
    except (TypeError, ValueError):
        return default


def _is_valid_coordinate(latitude: float, longitude: float) -> bool:
    return -90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0 and not (
        abs(latitude) < 1e-9 and abs(longitude) < 1e-9
    )


def _haversine_distance_km(latitude_a: float, longitude_a: float, latitude_b: float, longitude_b: float) -> float:
    earth_radius_km = 6371.0
    lat1 = math.radians(latitude_a)
    lon1 = math.radians(longitude_a)
    lat2 = math.radians(latitude_b)
    lon2 = math.radians(longitude_b)

    delta_lat = lat2 - lat1
    delta_lon = lon2 - lon1

    haversine = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(delta_lon / 2) ** 2
    )
    arc = 2 * math.atan2(math.sqrt(haversine), math.sqrt(1 - haversine))
    return earth_radius_km * arc


def _average_coordinate(items: list[dict]) -> tuple[float, float]:
    coordinates = [(item["latitude"], item["longitude"]) for item in items if item.get("has_coordinates")]
    if not coordinates:
        return 0.0, 0.0

    latitude = sum(point[0] for point in coordinates) / len(coordinates)
    longitude = sum(point[1] for point in coordinates) / len(coordinates)
    return latitude, longitude


def _medoid_coordinate(items: list[dict]) -> tuple[float, float]:
    """Return a real pickup coordinate nearest to the arithmetic centroid.

    K-Means still needs the arithmetic centroid internally.  The medoid is for
    presentation/persistence so a coastal cluster marker cannot be drawn in
    the sea or at another location where no pickup exists.
    """
    coordinate_items = [item for item in items if item.get("has_coordinates")]
    if not coordinate_items:
        return 0.0, 0.0

    centroid_latitude, centroid_longitude = _average_coordinate(coordinate_items)
    medoid = min(
        coordinate_items,
        key=lambda item: (
            _haversine_distance_km(
                item["latitude"],
                item["longitude"],
                centroid_latitude,
                centroid_longitude,
            ),
            item.get("job_code") or "",
        ),
    )
    return medoid["latitude"], medoid["longitude"]


def _dominant_area_label(jobs: list[dict]) -> str:
    if not jobs:
        return "Unassigned Area"

    counts = {}
    for job in jobs:
        label = job.get("service_area") or "Unassigned Area"
        counts[label] = counts.get(label, 0) + 1

    return sorted(counts.items(), key=lambda item: (-item[1], item[0]))[0][0]


def _calculate_total_bag_count(jobs: list[dict]) -> int:
    return sum(_safe_int(job.get("estimated_bag_count"), 0) for job in jobs)


def _vehicle_capacity(vehicle: dict) -> int:
    return max(_safe_int(vehicle.get("capacity_bag"), 0), 1)


def _cluster_capacity_usage(jobs: list[dict], vehicle: dict) -> float:
    total_bag_count = _calculate_total_bag_count(jobs)
    capacity = _vehicle_capacity(vehicle)
    return round((total_bag_count / capacity) * 100, 1) if capacity else 0.0


def _capacity_overload(jobs: list[dict], vehicle: dict) -> int:
    return max(_calculate_total_bag_count(jobs) - _vehicle_capacity(vehicle), 0)


def _cluster_radius_km(jobs: list[dict]) -> float:
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]
    if not coordinate_jobs:
        return 0.0

    centroid_latitude, centroid_longitude = _average_coordinate(coordinate_jobs)
    distances = [
        _haversine_distance_km(job["latitude"], job["longitude"], centroid_latitude, centroid_longitude)
        for job in coordinate_jobs
    ]
    return round(sum(distances) / len(distances), 2) if distances else 0.0


def _cluster_max_distance_km(jobs: list[dict]) -> float:
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]
    if not coordinate_jobs:
        return 0.0

    centroid_latitude, centroid_longitude = _average_coordinate(coordinate_jobs)
    return max(
        _haversine_distance_km(job["latitude"], job["longitude"], centroid_latitude, centroid_longitude)
        for job in coordinate_jobs
    )


def _first_raw_value(raw_payload: dict | None, *keys: str):
    payload = raw_payload if isinstance(raw_payload, dict) else {}
    for key in keys:
        value = str(payload.get(key) or "").strip()
        if value:
            return value
    return None


def _fetch_customer_details_by_node_ids(node_ids: list[str]):
    if not node_ids:
        return {}

    applications = _fetch_rows_by_ids_in_chunks(
        "service_applications",
        "id,pickup_node_id,customer_name,business_name,phone,submitted_at",
        "pickup_node_id",
        node_ids,
    )
    metadata_rows = _fetch_rows_by_ids_in_chunks(
        "pickup_node_metadata",
        "pickup_node_id,raw_master_payload_json",
        "pickup_node_id",
        node_ids,
    )

    details = {}
    for metadata in metadata_rows:
        raw = metadata.get("raw_master_payload_json")
        details[metadata.get("pickup_node_id")] = {
            "customer_name": _first_raw_value(raw, "customer_name", "Nama", "nama", "name", "Name"),
            "customer_phone": _first_raw_value(
                raw,
                "phone",
                "Phone",
                "phone_number",
                "whatsapp",
                "WhatsApp",
                "No HP",
                "No. HP",
                "Nomor HP",
            ),
        }

    # Customer-portal registrations are authoritative when a node is linked to
    # both imported metadata and a service application.
    applications.sort(key=lambda row: str(row.get("submitted_at") or ""))
    for application in applications:
        details[application.get("pickup_node_id")] = {
            "customer_name": application.get("business_name") or application.get("customer_name"),
            "customer_phone": application.get("phone"),
        }

    return details


def _fetch_enriched_jobs_by_ids(job_ids: list[str]):
    jobs = _fetch_rows_by_ids_in_chunks(
        "pickup_jobs",
        "id,job_code,pickup_node_id,service_date,optimization_status,estimated_bag_count,priority,notes",
        "id",
        job_ids,
    )
    if not jobs:
        return {}

    node_ids = list({job["pickup_node_id"] for job in jobs if job.get("pickup_node_id")})
    nodes = _fetch_rows_by_ids_in_chunks(
        "pickup_nodes",
        "id,node_code,node_name,address,service_area,latitude,longitude,house_number,customer_phone,address_note,waste_placement_instruction,pickup_point_photo_url",
        "id",
        node_ids,
    )
    node_map = {node["id"]: node for node in nodes}
    customer_map = _fetch_customer_details_by_node_ids(node_ids)

    enriched = {}
    for job in jobs:
        node = node_map.get(job.get("pickup_node_id"), {})
        customer = customer_map.get(job.get("pickup_node_id"), {})
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))
        enriched[job["id"]] = {
            **job,
            "node_code": node.get("node_code", "-"),
            "node_name": customer.get("customer_name") or node.get("node_name", "-"),
            "customer_name": customer.get("customer_name") or node.get("node_name", "-"),
            "location": node.get("address", "-"),
            "service_area": node.get("service_area") or "Unassigned Area",
            "latitude": latitude,
            "longitude": longitude,
            "house_number": node.get("house_number"),
            "customer_phone": customer.get("customer_phone") or node.get("customer_phone"),
            "address_note": node.get("address_note"),
            "waste_placement_instruction": node.get("waste_placement_instruction"),
            "pickup_point_photo_url": node.get("pickup_point_photo_url"),
            "has_coordinates": _is_valid_coordinate(latitude, longitude),
        }

    return enriched


def _fetch_jobs_for_run(service_date: str, job_codes: list[str]):
    jobs = []
    start = 0

    while True:
        jobs_query = (
            supabase_admin.table("pickup_jobs")
            .select("*")
            .eq("service_date", service_date)
            .eq("optimization_status", "waiting")
            .range(start, start + PAGE_SIZE - 1)
        )

        batch = jobs_query.execute().data or []
        jobs.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    if job_codes:
        selected_codes = set(job_codes)
        jobs = [job for job in jobs if job.get("job_code") in selected_codes]

    jobs = [job for job in jobs if not job.get("locked_by_run_id")]

    if job_codes:
        available_codes = {job.get("job_code") for job in jobs}
        unavailable_codes = sorted(selected_codes - available_codes)
        if unavailable_codes:
            raise HTTPException(
                status_code=400,
                detail={
                    "message": "Some selected pickup jobs are not waiting, unlocked, or scheduled for the requested service date.",
                    "unavailable_job_codes": unavailable_codes,
                },
            )

    if not jobs:
        raise HTTPException(
            status_code=400,
            detail="No waiting, unlocked pickup jobs are available for this optimization run and service date.",
        )

    node_ids = list({job["pickup_node_id"] for job in jobs})
    nodes = _fetch_rows_by_ids_in_chunks(
        "pickup_nodes",
        "id,node_code,node_name,address,service_area,latitude,longitude,house_number,customer_phone,address_note,waste_placement_instruction,pickup_point_photo_url",
        "id",
        node_ids,
    )
    node_map = {node["id"]: node for node in nodes}
    customer_map = _fetch_customer_details_by_node_ids(node_ids)

    enriched = []
    for job in jobs:
        node = node_map.get(job["pickup_node_id"], {})
        customer = customer_map.get(job["pickup_node_id"], {})
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))
        has_coordinates = _is_valid_coordinate(latitude, longitude)

        enriched.append(
            {
                **job,
                "node_code": node.get("node_code", "-"),
                "node_name": customer.get("customer_name") or node.get("node_name", "-"),
                "customer_name": customer.get("customer_name") or node.get("node_name", "-"),
                "location": node.get("address", "-"),
                "service_area": node.get("service_area") or "Unassigned Area",
                "latitude": latitude,
                "longitude": longitude,
                "house_number": node.get("house_number"),
                "customer_phone": customer.get("customer_phone") or node.get("customer_phone"),
                "address_note": node.get("address_note"),
                "waste_placement_instruction": node.get("waste_placement_instruction"),
                "pickup_point_photo_url": node.get("pickup_point_photo_url"),
                "has_coordinates": has_coordinates,
            }
        )

    return enriched


def _fetch_active_vehicles():
    vehicles = (
        supabase_admin.table("vehicles")
        .select("id,vehicle_code,capacity_bag,status,active")
        .eq("active", True)
        .execute()
        .data
        or []
    )

    available = [vehicle for vehicle in vehicles if vehicle.get("status") in {"available", "in_use", "maintenance", "inactive"}]
    if not available:
        raise HTTPException(status_code=400, detail="No active vehicles available for route optimization")

    return sorted(available, key=lambda item: item.get("vehicle_code") or "")


def _fetch_primary_depot():
    depots = _fetch_all_rows("depots", "id,depot_code,name,latitude,longitude", order_by="depot_code")
    if not depots:
        return {"id": None, "depot_code": "DPT-01", "latitude": 0.0, "longitude": 0.0}

    depot = depots[0]
    return {
        "id": depot.get("id"),
        "depot_code": depot.get("depot_code") or "DPT-01",
        "latitude": _safe_float(depot.get("latitude")),
        "longitude": _safe_float(depot.get("longitude")),
    }


def _calculate_pending_jobs():
    response = _execute_with_retry(
        lambda: (
            supabase_admin.table("pickup_jobs")
            .select("id", count="exact")
            .eq("optimization_status", "waiting")
            .execute()
        )
    )
    return response.count or 0


def _set_global_run_flags(run_status: str):
    _OPTIMIZATION_STATUS["run_status"] = run_status
    _OPTIMIZATION_STATUS["optimization_running"] = run_status in {"queued", "clustering", "optimizing", "running"}
    _OPTIMIZATION_STATUS["pending_jobs"] = _calculate_pending_jobs()


def _update_run_status(
    db_run_id: str,
    run_code: str,
    status: str,
    *,
    total_clusters: int | None = None,
    total_routes: int | None = None,
    finished: bool = False,
    extra_updates: dict | None = None,
):
    payload = {"run_status": status}
    if total_clusters is not None:
        payload["total_clusters"] = total_clusters
    if total_routes is not None:
        payload["total_routes"] = total_routes
    if finished:
        payload["finished_at"] = _now().isoformat()
    if extra_updates:
        payload.update(extra_updates)

    (
        supabase_admin.table("optimization_runs")
        .update(payload)
        .eq("id", db_run_id)
        .execute()
    )

    if run_code in _RUNS:
        _RUNS[run_code]["status"] = status
        if total_clusters is not None:
            _RUNS[run_code]["total_clusters"] = total_clusters
        if total_routes is not None:
            _RUNS[run_code]["total_routes"] = total_routes
        if finished:
            _RUNS[run_code]["finished_at"] = payload["finished_at"]
        if extra_updates:
            _RUNS[run_code].update(extra_updates)

    _set_global_run_flags(status if status in {"queued", "clustering", "optimizing", "running"} else "idle")


def _set_run_failed(run: dict, detail: str):
    db_run_id = run["db_run_id"]
    run_code = run["run_id"]
    job_ids = [job["id"] for job in run.get("jobs", []) if job.get("id")]

    if job_ids:
        _update_rows_in_chunks(
            "pickup_jobs",
            job_ids,
            {
                "optimization_status": "waiting",
                "locked_by_run_id": None,
                "updated_at": _now().isoformat(),
            },
        )

    _update_run_status(
        db_run_id,
        run_code,
        "failed",
        finished=True,
        extra_updates={"queued_task": None, "worker_started_at": None, "worker_heartbeat_at": None},
    )
    _insert_audit_log(
        db_run_id,
        "optimization_failed",
        f"Run {run['run_code']} failed",
        {"detail": detail},
    )
    if run_code in _RUNS:
        _RUNS[run_code]["error"] = detail

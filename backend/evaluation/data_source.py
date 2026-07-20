"""Read-only data access for the route optimization evaluation harness.

Unlike the production path, jobs are fetched regardless of optimization_status
so that a service date can be evaluated repeatedly without being consumed.
Nothing in this module writes to the database.
"""

from app.core.supabase_client import supabase_admin
from app.services.optimization.constants import PAGE_SIZE
from app.services.optimization.common import (
    _fetch_active_vehicles,
    _fetch_primary_depot,
    _fetch_rows_by_ids_in_chunks,
    _is_valid_coordinate,
    _safe_float,
)


def fetch_jobs_for_date(service_date: str) -> list[dict]:
    jobs = []
    start = 0

    while True:
        batch = (
            supabase_admin.table("pickup_jobs")
            .select("id,job_code,pickup_node_id,service_date,optimization_status,estimated_bag_count,priority,notes")
            .eq("service_date", service_date)
            .range(start, start + PAGE_SIZE - 1)
            .execute()
            .data
            or []
        )
        jobs.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    if not jobs:
        return []

    node_ids = list({job["pickup_node_id"] for job in jobs if job.get("pickup_node_id")})
    nodes = _fetch_rows_by_ids_in_chunks(
        "pickup_nodes",
        "id,node_code,node_name,address,service_area,latitude,longitude",
        "id",
        node_ids,
    )
    node_map = {node["id"]: node for node in nodes}

    enriched = []
    for job in jobs:
        node = node_map.get(job.get("pickup_node_id"), {})
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))

        enriched.append(
            {
                **job,
                "node_code": node.get("node_code", "-"),
                "node_name": node.get("node_name", "-"),
                "location": node.get("address", "-"),
                "service_area": node.get("service_area") or "Unassigned Area",
                "latitude": latitude,
                "longitude": longitude,
                "has_coordinates": _is_valid_coordinate(latitude, longitude),
            }
        )

    return sorted(enriched, key=lambda item: item["job_code"])


def fetch_service_dates() -> list[dict]:
    rows = []
    start = 0

    while True:
        batch = (
            supabase_admin.table("pickup_jobs")
            .select("service_date,estimated_bag_count")
            .range(start, start + PAGE_SIZE - 1)
            .execute()
            .data
            or []
        )
        rows.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    summary = {}
    for row in rows:
        service_date = row.get("service_date")
        if not service_date:
            continue

        entry = summary.setdefault(str(service_date), {"service_date": str(service_date), "total_jobs": 0, "total_bags": 0})
        entry["total_jobs"] += 1
        entry["total_bags"] += row.get("estimated_bag_count") or 0

    return sorted(summary.values(), key=lambda item: item["service_date"])


def fetch_pickup_nodes() -> list[dict]:
    """All pickup nodes with valid coordinates, deduplicated by coordinate.

    Used by the scalability experiment as a pool of real customer locations to
    sample synthetic instances from, so that generated instances follow the
    real spatial distribution and stay inside the OSRM road network extract.
    """
    nodes = []
    start = 0

    while True:
        batch = (
            supabase_admin.table("pickup_nodes")
            .select("id,node_code,latitude,longitude")
            .range(start, start + PAGE_SIZE - 1)
            .execute()
            .data
            or []
        )
        nodes.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    unique_by_coordinate = {}
    for node in nodes:
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))
        if not _is_valid_coordinate(latitude, longitude):
            continue
        unique_by_coordinate.setdefault(
            (latitude, longitude),
            {**node, "latitude": latitude, "longitude": longitude},
        )

    return sorted(unique_by_coordinate.values(), key=lambda item: item["node_code"])


def fetch_vehicles() -> list[dict]:
    return _fetch_active_vehicles()


def fetch_depot() -> dict:
    return _fetch_primary_depot()

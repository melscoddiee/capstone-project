from __future__ import annotations

import math
import random
import threading
import traceback
from copy import deepcopy
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin


PAGE_SIZE = 1000
IN_FILTER_CHUNK_SIZE = 200
AVERAGE_SPEED_KMPH = 28.0
FUEL_EFFICIENCY_KMPL = 8.0
STOP_SERVICE_MINUTES = 6
KMEANS_MAX_ITERATIONS = 25
KMEANS_RANDOM_SEED = 42
GA_POPULATION_SIZE = 42
GA_GENERATIONS = 90
GA_MUTATION_RATE = 0.18
GA_ELITISM_COUNT = 4
GA_TOURNAMENT_SIZE = 4
GA_EARLY_STOPPING_PATIENCE = 20
MIN_CLUSTER_JOBS = 4
OVERSIZED_CLUSTER_FACTOR = 1.15
UNDERSIZED_CLUSTER_FACTOR = 0.6

_OPTIMIZATION_STATUS = {
    "batch_window_minutes": 30,
    "next_run_at": "2026-04-15T10:30:00Z",
    "run_status": "idle",
    "pending_jobs": 0,
    "optimization_running": False,
}

_RUNS = {}
_ROUTES = {}
_RUN_TASKS = {}
ACTIVE_RUN_STATUSES = {"queued", "clustering", "clustered", "optimizing", "running", "partial_success"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)
        if order_by:
            query = query.order(order_by)

        response = query.execute()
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
        response = (
            supabase_admin.table(table_name)
            .select(select_query)
            .in_(column_name, chunk)
            .execute()
        )
        rows.extend(response.data or [])

    return rows


def _insert_rows_in_chunks(table_name: str, rows: list[dict], chunk_size: int = IN_FILTER_CHUNK_SIZE):
    if not rows:
        return []

    inserted = []
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        response = supabase_admin.table(table_name).insert(chunk).execute()
        inserted.extend(response.data or [])
    return inserted


def _update_rows_in_chunks(table_name: str, ids: list[str], payload: dict, id_column: str = "id", chunk_size: int = IN_FILTER_CHUNK_SIZE):
    if not ids:
        return

    for start in range(0, len(ids), chunk_size):
        chunk = ids[start : start + chunk_size]
        (
            supabase_admin.table(table_name)
            .update(payload)
            .in_(id_column, chunk)
            .execute()
        )


def _insert_audit_log(optimization_run_id: str, event_type: str, message: str, payload_json: dict | None = None):
    supabase_admin.table("optimization_audit_logs").insert(
        {
            "optimization_run_id": optimization_run_id,
            "event_type": event_type,
            "message": message,
            "payload_json": payload_json,
        }
    ).execute()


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

    _update_run_status(db_run_id, run_code, "failed", finished=True)
    _insert_audit_log(
        db_run_id,
        "optimization_failed",
        f"Run {run['run_code']} failed",
        {"detail": detail},
    )
    if run_code in _RUNS:
        _RUNS[run_code]["error"] = detail


def _start_background_task(run_id: str, task_name: str, target):
    task_key = (run_id, task_name)
    existing = _RUN_TASKS.get(task_key)
    if existing and existing.is_alive():
        return False

    def runner():
        try:
            target()
        except Exception as exc:  # pragma: no cover - defensive runtime protection
            run = _RUNS.get(run_id)
            if not run:
                try:
                    run = _load_optimization_run_from_db(run_id)
                except Exception:
                    run = None
            detail = str(exc) or exc.__class__.__name__
            if run:
                _set_run_failed(run, detail)
            print(f"[optimization:{task_name}] background task failed for {run_id}: {detail}")
            traceback.print_exc()
        finally:
            _RUN_TASKS.pop(task_key, None)

    thread = threading.Thread(target=runner, daemon=True, name=f"optimization-{task_name}-{run_id}")
    _RUN_TASKS[task_key] = thread
    thread.start()
    return True


def _is_task_active(run_id: str, task_name: str) -> bool:
    task = _RUN_TASKS.get((run_id, task_name))
    return bool(task and task.is_alive())


def _display_code(code: str | None) -> str:
    if not code:
        return "-"
    return code.split("::", 1)[-1]


def _get_run(run_id: str):
    run = _RUNS.get(run_id)
    if not run:
        run = _load_optimization_run_from_db(run_id)
        _RUNS[run["run_id"]] = deepcopy(run)
    return run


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
        "id,node_code,node_name,address,service_area,latitude,longitude",
        "id",
        node_ids,
    )
    node_map = {node["id"]: node for node in nodes}

    enriched = {}
    for job in jobs:
        node = node_map.get(job.get("pickup_node_id"), {})
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))
        enriched[job["id"]] = {
            **job,
            "node_code": node.get("node_code", "-"),
            "node_name": node.get("node_name", "-"),
            "location": node.get("address", "-"),
            "service_area": node.get("service_area") or "Unassigned Area",
            "latitude": latitude,
            "longitude": longitude,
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
            .range(start, start + PAGE_SIZE - 1)
        )

        if not job_codes:
            jobs_query = jobs_query.eq("optimization_status", "waiting")

        batch = jobs_query.execute().data or []
        jobs.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    if job_codes:
        selected_codes = set(job_codes)
        jobs = [job for job in jobs if job.get("job_code") in selected_codes]

    if not jobs:
        raise HTTPException(status_code=400, detail="No pickup jobs available for this optimization run")

    node_ids = list({job["pickup_node_id"] for job in jobs})
    nodes = _fetch_rows_by_ids_in_chunks(
        "pickup_nodes",
        "id,node_code,node_name,address,service_area,latitude,longitude",
        "id",
        node_ids,
    )
    node_map = {node["id"]: node for node in nodes}

    enriched = []
    for job in jobs:
        node = node_map.get(job["pickup_node_id"], {})
        latitude = _safe_float(node.get("latitude"))
        longitude = _safe_float(node.get("longitude"))
        has_coordinates = _is_valid_coordinate(latitude, longitude)

        enriched.append(
            {
                **job,
                "node_code": node.get("node_code", "-"),
                "node_name": node.get("node_name", "-"),
                "location": node.get("address", "-"),
                "service_area": node.get("service_area") or "Unassigned Area",
                "latitude": latitude,
                "longitude": longitude,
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
    response = (
        supabase_admin.table("pickup_jobs")
        .select("id", count="exact")
        .eq("optimization_status", "waiting")
        .execute()
    )
    return response.count or 0


def get_optimization_status():
    status = deepcopy(_OPTIMIZATION_STATUS)
    status["pending_jobs"] = _calculate_pending_jobs()
    latest_run_response = (
        supabase_admin.table("optimization_runs")
        .select("id,run_code,service_date,run_status,total_jobs,total_clusters,total_routes,started_at,finished_at")
        .order("started_at", desc=True)
        .limit(1)
        .execute()
    )
    latest_run_record = (latest_run_response.data or [None])[0]

    if latest_run_record:
        latest_run = {
            "run_id": latest_run_record["run_code"],
            "db_run_id": latest_run_record["id"],
            "run_code": latest_run_record["run_code"],
            "service_date": str(latest_run_record["service_date"]),
            "status": latest_run_record.get("run_status") or "queued",
            "total_jobs": latest_run_record.get("total_jobs") or 0,
            "total_clusters": latest_run_record.get("total_clusters") or 0,
            "total_routes": latest_run_record.get("total_routes") or 0,
            "started_at": latest_run_record.get("started_at"),
            "finished_at": latest_run_record.get("finished_at"),
        }
        status["latest_run"] = latest_run

        if latest_run["status"] in {"queued", "running", "partial_success"}:
            status["run_status"] = latest_run["status"]
            status["optimization_running"] = latest_run["status"] in {"queued", "running"}

    return status


def create_optimization_run(service_date: str, trigger_type: str, job_codes: list[str], force_run: bool):
    started_at = _now()
    unique_suffix = started_at.strftime("%H%M%S")
    run_code = f"RUN-{service_date}-{trigger_type.upper()}-{unique_suffix}"
    jobs = _fetch_jobs_for_run(service_date, job_codes)
    vehicles = _fetch_active_vehicles()

    total_job_bags = _calculate_total_bag_count(jobs)
    total_vehicle_capacity = sum(_vehicle_capacity(vehicle) for vehicle in vehicles)

    _set_global_run_flags("queued")

    run_record = (
        supabase_admin.table("optimization_runs")
        .insert(
            {
                "run_code": run_code,
                "trigger_type": trigger_type,
                "run_status": "queued",
                "service_date": service_date,
                "total_jobs": len(jobs),
                "total_clusters": 0,
                "total_routes": 0,
                "started_at": started_at.isoformat(),
                "config_snapshot_json": {
                    "clustering_method": "custom_kmeans_with_capacity_rebalance",
                    "routing_method": "genetic_algorithm_tsp",
                    "ga_population_size": GA_POPULATION_SIZE,
                    "ga_generations": GA_GENERATIONS,
                    "ga_mutation_rate": GA_MUTATION_RATE,
                    "average_speed_kmph": AVERAGE_SPEED_KMPH,
                },
            }
        )
        .execute()
        .data[0]
    )

    _insert_rows_in_chunks(
        "optimization_run_jobs",
        [
            {
                "optimization_run_id": run_record["id"],
                "pickup_job_id": job["id"],
            }
            for job in jobs
        ],
    )
    _update_rows_in_chunks(
        "pickup_jobs",
        [job["id"] for job in jobs],
        {
            "locked_by_run_id": run_record["id"],
            "optimization_status": "processing",
            "updated_at": started_at.isoformat(),
        },
    )
    _insert_audit_log(
        run_record["id"],
        "run_created",
        f"Optimization run {run_code} created",
        {
            "service_date": service_date,
            "trigger_type": trigger_type,
            "total_jobs": len(jobs),
        },
    )

    payload = {
        "run_id": run_code,
        "db_run_id": run_record["id"],
        "run_code": run_code,
        "status": "queued",
        "trigger_type": trigger_type,
        "service_date": service_date,
        "total_jobs": len(jobs),
        "total_clusters": 0,
        "total_routes": 0,
        "clusters": [],
        "routes": [],
        "job_codes": [job["job_code"] for job in jobs],
        "jobs": jobs,
        "force_run": force_run,
        "started_at": started_at.isoformat(),
        "next_expected_update_at": (started_at + timedelta(minutes=2)).isoformat(),
        "config_snapshot": {
            "clustering_method": "custom_kmeans_with_capacity_rebalance",
            "routing_method": "genetic_algorithm_tsp",
            "ga_population_size": GA_POPULATION_SIZE,
            "ga_generations": GA_GENERATIONS,
            "ga_mutation_rate": GA_MUTATION_RATE,
            "average_speed_kmph": AVERAGE_SPEED_KMPH,
        },
        "input_summary": {
            "vehicle_count": len(vehicles),
            "total_vehicle_capacity": total_vehicle_capacity,
            "total_job_bag_count": total_job_bags,
            "jobs_with_coordinates": sum(1 for job in jobs if job.get("has_coordinates")),
            "jobs_missing_coordinates": sum(1 for job in jobs if not job.get("has_coordinates")),
        },
    }
    _RUNS[run_code] = payload
    return deepcopy(payload)


def _select_initial_centroids(jobs: list[dict], cluster_count: int) -> list[tuple[float, float]]:
    if not jobs:
        return [(0.0, 0.0)] * cluster_count

    first_job = min(jobs, key=lambda item: item["job_code"])
    centroids = [(first_job["latitude"], first_job["longitude"])]

    while len(centroids) < cluster_count:
        next_job = max(
            jobs,
            key=lambda item: min(
                _haversine_distance_km(item["latitude"], item["longitude"], centroid[0], centroid[1])
                for centroid in centroids
            ),
        )
        candidate = (next_job["latitude"], next_job["longitude"])
        if candidate not in centroids:
            centroids.append(candidate)
        else:
            break

    while len(centroids) < cluster_count:
        centroids.append(centroids[-1])

    return centroids


def _assign_jobs_to_nearest_centroid(jobs: list[dict], centroids: list[tuple[float, float]]):
    grouped = [[] for _ in centroids]

    for job in jobs:
        nearest_index = min(
            range(len(centroids)),
            key=lambda idx: _haversine_distance_km(
                job["latitude"],
                job["longitude"],
                centroids[idx][0],
                centroids[idx][1],
            ),
        )
        grouped[nearest_index].append(job)

    return grouped


def _recompute_centroids(groups: list[list[dict]], previous_centroids: list[tuple[float, float]]):
    new_centroids = []
    for index, group in enumerate(groups):
        if not group:
            new_centroids.append(previous_centroids[index])
            continue

        latitude = sum(job["latitude"] for job in group) / len(group)
        longitude = sum(job["longitude"] for job in group) / len(group)
        new_centroids.append((latitude, longitude))

    return new_centroids


def _run_raw_kmeans(coordinate_jobs: list[dict], cluster_count: int):
    if not coordinate_jobs:
        return [[] for _ in range(cluster_count)], [(0.0, 0.0)] * cluster_count

    centroids = _select_initial_centroids(coordinate_jobs, cluster_count)

    for _ in range(KMEANS_MAX_ITERATIONS):
        groups = _assign_jobs_to_nearest_centroid(coordinate_jobs, centroids)
        updated_centroids = _recompute_centroids(groups, centroids)

        if all(
            math.isclose(centroids[idx][0], updated_centroids[idx][0], abs_tol=1e-6)
            and math.isclose(centroids[idx][1], updated_centroids[idx][1], abs_tol=1e-6)
            for idx in range(cluster_count)
        ):
            centroids = updated_centroids
            break

        centroids = updated_centroids

    return _assign_jobs_to_nearest_centroid(coordinate_jobs, centroids), centroids


def _cluster_distance_score(job: dict, cluster: dict) -> float:
    centroid_latitude, centroid_longitude = cluster["centroid"]
    if not job.get("has_coordinates"):
        return 0.0
    return _haversine_distance_km(job["latitude"], job["longitude"], centroid_latitude, centroid_longitude)


def _target_jobs_per_cluster(total_jobs: int, cluster_count: int) -> int:
    if cluster_count <= 0:
        return total_jobs
    return max(1, math.ceil(total_jobs / cluster_count))


def _select_cluster_for_missing_coordinate_job(job: dict, clusters: list[dict]) -> int:
    job_area = job.get("service_area") or "Unassigned Area"

    return min(
        range(len(clusters)),
        key=lambda idx: (
            0 if clusters[idx]["area_label"] == job_area else 1,
            _cluster_capacity_usage(clusters[idx]["jobs"], clusters[idx]["vehicle"]),
            len(clusters[idx]["jobs"]),
        ),
    )


def _rebalance_clusters_for_capacity(clusters: list[dict]):
    target_jobs_per_cluster = _target_jobs_per_cluster(
        sum(len(cluster["jobs"]) for cluster in clusters),
        len(clusters),
    )

    for _ in range(75):
        moved = False

        overloaded_clusters = sorted(
            [cluster for cluster in clusters if _capacity_overload(cluster["jobs"], cluster["vehicle"]) > 0],
            key=lambda item: _capacity_overload(item["jobs"], item["vehicle"]),
            reverse=True,
        )

        if not overloaded_clusters:
            break

        for source_cluster in overloaded_clusters:
            candidate_jobs = sorted(
                source_cluster["jobs"],
                key=lambda job: (
                    _cluster_distance_score(job, source_cluster),
                    _safe_int(job.get("estimated_bag_count"), 0),
                ),
                reverse=True,
            )

            source_overload = _capacity_overload(source_cluster["jobs"], source_cluster["vehicle"])
            if source_overload <= 0:
                continue

            for job in candidate_jobs:
                best_target = None
                best_score = None
                source_bags = _safe_int(job.get("estimated_bag_count"), 0)

                for target_cluster in clusters:
                    if target_cluster["cluster_id"] == source_cluster["cluster_id"]:
                        continue

                    target_cluster_jobs = target_cluster["jobs"] + [job]
                    next_overload = _capacity_overload(target_cluster_jobs, target_cluster["vehicle"])
                    size_penalty = max(len(target_cluster_jobs) - target_jobs_per_cluster, 0)
                    area_penalty = 0 if (target_cluster["area_label"] == (job.get("service_area") or "Unassigned Area")) else 1
                    total_penalty = (
                        next_overload
                        + max(source_overload - source_bags, 0)
                        + size_penalty
                    )
                    distance_score = _cluster_distance_score(job, target_cluster)
                    score = (total_penalty, area_penalty, distance_score, len(target_cluster["jobs"]))

                    if best_score is None or score < best_score:
                        best_score = score
                        best_target = target_cluster

                if not best_target:
                    continue

                source_cluster["jobs"].remove(job)
                best_target["jobs"].append(job)
                source_cluster["centroid"] = _average_coordinate(source_cluster["jobs"])
                best_target["centroid"] = _average_coordinate(best_target["jobs"])
                source_cluster["area_label"] = _dominant_area_label(source_cluster["jobs"])
                best_target["area_label"] = _dominant_area_label(best_target["jobs"])
                moved = True
                break

        if not moved:
            break


def _merge_small_clusters(clusters: list[dict]):
    if len(clusters) <= 1:
        return

    changed = True
    while changed:
        changed = False
        small_clusters = [
            cluster for cluster in clusters
            if 0 < len(cluster["jobs"]) < MIN_CLUSTER_JOBS
        ]

        if not small_clusters:
            break

        for source_cluster in small_clusters:
            candidate_targets = [cluster for cluster in clusters if cluster["cluster_id"] != source_cluster["cluster_id"]]
            if not candidate_targets:
                continue

            best_target = min(
                candidate_targets,
                key=lambda target_cluster: (
                    abs(len(target_cluster["jobs"]) - len(source_cluster["jobs"])),
                    _haversine_distance_km(
                        source_cluster["centroid"][0],
                        source_cluster["centroid"][1],
                        target_cluster["centroid"][0],
                        target_cluster["centroid"][1],
                    ) if source_cluster["centroid"] != (0.0, 0.0) and target_cluster["centroid"] != (0.0, 0.0) else 0.0,
                ),
            )

            best_target["jobs"].extend(source_cluster["jobs"])
            best_target["centroid"] = _average_coordinate(best_target["jobs"])
            best_target["area_label"] = _dominant_area_label(best_target["jobs"])
            source_cluster["jobs"] = []
            source_cluster["centroid"] = (0.0, 0.0)
            changed = True

        clusters[:] = [cluster for cluster in clusters if cluster["jobs"]]


def _rebalance_clusters_for_size_and_capacity(clusters: list[dict]):
    target_jobs_per_cluster = _target_jobs_per_cluster(
        sum(len(cluster["jobs"]) for cluster in clusters),
        len(clusters),
    )
    oversized_threshold = max(target_jobs_per_cluster + 1, math.ceil(target_jobs_per_cluster * OVERSIZED_CLUSTER_FACTOR))
    undersized_threshold = max(1, math.floor(target_jobs_per_cluster * UNDERSIZED_CLUSTER_FACTOR))

    for _ in range(100):
        moved = False

        source_clusters = sorted(
            [
                cluster for cluster in clusters
                if len(cluster["jobs"]) > oversized_threshold or _capacity_overload(cluster["jobs"], cluster["vehicle"]) > 0
            ],
            key=lambda cluster: (
                _capacity_overload(cluster["jobs"], cluster["vehicle"]),
                len(cluster["jobs"]) - target_jobs_per_cluster,
            ),
            reverse=True,
        )

        if not source_clusters:
            break

        target_clusters = [
            cluster for cluster in clusters
            if len(cluster["jobs"]) < target_jobs_per_cluster or _cluster_capacity_usage(cluster["jobs"], cluster["vehicle"]) < 100
        ]
        if not target_clusters:
            break

        for source_cluster in source_clusters:
            source_overload = _capacity_overload(source_cluster["jobs"], source_cluster["vehicle"])
            source_size_gap = len(source_cluster["jobs"]) - target_jobs_per_cluster

            candidate_jobs = sorted(
                source_cluster["jobs"],
                key=lambda job: (
                    _cluster_distance_score(job, source_cluster),
                    _safe_int(job.get("estimated_bag_count"), 0),
                ),
                reverse=True,
            )

            for job in candidate_jobs:
                best_target = None
                best_score = None
                job_bags = _safe_int(job.get("estimated_bag_count"), 0)

                for target_cluster in target_clusters:
                    if target_cluster["cluster_id"] == source_cluster["cluster_id"]:
                        continue

                    projected_target_jobs = target_cluster["jobs"] + [job]
                    target_overload = _capacity_overload(projected_target_jobs, target_cluster["vehicle"])
                    target_size_gap = abs(len(projected_target_jobs) - target_jobs_per_cluster)
                    source_overload_after = max(source_overload - job_bags, 0)
                    source_size_gap_after = abs((len(source_cluster["jobs"]) - 1) - target_jobs_per_cluster)
                    area_penalty = 0 if (target_cluster["area_label"] == (job.get("service_area") or "Unassigned Area")) else 1
                    spatial_penalty = _cluster_distance_score(job, target_cluster)

                    score = (
                        source_overload_after + target_overload,
                        source_size_gap_after + target_size_gap,
                        0 if len(target_cluster["jobs"]) < undersized_threshold else 1,
                        area_penalty,
                        spatial_penalty,
                    )

                    if best_score is None or score < best_score:
                        best_score = score
                        best_target = target_cluster

                if not best_target:
                    continue

                if best_score and best_score[0] > source_overload and best_score[1] >= abs(source_size_gap):
                    continue

                source_cluster["jobs"].remove(job)
                best_target["jobs"].append(job)
                source_cluster["centroid"] = _average_coordinate(source_cluster["jobs"])
                best_target["centroid"] = _average_coordinate(best_target["jobs"])
                source_cluster["area_label"] = _dominant_area_label(source_cluster["jobs"])
                best_target["area_label"] = _dominant_area_label(best_target["jobs"])
                moved = True
                break

            if moved:
                break

        if not moved:
            break


def run_kmeans_clustering(jobs: list[dict], vehicles: list[dict], run_id: str):
    if not jobs:
        return []

    sorted_vehicles = sorted(vehicles, key=lambda item: (_vehicle_capacity(item), item.get("vehicle_code") or ""), reverse=True)
    cluster_count = min(len(sorted_vehicles), len(jobs))
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]
    non_coordinate_jobs = [job for job in jobs if not job.get("has_coordinates")]

    if coordinate_jobs:
        initial_groups, centroids = _run_raw_kmeans(coordinate_jobs, cluster_count)
    else:
        initial_groups = [[] for _ in range(cluster_count)]
        centroids = [(0.0, 0.0)] * cluster_count
        for index, job in enumerate(sorted(jobs, key=lambda item: item["job_code"])):
            initial_groups[index % cluster_count].append(job)

    cluster_shells = []
    for index in range(cluster_count):
        cluster_shells.append(
            {
                "cluster_id": f"{run_id}-CL-{index + 1:03d}",
                "cluster_code": f"CL-{index + 1:03d}",
                "jobs": list(initial_groups[index]) if index < len(initial_groups) else [],
                "centroid": centroids[index] if index < len(centroids) else (0.0, 0.0),
                "vehicle": None,
                "area_label": "Unassigned Area",
            }
        )

    cluster_shells.sort(key=lambda cluster: _calculate_total_bag_count(cluster["jobs"]), reverse=True)

    for index, cluster in enumerate(cluster_shells):
        vehicle = sorted_vehicles[min(index, len(sorted_vehicles) - 1)]
        cluster["vehicle"] = vehicle
        cluster["area_label"] = _dominant_area_label(cluster["jobs"])
        if cluster["centroid"] == (0.0, 0.0):
            cluster["centroid"] = _average_coordinate(cluster["jobs"])

    for job in non_coordinate_jobs:
        target_index = _select_cluster_for_missing_coordinate_job(job, cluster_shells)
        cluster_shells[target_index]["jobs"].append(job)
        cluster_shells[target_index]["area_label"] = _dominant_area_label(cluster_shells[target_index]["jobs"])

    _rebalance_clusters_for_capacity(cluster_shells)
    _rebalance_clusters_for_size_and_capacity(cluster_shells)
    _merge_small_clusters(cluster_shells)

    cluster_shells.sort(key=lambda cluster: _calculate_total_bag_count(cluster["jobs"]), reverse=True)
    for index, cluster in enumerate(cluster_shells):
        cluster["vehicle"] = sorted_vehicles[min(index, len(sorted_vehicles) - 1)]
        cluster["area_label"] = _dominant_area_label(cluster["jobs"])
        cluster["centroid"] = _average_coordinate(cluster["jobs"])

    _rebalance_clusters_for_capacity(cluster_shells)
    _rebalance_clusters_for_size_and_capacity(cluster_shells)

    clusters = []
    for index, cluster in enumerate(cluster_shells, start=1):
        vehicle = cluster["vehicle"]
        total_bag_count = _calculate_total_bag_count(cluster["jobs"])
        estimated_capacity_usage = _cluster_capacity_usage(cluster["jobs"], vehicle)
        cluster_status = "optimized" if estimated_capacity_usage <= 100 else "adjusted"
        centroid_latitude, centroid_longitude = _average_coordinate(cluster["jobs"])

        clusters.append(
            {
                "cluster_id": f"{run_id}-CL-{index:03d}",
                "cluster_code": f"CL-{index:03d}",
                "area_label": cluster["area_label"],
                "vehicle_code": vehicle.get("vehicle_code"),
                "vehicle_capacity_bag": _vehicle_capacity(vehicle),
                "total_jobs": len(cluster["jobs"]),
                "total_bag_count": total_bag_count,
                "estimated_capacity_usage": estimated_capacity_usage,
                "cluster_status": cluster_status,
                "avg_cluster_radius_km": _cluster_radius_km(cluster["jobs"]),
                "centroid_latitude": round(centroid_latitude, 6) if centroid_latitude else 0.0,
                "centroid_longitude": round(centroid_longitude, 6) if centroid_longitude else 0.0,
                "jobs": sorted(cluster["jobs"], key=lambda item: item["job_code"]),
            }
        )

    return clusters


def _build_distance_matrix(depot: dict, jobs: list[dict]):
    locations = [
        {
            "latitude": depot["latitude"],
            "longitude": depot["longitude"],
        },
        *[
            {
                "latitude": job["latitude"],
                "longitude": job["longitude"],
            }
            for job in jobs
        ],
    ]

    matrix = [[0.0 for _ in locations] for _ in locations]
    for row_index in range(len(locations)):
        for column_index in range(row_index + 1, len(locations)):
            distance = _haversine_distance_km(
                locations[row_index]["latitude"],
                locations[row_index]["longitude"],
                locations[column_index]["latitude"],
                locations[column_index]["longitude"],
            )
            matrix[row_index][column_index] = distance
            matrix[column_index][row_index] = distance

    return matrix


def _route_distance_for_sequence(sequence: list[int], distance_matrix: list[list[float]]) -> float:
    if not sequence:
        return 0.0

    total_distance = distance_matrix[0][sequence[0] + 1]
    for index in range(len(sequence) - 1):
        total_distance += distance_matrix[sequence[index] + 1][sequence[index + 1] + 1]
    total_distance += distance_matrix[sequence[-1] + 1][0]
    return total_distance


def _nearest_neighbor_sequence(distance_matrix: list[list[float]], job_count: int) -> list[int]:
    if job_count <= 1:
        return list(range(job_count))

    remaining = set(range(job_count))
    current = 0
    sequence = []

    while remaining:
        next_job = min(remaining, key=lambda item: distance_matrix[current][item + 1])
        sequence.append(next_job)
        remaining.remove(next_job)
        current = next_job + 1

    return sequence


def _ordered_crossover(parent_a: list[int], parent_b: list[int], randomizer: random.Random) -> list[int]:
    if len(parent_a) < 2:
        return parent_a[:]

    start, end = sorted(randomizer.sample(range(len(parent_a)), 2))
    child = [None] * len(parent_a)
    child[start : end + 1] = parent_a[start : end + 1]

    parent_b_cursor = 0
    for index in range(len(child)):
        if child[index] is not None:
            continue
        while parent_b[parent_b_cursor] in child:
            parent_b_cursor += 1
        child[index] = parent_b[parent_b_cursor]

    return child


def _mutate_sequence(sequence: list[int], mutation_rate: float, randomizer: random.Random):
    mutated = sequence[:]
    for index in range(len(mutated)):
        if randomizer.random() < mutation_rate and len(mutated) > 1:
            swap_index = randomizer.randrange(len(mutated))
            mutated[index], mutated[swap_index] = mutated[swap_index], mutated[index]
    return mutated


def _tournament_selection(population: list[list[int]], distance_matrix: list[list[float]], randomizer: random.Random):
    competitors = randomizer.sample(population, min(GA_TOURNAMENT_SIZE, len(population)))
    return min(competitors, key=lambda sequence: _route_distance_for_sequence(sequence, distance_matrix))


def run_ga_routing(cluster_jobs: list[dict], depot: dict, seed_value: str):
    if not cluster_jobs:
        return {
            "ordered_jobs": [],
            "total_distance_km": 0.0,
            "distance_matrix": [[0.0]],
            "job_sequence": [],
        }

    coordinate_jobs = [job for job in cluster_jobs if job.get("has_coordinates")]
    non_coordinate_jobs = [job for job in cluster_jobs if not job.get("has_coordinates")]

    if not coordinate_jobs:
        ordered_jobs = sorted(cluster_jobs, key=lambda item: item["job_code"])
        return {
            "ordered_jobs": ordered_jobs,
            "total_distance_km": float(len(ordered_jobs)),
            "distance_matrix": [[0.0]],
            "job_sequence": list(range(len(ordered_jobs))),
        }

    distance_matrix = _build_distance_matrix(depot, coordinate_jobs)
    job_count = len(coordinate_jobs)

    if job_count == 1:
        ordered_jobs = coordinate_jobs + non_coordinate_jobs
        total_distance = distance_matrix[0][1] * 2
        return {
            "ordered_jobs": ordered_jobs,
            "total_distance_km": total_distance,
            "distance_matrix": distance_matrix,
            "job_sequence": [0],
        }

    randomizer = random.Random(seed_value)
    base_sequence = _nearest_neighbor_sequence(distance_matrix, job_count)
    nn_distance = _route_distance_for_sequence(base_sequence, distance_matrix)
    population = [base_sequence]

    while len(population) < GA_POPULATION_SIZE:
        candidate = base_sequence[:]
        randomizer.shuffle(candidate)
        population.append(candidate)

    best_sequence = min(population, key=lambda sequence: _route_distance_for_sequence(sequence, distance_matrix))
    best_distance = _route_distance_for_sequence(best_sequence, distance_matrix)
    stagnant_generations = 0

    for _ in range(GA_GENERATIONS):
        ranked_population = sorted(population, key=lambda sequence: _route_distance_for_sequence(sequence, distance_matrix))
        next_population = [sequence[:] for sequence in ranked_population[:GA_ELITISM_COUNT]]

        while len(next_population) < GA_POPULATION_SIZE:
            parent_a = _tournament_selection(ranked_population, distance_matrix, randomizer)
            parent_b = _tournament_selection(ranked_population, distance_matrix, randomizer)
            child = _ordered_crossover(parent_a, parent_b, randomizer)
            child = _mutate_sequence(child, GA_MUTATION_RATE, randomizer)
            next_population.append(child)

        population = next_population
        generation_best = min(population, key=lambda sequence: _route_distance_for_sequence(sequence, distance_matrix))
        generation_best_distance = _route_distance_for_sequence(generation_best, distance_matrix)
        if generation_best_distance < best_distance:
            best_sequence = generation_best[:]
            best_distance = generation_best_distance
            stagnant_generations = 0
        else:
            stagnant_generations += 1

        if stagnant_generations >= GA_EARLY_STOPPING_PATIENCE:
            break

    selected_method = "ga"
    if nn_distance < best_distance:
        best_sequence = base_sequence[:]
        best_distance = nn_distance
        selected_method = "nearest_neighbor_fallback"

    ordered_coordinate_jobs = [coordinate_jobs[index] for index in best_sequence]
    ordered_jobs = ordered_coordinate_jobs + sorted(non_coordinate_jobs, key=lambda item: item["job_code"])

    if non_coordinate_jobs:
        # Unknown coordinates cannot participate in the spatial GA, so we append
        # them to the end and apply a small handling penalty instead of inventing
        # fake geometry.
        best_distance += len(non_coordinate_jobs) * 1.5

    return {
        "ordered_jobs": ordered_jobs,
        "total_distance_km": best_distance,
        "distance_matrix": distance_matrix,
        "job_sequence": best_sequence,
        "selected_method": selected_method,
        "nn_distance_km": nn_distance,
    }


def _generate_clusters_for_run_sync(run_id: str):
    run = _get_run(run_id)
    jobs = run.get("jobs") or _fetch_jobs_for_run(run["service_date"], run.get("job_codes", []))
    vehicles = _fetch_active_vehicles()
    db_run_id = run["db_run_id"]
    _update_run_status(db_run_id, run["run_id"], "clustering")

    total_capacity = sum(_vehicle_capacity(vehicle) for vehicle in vehicles)
    total_demand = _calculate_total_bag_count(jobs)
    if total_demand > total_capacity and not run.get("force_run"):
        raise HTTPException(
            status_code=400,
            detail="Total pickup demand exceeds available fleet capacity. Re-run with force_run if manual review is intended.",
        )

    clusters = run_kmeans_clustering(jobs=jobs, vehicles=vehicles, run_id=run_id)

    (
        supabase_admin.table("routes")
        .delete()
        .eq("optimization_run_id", db_run_id)
        .execute()
    )
    (
        supabase_admin.table("clusters")
        .delete()
        .eq("optimization_run_id", db_run_id)
        .execute()
    )

    vehicle_by_code = {vehicle["vehicle_code"]: vehicle for vehicle in vehicles}
    cluster_rows = []
    for index, cluster in enumerate(clusters, start=1):
        persisted_cluster_code = f"{db_run_id}::CL-{index:03d}"
        cluster["persisted_cluster_code"] = persisted_cluster_code
        cluster_rows.append(
            {
                "optimization_run_id": db_run_id,
                "cluster_code": persisted_cluster_code,
                "area_label": cluster["area_label"],
                "vehicle_id": vehicle_by_code.get(cluster["vehicle_code"], {}).get("id"),
                "centroid_lat": cluster.get("centroid_latitude"),
                "centroid_lng": cluster.get("centroid_longitude"),
                "total_jobs": cluster["total_jobs"],
                "total_bag_count": cluster["total_bag_count"],
                "estimated_capacity_usage": cluster["estimated_capacity_usage"],
                "cluster_status": cluster["cluster_status"],
            }
        )

    inserted_clusters = _insert_rows_in_chunks("clusters", cluster_rows)
    inserted_cluster_map = {row["cluster_code"]: row for row in inserted_clusters}

    cluster_job_rows = []
    for cluster in clusters:
        persisted_cluster = inserted_cluster_map[cluster["persisted_cluster_code"]]
        cluster["cluster_id"] = persisted_cluster["id"]

        for stop_index, job in enumerate(cluster["jobs"], start=1):
            cluster_job_rows.append(
                {
                    "cluster_id": persisted_cluster["id"],
                    "pickup_job_id": job["id"],
                    "stop_sequence_before_ga": stop_index,
                }
            )

    _insert_rows_in_chunks("cluster_jobs", cluster_job_rows)
    _update_run_status(
        db_run_id,
        run["run_id"],
        "clustered",
        total_clusters=len(clusters),
        total_routes=0,
        extra_updates={
            "total_jobs": len(jobs),
            "config_snapshot_json": run.get("config_snapshot"),
        },
    )
    _insert_audit_log(
        db_run_id,
        "clusters_generated",
        f"Generated {len(clusters)} clusters for run {run['run_code']}",
        {
            "total_clusters": len(clusters),
            "total_jobs": len(jobs),
        },
    )

    run["jobs"] = jobs
    run["clusters"] = clusters
    run["total_clusters"] = len(clusters)
    run["status"] = "clustered"
    run["clustering_summary"] = {
        "method": "kmeans",
        "cluster_count": len(clusters),
        "total_capacity": total_capacity,
        "total_demand": total_demand,
        "coordinate_coverage_ratio": round(
            (sum(1 for job in jobs if job.get("has_coordinates")) / len(jobs)) if jobs else 0.0,
            3,
        ),
        "average_cluster_radius_km": round(
            (sum(cluster["avg_cluster_radius_km"] for cluster in clusters) / len(clusters)) if clusters else 0.0,
            2,
        ),
        "average_capacity_usage": round(
            (sum(cluster["estimated_capacity_usage"] for cluster in clusters) / len(clusters)) if clusters else 0.0,
            2,
        ),
        "overloaded_clusters": sum(1 for cluster in clusters if cluster["estimated_capacity_usage"] > 100),
    }
    return deepcopy(run)


def generate_clusters_for_run(run_id: str):
    run = _get_run(run_id)

    if run.get("status") in {"clustering", "optimizing"}:
        return deepcopy(run)

    started = _start_background_task(run_id, "clusters", lambda: _generate_clusters_for_run_sync(run_id))
    if started:
        run["status"] = "queued"
        _update_run_status(run["db_run_id"], run["run_id"], "queued")
        _insert_audit_log(
            run["db_run_id"],
            "cluster_generation_queued",
            f"Cluster generation queued for run {run['run_code']}",
            {"run_id": run_id},
        )

    return get_optimization_run(run_id)


def _optimize_run_sync(run_id: str):
    run = _get_run(run_id)

    if not run.get("clusters"):
        raise HTTPException(status_code=400, detail="Generate clusters before running route optimization")

    depot = _fetch_primary_depot()
    db_run_id = run["db_run_id"]
    clusters = run["clusters"]
    _update_run_status(db_run_id, run["run_id"], "optimizing", total_clusters=len(clusters))
    routes = []
    stale_route_ids = [route["route_id"] for route in run.get("routes", []) if route.get("route_id") in _ROUTES]
    for route_id in stale_route_ids:
        _ROUTES.pop(route_id, None)
    (
        supabase_admin.table("routes")
        .delete()
        .eq("optimization_run_id", db_run_id)
        .execute()
    )

    vehicles = {vehicle["vehicle_code"]: vehicle for vehicle in _fetch_active_vehicles()}
    route_rows = []
    route_payloads = []

    for index, cluster in enumerate(clusters, start=1):
        route_code = f"RTE-{index:03d}"
        persisted_route_code = f"{db_run_id}::RTE-{index:03d}"
        seed_value = f"{run_id}:{cluster['cluster_id']}:{cluster['vehicle_code']}"
        routing_result = run_ga_routing(cluster["jobs"], depot, seed_value)
        jobs = routing_result["ordered_jobs"]
        total_jobs = len(jobs)
        drive_distance_km = routing_result["total_distance_km"]
        drive_minutes = (drive_distance_km / AVERAGE_SPEED_KMPH) * 60 if AVERAGE_SPEED_KMPH else 0
        service_minutes = total_jobs * STOP_SERVICE_MINUTES
        estimated_duration_min = int(round(drive_minutes + service_minutes))
        estimated_fuel_l = round(drive_distance_km / FUEL_EFFICIENCY_KMPL, 2) if FUEL_EFFICIENCY_KMPL else 0.0
        route_status = "optimized" if cluster["cluster_status"] != "adjusted" else "pending_driver_confirmation"
        cluster["jobs"] = jobs

        route_rows.append(
            {
                "optimization_run_id": db_run_id,
                "cluster_id": cluster["cluster_id"],
                "route_code": persisted_route_code,
                "depot_id": depot.get("id"),
                "vehicle_id": vehicles.get(cluster["vehicle_code"], {}).get("id"),
                "driver_id": None,
                "route_status": route_status,
                "total_distance_km": round(drive_distance_km, 1),
                "estimated_duration_min": estimated_duration_min,
                "estimated_fuel_l": estimated_fuel_l,
                "optimized_at": _now().isoformat(),
            }
        )
        route_payloads.append(
            {
                "cluster_id": cluster["cluster_id"],
                "cluster_code": cluster["cluster_code"],
                "route_code": route_code,
                "persisted_route_code": persisted_route_code,
                "vehicle_code": cluster["vehicle_code"],
                "route_status": route_status,
                "routing_method": routing_result.get("selected_method", "ga"),
                "jobs": jobs,
                "drive_distance_km": drive_distance_km,
                "estimated_duration_min": estimated_duration_min,
                "estimated_fuel_l": estimated_fuel_l,
            }
        )

    inserted_routes = _insert_rows_in_chunks("routes", route_rows)
    inserted_route_map = {row["route_code"]: row for row in inserted_routes}
    route_stop_rows = []
    cluster_job_updates = []

    for payload in route_payloads:
        persisted_route = inserted_route_map[payload["persisted_route_code"]]
        route_id = persisted_route["id"]
        stops = []
        cumulative_minutes = 0.0
        previous_latitude = depot["latitude"]
        previous_longitude = depot["longitude"]
        route_started_at = _now()

        for stop_order, job in enumerate(payload["jobs"], start=1):
            if job.get("has_coordinates") and _is_valid_coordinate(previous_latitude, previous_longitude):
                distance_from_prev_km = _haversine_distance_km(
                    previous_latitude,
                    previous_longitude,
                    job["latitude"],
                    job["longitude"],
                )
            else:
                distance_from_prev_km = 0.0

            travel_time_from_prev_min = int(round((distance_from_prev_km / AVERAGE_SPEED_KMPH) * 60)) if AVERAGE_SPEED_KMPH else 0
            cumulative_minutes += travel_time_from_prev_min

            stops.append(
                {
                    "stop_order": stop_order,
                    "job_code": job["job_code"],
                    "node_code": job["node_code"],
                    "node_name": job["node_name"],
                    "location": job["location"],
                    "latitude": job["latitude"],
                    "longitude": job["longitude"],
                    "arrival_eta": (route_started_at + timedelta(minutes=cumulative_minutes)).isoformat(),
                    "distance_from_prev_km": round(distance_from_prev_km, 2),
                    "travel_time_from_prev_min": travel_time_from_prev_min,
                    "stop_status": "pending",
                }
            )
            route_stop_rows.append(
                {
                    "route_id": route_id,
                    "pickup_job_id": job["id"],
                    "stop_order": stop_order,
                    "arrival_eta": (route_started_at + timedelta(minutes=cumulative_minutes)).isoformat(),
                    "distance_from_prev_km": round(distance_from_prev_km, 2),
                    "travel_time_from_prev_min": travel_time_from_prev_min,
                    "stop_status": "pending",
                }
            )
            cluster_job_updates.append(
                {
                    "cluster_id": payload["cluster_id"],
                    "pickup_job_id": job["id"],
                    "stop_sequence_after_ga": stop_order,
                }
            )

            cumulative_minutes += STOP_SERVICE_MINUTES
            if job.get("has_coordinates"):
                previous_latitude = job["latitude"]
                previous_longitude = job["longitude"]

        route_summary = {
            "route_id": route_id,
            "route_code": payload["route_code"],
            "vehicle_code": payload["vehicle_code"],
            "driver_code": None,
            "total_distance_km": round(payload["drive_distance_km"], 1),
            "estimated_duration_min": payload["estimated_duration_min"],
            "estimated_fuel_l": payload["estimated_fuel_l"],
            "route_status": payload["route_status"],
            "routing_method": payload["routing_method"],
        }
        routes.append(route_summary)

        _ROUTES[route_id] = {
            "route_id": route_id,
            "route_code": payload["route_code"],
            "cluster_code": payload["cluster_code"],
            "depot_code": depot["depot_code"],
            "vehicle_code": payload["vehicle_code"],
            "driver_code": None,
            "route_status": payload["route_status"],
            "total_distance_km": round(payload["drive_distance_km"], 1),
            "estimated_duration_min": payload["estimated_duration_min"],
            "estimated_fuel_l": payload["estimated_fuel_l"],
            "stops": stops,
            "routing_method": payload["routing_method"],
            "route_path": [
                {
                    "type": "depot",
                    "latitude": depot["latitude"],
                    "longitude": depot["longitude"],
                },
                *[
                    {
                        "type": "stop",
                        "job_code": job["job_code"],
                        "latitude": job["latitude"],
                        "longitude": job["longitude"],
                    }
                    for job in payload["jobs"]
                ],
                {
                    "type": "depot",
                    "latitude": depot["latitude"],
                    "longitude": depot["longitude"],
                },
            ],
        }

    _insert_rows_in_chunks("route_stops", route_stop_rows)
    for cluster in clusters:
        ordered_sequences = [
            update for update in cluster_job_updates if update["cluster_id"] == cluster["cluster_id"]
        ]
        for update in ordered_sequences:
            (
                supabase_admin.table("cluster_jobs")
                .update({"stop_sequence_after_ga": update["stop_sequence_after_ga"]})
                .eq("cluster_id", update["cluster_id"])
                .eq("pickup_job_id", update["pickup_job_id"])
                .execute()
            )

    finished_at = _now().isoformat()
    _update_rows_in_chunks(
        "pickup_jobs",
        [job["id"] for cluster in clusters for job in cluster["jobs"]],
        {
            "optimization_status": "optimized",
            "updated_at": finished_at,
        },
    )
    _update_run_status(
        db_run_id,
        run["run_id"],
        "success",
        total_clusters=len(clusters),
        total_routes=len(routes),
        finished=True,
        extra_updates={"finished_at": finished_at},
    )
    _insert_audit_log(
        db_run_id,
        "optimization_completed",
        f"Route optimization completed for run {run['run_code']}",
        {
            "total_clusters": len(clusters),
            "total_routes": len(routes),
            "total_distance_km": round(sum(route["total_distance_km"] for route in routes), 1),
        },
    )

    run["routes"] = routes
    run["total_routes"] = len(routes)
    run["status"] = "success"
    run["optimization_summary"] = {
        "routing_method": "genetic_algorithm",
        "total_distance_km": round(sum(route["total_distance_km"] for route in routes), 1),
        "total_estimated_duration_min": sum(route["estimated_duration_min"] for route in routes),
        "total_estimated_fuel_l": round(sum(route["estimated_fuel_l"] for route in routes), 2),
        "nn_fallback_routes": sum(1 for route in routes if route.get("routing_method") == "nearest_neighbor_fallback"),
    }
    return deepcopy(run)


def optimize_run(run_id: str):
    run = _get_run(run_id)

    if run.get("status") == "optimizing":
        return deepcopy(run)

    if not run.get("clusters"):
        raise HTTPException(status_code=400, detail="Generate clusters before running route optimization")

    started = _start_background_task(run_id, "optimize", lambda: _optimize_run_sync(run_id))
    if started:
        run["status"] = "optimizing"
        _update_run_status(run["db_run_id"], run["run_id"], "optimizing", total_clusters=run.get("total_clusters", 0))
        _insert_audit_log(
            run["db_run_id"],
            "route_optimization_queued",
            f"Route optimization queued for run {run['run_code']}",
            {"run_id": run_id},
        )

    return get_optimization_run(run_id)


def _load_optimization_run_from_db(run_id: str):
    response = (
        supabase_admin.table("optimization_runs")
        .select("*")
        .eq("run_code", run_id)
        .execute()
    )
    run_record = (response.data or [None])[0]

    if not run_record:
        response = (
            supabase_admin.table("optimization_runs")
            .select("*")
            .eq("id", run_id)
            .execute()
        )
        run_record = (response.data or [None])[0]

    if not run_record:
        raise HTTPException(status_code=404, detail="Optimization run not found")

    db_run_id = run_record["id"]
    run_job_rows = (
        supabase_admin.table("optimization_run_jobs")
        .select("pickup_job_id")
        .eq("optimization_run_id", db_run_id)
        .execute()
        .data
        or []
    )
    selected_job_ids = [row["pickup_job_id"] for row in run_job_rows]
    jobs_by_id = _fetch_enriched_jobs_by_ids(selected_job_ids)
    selected_jobs = sorted(
        [jobs_by_id[job_id] for job_id in selected_job_ids if job_id in jobs_by_id],
        key=lambda item: item["job_code"],
    )

    cluster_rows = (
        supabase_admin.table("clusters")
        .select("*")
        .eq("optimization_run_id", db_run_id)
        .order("cluster_code")
        .execute()
        .data
        or []
    )
    route_rows = (
        supabase_admin.table("routes")
        .select("*")
        .eq("optimization_run_id", db_run_id)
        .order("route_code")
        .execute()
        .data
        or []
    )

    vehicle_ids = list(
        {
            vehicle_id
            for vehicle_id in [*(row.get("vehicle_id") for row in cluster_rows), *(row.get("vehicle_id") for row in route_rows)]
            if vehicle_id
        }
    )
    driver_ids = list({row.get("driver_id") for row in route_rows if row.get("driver_id")})
    vehicles = _fetch_rows_by_ids_in_chunks(
        "vehicles",
        "id,vehicle_code,capacity_bag",
        "id",
        vehicle_ids,
    )
    vehicle_map = {vehicle["id"]: vehicle for vehicle in vehicles}
    drivers = _fetch_rows_by_ids_in_chunks(
        "drivers",
        "id,driver_code,full_name",
        "id",
        driver_ids,
    ) if driver_ids else []
    driver_map = {driver["id"]: driver for driver in drivers}

    cluster_ids = [row["id"] for row in cluster_rows]
    cluster_job_rows = _fetch_rows_by_ids_in_chunks(
        "cluster_jobs",
        "cluster_id,pickup_job_id,stop_sequence_before_ga,stop_sequence_after_ga",
        "cluster_id",
        cluster_ids,
    )
    cluster_jobs_map: dict[str, list[dict]] = {}
    for row in cluster_job_rows:
        cluster_jobs_map.setdefault(row["cluster_id"], []).append(row)

    clusters = []
    for row in cluster_rows:
        vehicle = vehicle_map.get(row.get("vehicle_id"), {})
        members = sorted(
            cluster_jobs_map.get(row["id"], []),
            key=lambda item: (
                item.get("stop_sequence_before_ga") if item.get("stop_sequence_before_ga") is not None else 10**9,
                jobs_by_id.get(item["pickup_job_id"], {}).get("job_code", ""),
            ),
        )
        cluster_jobs = [
            jobs_by_id[item["pickup_job_id"]]
            for item in members
            if item["pickup_job_id"] in jobs_by_id
        ]
        clusters.append(
            {
                "cluster_id": row["id"],
                "cluster_code": _display_code(row.get("cluster_code")),
                "area_label": row.get("area_label") or "Unassigned Area",
                "vehicle_code": vehicle.get("vehicle_code"),
                "vehicle_capacity_bag": _vehicle_capacity(vehicle) if vehicle else 0,
                "total_jobs": row.get("total_jobs") or len(cluster_jobs),
                "total_bag_count": row.get("total_bag_count") or _calculate_total_bag_count(cluster_jobs),
                "estimated_capacity_usage": _safe_float(row.get("estimated_capacity_usage")),
                "cluster_status": row.get("cluster_status") or "draft",
                "avg_cluster_radius_km": _cluster_radius_km(cluster_jobs),
                "centroid_latitude": _safe_float(row.get("centroid_lat")),
                "centroid_longitude": _safe_float(row.get("centroid_lng")),
                "jobs": cluster_jobs,
            }
        )

    routes = []
    for row in route_rows:
        vehicle = vehicle_map.get(row.get("vehicle_id"), {})
        driver = driver_map.get(row.get("driver_id"), {})
        related_cluster = next((cluster for cluster in clusters if cluster["cluster_id"] == row.get("cluster_id")), None)
        routes.append(
            {
                "route_id": row["id"],
                "route_code": _display_code(row.get("route_code")),
                "vehicle_code": vehicle.get("vehicle_code"),
                "driver_code": driver.get("driver_code"),
                "total_distance_km": _safe_float(row.get("total_distance_km")),
                "estimated_duration_min": _safe_int(row.get("estimated_duration_min")),
                "estimated_fuel_l": _safe_float(row.get("estimated_fuel_l")),
                "route_status": row.get("route_status") or "optimized",
                "routing_method": "ga",
                "cluster_id": row.get("cluster_id"),
                "cluster_code": related_cluster["cluster_code"] if related_cluster else None,
            }
        )

    optimization_summary = {
        "routing_method": "genetic_algorithm",
        "total_distance_km": round(sum(route["total_distance_km"] for route in routes), 1),
        "total_estimated_duration_min": sum(route["estimated_duration_min"] for route in routes),
        "total_estimated_fuel_l": round(sum(route["estimated_fuel_l"] for route in routes), 2),
        "nn_fallback_routes": sum(1 for route in routes if route.get("routing_method") == "nearest_neighbor_fallback"),
    }
    clustering_summary = {
        "method": "kmeans",
        "cluster_count": len(clusters),
        "coordinate_coverage_ratio": round(
            (sum(1 for job in selected_jobs if job.get("has_coordinates")) / len(selected_jobs)) if selected_jobs else 0.0,
            3,
        ),
        "average_cluster_radius_km": round(
            (sum(cluster["avg_cluster_radius_km"] for cluster in clusters) / len(clusters)) if clusters else 0.0,
            2,
        ),
        "average_capacity_usage": round(
            (sum(cluster["estimated_capacity_usage"] for cluster in clusters) / len(clusters)) if clusters else 0.0,
            2,
        ),
        "overloaded_clusters": sum(1 for cluster in clusters if cluster["estimated_capacity_usage"] > 100),
    }

    return {
        "run_id": run_record["run_code"],
        "db_run_id": db_run_id,
        "run_code": run_record["run_code"],
        "status": run_record.get("run_status") or "queued",
        "trigger_type": run_record.get("trigger_type") or "manual",
        "service_date": str(run_record["service_date"]),
        "total_jobs": run_record.get("total_jobs") or len(selected_jobs),
        "total_clusters": run_record.get("total_clusters") or len(clusters),
        "total_routes": run_record.get("total_routes") or len(routes),
        "clusters": clusters,
        "routes": routes,
        "jobs": selected_jobs,
        "job_codes": [job["job_code"] for job in selected_jobs],
        "started_at": run_record.get("started_at"),
        "config_snapshot": run_record.get("config_snapshot_json") or {},
        "clustering_summary": clustering_summary,
        "optimization_summary": optimization_summary,
    }


def get_optimization_run(run_id: str):
    run = _RUNS.get(run_id)
    if run:
        return deepcopy(run)
    run = _load_optimization_run_from_db(run_id)
    _RUNS[run["run_id"]] = deepcopy(run)
    return run


def adjust_cluster(cluster_id: str, action: str, vehicle_code: str | None, split_label_a: str | None, split_label_b: str | None, reason: str | None):
    target_run = None
    target_cluster = None

    for run in _RUNS.values():
        cluster = next((item for item in run.get("clusters", []) if item["cluster_id"] == cluster_id), None)
        if cluster:
            target_run = run
            target_cluster = cluster
            break

    if not target_cluster or not target_run:
        cluster_response = (
            supabase_admin.table("clusters")
            .select("id,optimization_run_id")
            .eq("id", cluster_id)
            .execute()
        )
        cluster_record = (cluster_response.data or [None])[0]
        if cluster_record:
            run_response = (
                supabase_admin.table("optimization_runs")
                .select("id,run_code")
                .eq("id", cluster_record["optimization_run_id"])
                .execute()
            )
            run_record = (run_response.data or [None])[0]
            if run_record:
                hydrated_run = get_optimization_run(run_record["run_code"])
                hydrated_cluster = next(
                    (item for item in hydrated_run.get("clusters", []) if item["cluster_id"] == cluster_id),
                    None,
                )
                if hydrated_cluster:
                    target_run = _RUNS.get(hydrated_run["run_id"], hydrated_run)
                    target_cluster = hydrated_cluster

    if not target_cluster or not target_run:
        raise HTTPException(status_code=404, detail="Cluster not found")

    target_cluster["cluster_status"] = "adjusted"

    if action == "reassign_vehicle" and vehicle_code:
        vehicles = {vehicle["vehicle_code"]: vehicle for vehicle in _fetch_active_vehicles()}
        selected_vehicle = vehicles.get(vehicle_code)
        if not selected_vehicle:
            raise HTTPException(status_code=400, detail="Selected vehicle is not available")

        target_cluster["vehicle_code"] = vehicle_code
        target_cluster["vehicle_capacity_bag"] = _vehicle_capacity(selected_vehicle)
        target_cluster["estimated_capacity_usage"] = _cluster_capacity_usage(target_cluster.get("jobs", []), selected_vehicle)
        (
            supabase_admin.table("clusters")
            .update(
                {
                    "vehicle_id": selected_vehicle["id"],
                    "estimated_capacity_usage": target_cluster["estimated_capacity_usage"],
                    "cluster_status": "adjusted",
                }
            )
            .eq("id", cluster_id)
            .execute()
        )
    elif action == "split_cluster":
        label_a = split_label_a or "Split A"
        label_b = split_label_b or "Split B"
        target_cluster["area_label"] = f"{label_a} / {label_b}"
        target_cluster["split_preview"] = {
            "label_a": label_a,
            "label_b": label_b,
            "jobs_in_cluster": target_cluster.get("total_jobs", len(target_cluster.get("jobs", []))),
        }
        (
            supabase_admin.table("clusters")
            .update(
                {
                    "area_label": target_cluster["area_label"],
                    "cluster_status": "adjusted",
                }
            )
            .eq("id", cluster_id)
            .execute()
        )

    target_run["status"] = "partial_success"
    target_run["routes"] = []
    target_run["total_routes"] = 0
    (
        supabase_admin.table("routes")
        .delete()
        .eq("optimization_run_id", target_run["db_run_id"])
        .execute()
    )
    (
        supabase_admin.table("optimization_runs")
        .update(
            {
                "run_status": "partial_success",
                "total_routes": 0,
            }
        )
        .eq("id", target_run["db_run_id"])
        .execute()
    )
    _insert_audit_log(
        target_run["db_run_id"],
        "cluster_adjusted",
        f"Cluster {target_cluster['cluster_code']} adjusted with action {action}",
        {
            "cluster_id": cluster_id,
            "action": action,
            "vehicle_code": vehicle_code,
            "reason": reason,
        },
    )

    stale_route_ids = [route["route_id"] for route in target_run.get("routes", []) if route.get("route_id") in _ROUTES]
    for route_id in stale_route_ids:
        _ROUTES.pop(route_id, None)

    return {
        "message": "Cluster adjustment applied",
        "cluster_id": cluster_id,
        "action": action,
        "vehicle_code": vehicle_code,
        "split_label_a": split_label_a,
        "split_label_b": split_label_b,
        "reason": reason,
        "cluster": deepcopy(target_cluster),
    }


def get_route_detail(route_id: str):
    route = _ROUTES.get(route_id)
    if route and all(stop.get("stop_id") for stop in route.get("stops", [])):
        return deepcopy(route)

    response = (
        supabase_admin.table("routes")
        .select("*")
        .eq("id", route_id)
        .execute()
    )
    route_record = (response.data or [None])[0]
    if not route_record:
        response = (
            supabase_admin.table("routes")
            .select("*")
            .eq("route_code", route_id)
            .execute()
        )
        route_record = (response.data or [None])[0]

    if not route_record:
        raise HTTPException(status_code=404, detail="Route not found")

    cluster = None
    if route_record.get("cluster_id"):
        cluster_response = (
            supabase_admin.table("clusters")
            .select("id,cluster_code,area_label")
            .eq("id", route_record["cluster_id"])
            .execute()
        )
        cluster = (cluster_response.data or [None])[0]

    vehicle = None
    if route_record.get("vehicle_id"):
        vehicle_response = (
            supabase_admin.table("vehicles")
            .select("id,vehicle_code")
            .eq("id", route_record["vehicle_id"])
            .execute()
        )
        vehicle = (vehicle_response.data or [None])[0]

    driver = None
    if route_record.get("driver_id"):
        driver_response = (
            supabase_admin.table("drivers")
            .select("id,driver_code,full_name")
            .eq("id", route_record["driver_id"])
            .execute()
        )
        driver = (driver_response.data or [None])[0]

    depot = {"depot_code": "DPT-01", "latitude": 0.0, "longitude": 0.0}
    if route_record.get("depot_id"):
        depot_response = (
            supabase_admin.table("depots")
            .select("id,depot_code,latitude,longitude")
            .eq("id", route_record["depot_id"])
            .execute()
        )
        depot_row = (depot_response.data or [None])[0]
        if depot_row:
            depot = {
                "depot_code": depot_row.get("depot_code") or "DPT-01",
                "latitude": _safe_float(depot_row.get("latitude")),
                "longitude": _safe_float(depot_row.get("longitude")),
            }

    stop_rows = (
        supabase_admin.table("route_stops")
        .select("*")
        .eq("route_id", route_record["id"])
        .order("stop_order")
        .execute()
        .data
        or []
    )
    jobs_by_id = _fetch_enriched_jobs_by_ids([row["pickup_job_id"] for row in stop_rows])
    stops = []
    route_path = [
        {
            "type": "depot",
            "latitude": depot["latitude"],
            "longitude": depot["longitude"],
        }
    ]

    for row in stop_rows:
        job = jobs_by_id.get(row["pickup_job_id"], {})
        stops.append(
            {
                "stop_id": row["id"],
                "stop_order": row["stop_order"],
                "job_code": job.get("job_code", "-"),
                "node_code": job.get("node_code", "-"),
                "node_name": job.get("node_name", "-"),
                "location": job.get("location", "-"),
                "latitude": job.get("latitude", 0.0),
                "longitude": job.get("longitude", 0.0),
                "arrival_eta": row.get("arrival_eta"),
                "distance_from_prev_km": _safe_float(row.get("distance_from_prev_km")),
                "travel_time_from_prev_min": _safe_int(row.get("travel_time_from_prev_min")),
                "stop_status": row.get("stop_status") or "pending",
            }
        )
        route_path.append(
            {
                "type": "stop",
                "job_code": job.get("job_code", "-"),
                "latitude": job.get("latitude", 0.0),
                "longitude": job.get("longitude", 0.0),
            }
        )

    route_path.append(
        {
            "type": "depot",
            "latitude": depot["latitude"],
            "longitude": depot["longitude"],
        }
    )

    return {
        "route_id": route_record["id"],
        "route_code": _display_code(route_record.get("route_code")),
        "cluster_code": _display_code(cluster.get("cluster_code")) if cluster else "-",
        "depot_code": depot["depot_code"],
        "vehicle_code": vehicle.get("vehicle_code") if vehicle else "-",
        "driver_code": driver.get("driver_code") if driver else None,
        "route_status": route_record.get("route_status") or "optimized",
        "total_distance_km": _safe_float(route_record.get("total_distance_km")),
        "estimated_duration_min": _safe_int(route_record.get("estimated_duration_min")),
        "estimated_fuel_l": _safe_float(route_record.get("estimated_fuel_l")),
        "stops": stops,
        "routing_method": "ga",
        "route_path": route_path,
    }

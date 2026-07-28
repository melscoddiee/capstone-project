from __future__ import annotations

from copy import deepcopy
from datetime import timedelta

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin
from app.services.optimization.algorithms import run_ga_routing, run_kmeans_clustering
from app.services.optimization.balance_ga import (
    ASSIGNMENT_GA_CAPACITY_SOFT_TARGET,
    ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
    ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN,
    ASSIGNMENT_GA_VEHICLE_COST_MIN,
    refine_clusters_for_balance,
)
from app.services.optimization.common import (
    _average_coordinate,
    _calculate_pending_jobs,
    _calculate_total_bag_count,
    _cluster_capacity_usage,
    _cluster_radius_km,
    _dominant_area_label,
    _display_code,
    _fetch_active_vehicles,
    _fetch_all_rows,
    _fetch_enriched_jobs_by_ids,
    _fetch_jobs_for_run,
    _fetch_primary_depot,
    _fetch_rows_by_ids_in_chunks,
    _execute_with_retry,
    _haversine_distance_km,
    _insert_audit_log,
    _insert_rows_in_chunks,
    _is_valid_coordinate,
    _medoid_coordinate,
    _now,
    _safe_float,
    _safe_int,
    _set_global_run_flags,
    _set_run_failed,
    _update_rows_in_chunks,
    _update_run_status,
    _vehicle_capacity,
)
from app.services.optimization.constants import (
    AVERAGE_SPEED_KMPH,
    FUEL_EFFICIENCY_KMPL,
    GA_GENERATIONS,
    GA_MUTATION_RATE,
    GA_POPULATION_SIZE,
    MIN_CLUSTER_JOBS,
    OPTIMIZATION_ALGORITHM_VERSION,
    STOP_SERVICE_MINUTES,
)
from app.services.route_runtime import (
    build_navigation_url,
    build_route_geometry,
    build_route_operational_breakdown,
)
from app.services.optimization.state import ACTIVE_RUN_STATUSES, _OPTIMIZATION_STATUS, _ROUTES, _RUNS
from app.services.optimization.worker import clear_run_task, queue_run_task, run_queued_optimization_jobs_once


def _get_run(run_id: str):
    run = _RUNS.get(run_id)
    if not run:
        run = _load_optimization_run_from_db(run_id)
        _RUNS[run["run_id"]] = deepcopy(run)
    return run


def _percentage_improvement(baseline: float | int | None, selected: float | int | None):
    baseline_value = _safe_float(baseline)
    selected_value = _safe_float(selected)
    if baseline_value <= 0:
        return None
    return round(((baseline_value - selected_value) / baseline_value) * 100, 2)


def _build_route_optimization_evidence(
    routing_result: dict,
    route_geometry: dict,
    drive_distance_km: float,
    estimated_duration_min: int,
    estimated_fuel_l: float,
    service_minutes: int,
):
    selected_method = routing_result.get("selected_method") or "ga_plus_hybrid_local_search"
    nn_distance_km = routing_result.get("nn_distance_km")
    ga_distance_km = routing_result.get("ga_distance_km")
    nn_duration_min = (
        _safe_float(routing_result.get("nn_duration_min")) + service_minutes
        if routing_result.get("nn_duration_min") is not None
        else None
    )
    ga_duration_min = (
        _safe_float(routing_result.get("ga_duration_min")) + service_minutes
        if routing_result.get("ga_duration_min") is not None
        else None
    )
    selected_matrix_distance_km = routing_result.get("total_distance_km")
    selected_matrix_duration_min = (
        _safe_float(routing_result.get("total_duration_min")) + service_minutes
        if routing_result.get("total_duration_min") is not None
        else None
    )
    objective_metric = routing_result.get("objective_metric") or "distance_km"
    baseline_objective_cost = routing_result.get("nn_objective_cost")
    ga_objective_cost = routing_result.get("ga_objective_cost")
    selected_objective_cost = routing_result.get("selected_objective_cost")
    pre_local_search_objective_cost = routing_result.get("pre_local_search_objective_cost")
    local_search_stats = routing_result.get("local_search_stats") or {}
    local_search_improvement = _safe_float(local_search_stats.get("objective_improvement"))

    if local_search_improvement > 1e-9:
        selection_reason = "hybrid_local_search_improved_candidate"
    elif selected_method.startswith("nearest_neighbor"):
        selection_reason = "nearest_neighbor_candidate_has_lower_objective_cost"
    else:
        selection_reason = "ga_candidate_has_lower_or_equal_objective_cost"

    return {
        "selected_method": selected_method,
        "baseline_method": "nearest_neighbor_2opt",
        "compared_method": "ga_plus_2opt",
        "travel_matrix_source": routing_result.get("travel_matrix_source") or "haversine",
        "objective_metric": objective_metric,
        "route_geometry_source": route_geometry.get("source") or "mock_straight_line",
        "optimized_distance_km": round(_safe_float(selected_matrix_distance_km), 2) if selected_matrix_distance_km is not None else round(_safe_float(drive_distance_km), 2),
        "optimized_duration_min": _safe_int(selected_matrix_duration_min) if selected_matrix_duration_min is not None else _safe_int(estimated_duration_min),
        "operational_distance_km": round(_safe_float(drive_distance_km), 2),
        "operational_duration_min": _safe_int(estimated_duration_min),
        "estimated_fuel_l": round(_safe_float(estimated_fuel_l), 2),
        "nn_distance_km": round(_safe_float(nn_distance_km), 2) if nn_distance_km is not None else None,
        "nn_duration_min": _safe_int(nn_duration_min) if nn_duration_min is not None else None,
        "nn_objective_cost": round(_safe_float(baseline_objective_cost), 4) if baseline_objective_cost is not None else None,
        "ga_distance_km": round(_safe_float(ga_distance_km), 2) if ga_distance_km is not None else None,
        "ga_duration_min": _safe_int(ga_duration_min) if ga_duration_min is not None else None,
        "ga_objective_cost": round(_safe_float(ga_objective_cost), 4) if ga_objective_cost is not None else None,
        "pre_local_search_method": routing_result.get("pre_local_search_method"),
        "pre_local_search_objective_cost": round(_safe_float(pre_local_search_objective_cost), 4) if pre_local_search_objective_cost is not None else None,
        "local_search_objective_improvement": round(local_search_improvement, 4),
        "local_search_stats": {
            "or_opt_moves": _safe_int(local_search_stats.get("or_opt_moves")),
            "window_improvements": _safe_int(local_search_stats.get("window_improvements")),
            "two_opt_improvements": _safe_int(local_search_stats.get("two_opt_improvements")),
        },
        "selected_objective_cost": round(_safe_float(selected_objective_cost), 4) if selected_objective_cost is not None else None,
        "distance_improvement_pct": _percentage_improvement(nn_distance_km, selected_matrix_distance_km),
        "duration_improvement_pct": _percentage_improvement(nn_duration_min, selected_matrix_duration_min),
        "supports_candidate_comparison": nn_distance_km is not None and selected_method is not None,
        "selection_reason": selection_reason,
    }


def get_optimization_status():
    status = deepcopy(_OPTIMIZATION_STATUS)
    status["pending_jobs"] = _calculate_pending_jobs()
    latest_run_response = (
        supabase_admin.table("optimization_runs")
        .select("id,run_code,service_date,run_status,total_jobs,total_clusters,total_routes,started_at,finished_at")
        .neq("run_status", "superseded")
        .neq("run_status", "cancelled")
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

        if latest_run["status"] in {"queued", "clustering", "clustered", "optimizing", "running", "partial_success"}:
            status["run_status"] = latest_run["status"]
            status["optimization_running"] = latest_run["status"] in {"queued", "clustering", "optimizing", "running"}

    return status


def create_optimization_run(service_date: str, trigger_type: str, job_codes: list[str], force_run: bool):
    started_at = _now()
    unique_suffix = started_at.strftime("%H%M%S")
    run_code = f"RUN-{service_date}-{trigger_type.upper()}-{unique_suffix}"
    jobs = _fetch_jobs_for_run(service_date, job_codes)
    vehicles = _fetch_active_vehicles()
    depot = _fetch_primary_depot()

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
                    "capacity_hard_limit_pct": 100,
                    "capacity_soft_target_pct": ASSIGNMENT_GA_CAPACITY_SOFT_TARGET * 100,
                    "max_route_duration_min": ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN,
                    "max_cluster_radius_km": ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
                    "vehicle_dispatch_cost_min": ASSIGNMENT_GA_VEHICLE_COST_MIN,
                    "small_cluster_max_jobs": MIN_CLUSTER_JOBS,
                    "cluster_marker_method": "pickup_medoid",
                    "algorithm_version": OPTIMIZATION_ALGORITHM_VERSION,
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
            "capacity_hard_limit_pct": 100,
            "capacity_soft_target_pct": ASSIGNMENT_GA_CAPACITY_SOFT_TARGET * 100,
            "max_route_duration_min": ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN,
            "max_cluster_radius_km": ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
            "vehicle_dispatch_cost_min": ASSIGNMENT_GA_VEHICLE_COST_MIN,
            "small_cluster_max_jobs": MIN_CLUSTER_JOBS,
            "cluster_marker_method": "pickup_medoid",
            "algorithm_version": OPTIMIZATION_ALGORITHM_VERSION,
        },
        "queued_task": None,
        "worker_started_at": None,
        "worker_heartbeat_at": None,
        "depot": depot,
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


def run_queued_optimization_tasks_once():
    return run_queued_optimization_jobs_once(
        get_optimization_run,
        _generate_clusters_for_run_sync,
        _optimize_run_sync,
    )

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
    clusters = refine_clusters_for_balance(clusters, run_id, vehicles)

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
    used_vehicle_codes = {cluster.get("vehicle_code") for cluster in clusters}
    cluster_decisions = [
        {
            "cluster_code": cluster.get("cluster_code"),
            "total_jobs": cluster.get("total_jobs"),
            "total_bag_count": cluster.get("total_bag_count"),
            "vehicle_code": cluster.get("vehicle_code"),
            "vehicle_capacity_bag": cluster.get("vehicle_capacity_bag"),
            "capacity_usage_pct": cluster.get("estimated_capacity_usage"),
            "capacity_band": cluster.get("capacity_band"),
            "estimated_route_duration_min": cluster.get("estimated_route_duration_min"),
            "cluster_radius_km": cluster.get("avg_cluster_radius_km"),
            "small_cluster_decision": cluster.get("small_cluster_decision") or (
                {"decision": "not_a_small_cluster"}
                if not 0 < cluster.get("total_jobs", 0) <= MIN_CLUSTER_JOBS
                else {"decision": "retained", "reason": ["audit_unavailable"]}
            ),
        }
        for cluster in clusters
    ]
    _insert_audit_log(
        db_run_id,
        "clusters_generated",
        f"Generated {len(clusters)} clusters for run {run['run_code']}",
        {
            "total_clusters": len(clusters),
            "total_jobs": len(jobs),
            "used_vehicle_count": len(used_vehicle_codes),
            "idle_vehicle_codes": [
                vehicle.get("vehicle_code")
                for vehicle in vehicles
                if vehicle.get("vehicle_code") not in used_vehicle_codes
            ],
            "constraints": {
                "capacity_hard_limit_pct": 100,
                "capacity_soft_target_pct": ASSIGNMENT_GA_CAPACITY_SOFT_TARGET * 100,
                "max_route_duration_min": ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN,
                "max_cluster_radius_km": ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
                "small_cluster_max_jobs": MIN_CLUSTER_JOBS,
            },
            "cluster_decisions": cluster_decisions,
        },
    )

    run["jobs"] = jobs
    run["clusters"] = clusters
    run["total_clusters"] = len(clusters)
    run["status"] = "clustered"
    run["queued_task"] = None
    run["worker_started_at"] = None
    run["worker_heartbeat_at"] = None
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
        "over_duration_clusters": sum(
            1
            for cluster in clusters
            if cluster.get("estimated_route_duration_min", 0) > ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN
        ),
        "used_vehicle_count": len(used_vehicle_codes),
        "idle_vehicle_count": max(len(vehicles) - len(used_vehicle_codes), 0),
        "small_cluster_count": sum(
            1 for cluster in clusters if 0 < cluster["total_jobs"] <= MIN_CLUSTER_JOBS
        ),
    }
    clear_run_task(db_run_id)
    return deepcopy(run)


def generate_clusters_for_run(run_id: str):
    run = _get_run(run_id)

    if run.get("status") in {"clustering", "optimizing"}:
        return deepcopy(run)
    if run.get("status") in {"clustered", "partial_success", "success", "cancelled", "superseded"}:
        raise HTTPException(
            status_code=409,
            detail="Clusters have already been generated for this run. Reset the batch to create a new optimization run.",
        )

    queued = queue_run_task(run, "clusters", "queued")
    if queued:
        _update_run_status(
            run["db_run_id"],
            run["run_id"],
            "queued",
            extra_updates={
                "queued_task": run["queued_task"],
                "worker_started_at": None,
                "worker_heartbeat_at": None,
            },
        )
        _insert_audit_log(
            run["db_run_id"],
            "cluster_generation_queued",
            f"Cluster generation queued for run {run['run_code']}",
            {"run_id": run_id},
        )

    return get_optimization_run(run_id)


def _optimize_run_sync(run_id: str):
    # Route optimization should always use the freshest persisted clusters,
    # because this step may run in a different process than clustering.
    run = _load_optimization_run_from_db(run_id)
    _RUNS[run["run_id"]] = deepcopy(run)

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
        route_geometry = build_route_geometry(jobs, depot)
        total_jobs = len(jobs)
        drive_distance_km = route_geometry.get("distance_km") or routing_result["total_distance_km"]
        drive_minutes = route_geometry.get("duration_min")
        if drive_minutes is None:
            drive_minutes = (drive_distance_km / AVERAGE_SPEED_KMPH) * 60 if AVERAGE_SPEED_KMPH else 0
        service_minutes = total_jobs * STOP_SERVICE_MINUTES
        estimated_duration_min = int(round(drive_minutes + service_minutes))
        estimated_fuel_l = round(drive_distance_km / FUEL_EFFICIENCY_KMPL, 2) if FUEL_EFFICIENCY_KMPL else 0.0
        optimization_evidence = _build_route_optimization_evidence(
            routing_result,
            route_geometry,
            drive_distance_km,
            estimated_duration_min,
            estimated_fuel_l,
            service_minutes,
        )
        route_geometry = {
            **route_geometry,
            "optimization_evidence": optimization_evidence,
        }
        route_status = "optimized"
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
                "route_geometry_json": route_geometry,
                "route_geometry_source": route_geometry.get("source"),
                "route_navigation_url": build_navigation_url(
                    jobs[0].get("latitude") if jobs else None,
                    jobs[0].get("longitude") if jobs else None,
                ),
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
                "route_geometry": route_geometry,
                "optimization_evidence": optimization_evidence,
                "distance_matrix": routing_result.get("distance_matrix") or [],
                "duration_matrix": routing_result.get("duration_matrix") or [],
                "coordinate_index_by_job_id": routing_result.get("coordinate_index_by_job_id") or {},
                "travel_matrix_source": routing_result.get("travel_matrix_source") or "haversine",
                "objective_metric": routing_result.get("objective_metric") or "distance_km",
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
        previous_matrix_index = 0
        previous_latitude = depot["latitude"]
        previous_longitude = depot["longitude"]
        route_started_at = _now()
        distance_matrix = payload.get("distance_matrix") or []
        duration_matrix = payload.get("duration_matrix") or []
        coordinate_index_by_job_id = payload.get("coordinate_index_by_job_id") or {}

        for stop_order, job in enumerate(payload["jobs"], start=1):
            matrix_index = coordinate_index_by_job_id.get(job["id"])
            if (
                matrix_index is not None
                and previous_matrix_index is not None
                and previous_matrix_index < len(distance_matrix)
                and matrix_index < len(distance_matrix[previous_matrix_index])
            ):
                distance_from_prev_km = _safe_float(distance_matrix[previous_matrix_index][matrix_index])
                travel_time_from_prev_min = int(
                    round(
                        _safe_float(duration_matrix[previous_matrix_index][matrix_index])
                        if previous_matrix_index < len(duration_matrix)
                        and matrix_index < len(duration_matrix[previous_matrix_index])
                        else (distance_from_prev_km / AVERAGE_SPEED_KMPH) * 60 if AVERAGE_SPEED_KMPH else 0
                    )
                )
                previous_matrix_index = matrix_index
            elif job.get("has_coordinates") and _is_valid_coordinate(depot["latitude"], depot["longitude"]):
                # Fallback retained intentionally for legacy / degraded mode when
                # the OSRM travel matrix is unavailable for a particular run.
                distance_from_prev_km = _haversine_distance_km(
                    previous_latitude,
                    previous_longitude,
                    job["latitude"],
                    job["longitude"],
                )
                travel_time_from_prev_min = int(round((distance_from_prev_km / AVERAGE_SPEED_KMPH) * 60)) if AVERAGE_SPEED_KMPH else 0
            else:
                distance_from_prev_km = 0.0
                travel_time_from_prev_min = 0
            cumulative_minutes += travel_time_from_prev_min

            stops.append(
                {
                    "stop_order": stop_order,
                    "job_code": job["job_code"],
                    "node_code": job["node_code"],
                    "node_name": job["node_name"],
                    "customer_name": job.get("customer_name"),
                    "location": job["location"],
                    "latitude": job["latitude"],
                    "longitude": job["longitude"],
                    "house_number": job.get("house_number"),
                    "customer_phone": job.get("customer_phone"),
                    "address_note": job.get("address_note"),
                    "waste_placement_instruction": job.get("waste_placement_instruction"),
                    "pickup_point_photo_url": job.get("pickup_point_photo_url"),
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
            "route_geometry": payload["route_geometry"],
            "optimization_evidence": payload.get("optimization_evidence"),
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
            "route_path": payload["route_geometry"].get("points")
            or [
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
            "route_geometry": payload["route_geometry"],
            "route_geometry_source": payload["route_geometry"].get("source"),
            "optimization_evidence": payload.get("optimization_evidence"),
            "route_navigation_url": build_navigation_url(
                payload["jobs"][0].get("latitude") if payload["jobs"] else None,
                payload["jobs"][0].get("longitude") if payload["jobs"] else None,
            ),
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
    run["queued_task"] = None
    run["worker_started_at"] = None
    run["worker_heartbeat_at"] = None
    run["optimization_summary"] = {
        "routing_method": "genetic_algorithm",
        "total_distance_km": round(sum(route["total_distance_km"] for route in routes), 1),
        "total_estimated_duration_min": sum(route["estimated_duration_min"] for route in routes),
        "total_estimated_fuel_l": round(sum(route["estimated_fuel_l"] for route in routes), 2),
        "nn_fallback_routes": sum(1 for route in routes if route.get("routing_method") in {"nearest_neighbor_fallback", "nearest_neighbor_2opt_fallback", "nearest_neighbor_plus_hybrid_local_search"}),
    }
    clear_run_task(db_run_id)
    return deepcopy(run)


def optimize_run(run_id: str):
    run = _get_run(run_id)

    if run.get("status") == "optimizing":
        return deepcopy(run)

    if not run.get("clusters"):
        raise HTTPException(status_code=400, detail="Generate clusters before running route optimization")
    if run.get("status") not in {"clustered", "partial_success"}:
        if run.get("status") == "success":
            raise HTTPException(
                status_code=409,
                detail="This optimization run is already complete. Adjust a cluster before optimizing routes again.",
            )
        raise HTTPException(
            status_code=409,
            detail="This optimization run is not available for route optimization.",
        )

    queued = queue_run_task(run, "optimize", "optimizing")
    if queued:
        _update_run_status(
            run["db_run_id"],
            run["run_id"],
            "optimizing",
            total_clusters=run.get("total_clusters", 0),
            extra_updates={
                "queued_task": run["queued_task"],
                "worker_started_at": None,
                "worker_heartbeat_at": None,
            },
        )
        _insert_audit_log(
            run["db_run_id"],
            "route_optimization_queued",
            f"Route optimization queued for run {run['run_code']}",
            {"run_id": run_id},
        )

    return get_optimization_run(run_id)


def _ordered_job_split(groups: tuple[list[dict], list[dict]], order_index_by_job_id: dict[str, int]):
    return tuple(
        sorted(group, key=lambda item: (order_index_by_job_id.get(item["id"], 10**9), item.get("job_code") or ""))
        for group in groups
    )


def _fallback_balanced_split(jobs: list[dict], order_index_by_job_id: dict[str, int]):
    ordered_jobs = sorted(
        jobs,
        key=lambda item: (
            -_safe_int(item.get("estimated_bag_count"), 0),
            order_index_by_job_id.get(item["id"], 10**9),
            item.get("job_code") or "",
        ),
    )
    group_a: list[dict] = []
    group_b: list[dict] = []
    bag_a = 0
    bag_b = 0

    for job in ordered_jobs:
        if bag_a < bag_b or (bag_a == bag_b and len(group_a) <= len(group_b)):
            group_a.append(job)
            bag_a += _safe_int(job.get("estimated_bag_count"), 0)
        else:
            group_b.append(job)
            bag_b += _safe_int(job.get("estimated_bag_count"), 0)

    if not group_a or not group_b:
        midpoint = max(1, len(ordered_jobs) // 2)
        group_a = ordered_jobs[:midpoint]
        group_b = ordered_jobs[midpoint:]

    return _ordered_job_split((group_a, group_b), order_index_by_job_id)


def _split_cluster_jobs(jobs: list[dict]):
    if len(jobs) < 2:
        raise HTTPException(
            status_code=400,
            detail="A cluster needs at least 2 jobs before it can be split",
        )

    order_index_by_job_id = {job["id"]: index for index, job in enumerate(jobs)}
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]

    if len(coordinate_jobs) < 2:
        return _fallback_balanced_split(jobs, order_index_by_job_id)

    farthest_pair = (coordinate_jobs[0], coordinate_jobs[1])
    farthest_distance = -1.0
    for index, job_a in enumerate(coordinate_jobs):
        for job_b in coordinate_jobs[index + 1 :]:
            distance = _haversine_distance_km(
                job_a["latitude"],
                job_a["longitude"],
                job_b["latitude"],
                job_b["longitude"],
            )
            if distance > farthest_distance:
                farthest_distance = distance
                farthest_pair = (job_a, job_b)

    seed_a, seed_b = farthest_pair
    group_a = [seed_a]
    group_b = [seed_b]
    assigned_ids = {seed_a["id"], seed_b["id"]}
    bag_a = _safe_int(seed_a.get("estimated_bag_count"), 0)
    bag_b = _safe_int(seed_b.get("estimated_bag_count"), 0)

    remaining_jobs = [job for job in jobs if job["id"] not in assigned_ids]
    remaining_jobs = sorted(
        remaining_jobs,
        key=lambda item: (not bool(item.get("has_coordinates")), order_index_by_job_id.get(item["id"], 10**9)),
    )

    for job in remaining_jobs:
        job_bags = _safe_int(job.get("estimated_bag_count"), 0)
        if job.get("has_coordinates"):
            distance_to_a = _haversine_distance_km(
                job["latitude"],
                job["longitude"],
                seed_a["latitude"],
                seed_a["longitude"],
            )
            distance_to_b = _haversine_distance_km(
                job["latitude"],
                job["longitude"],
                seed_b["latitude"],
                seed_b["longitude"],
            )
            choose_group_a = (
                distance_to_a < distance_to_b
                or (
                    abs(distance_to_a - distance_to_b) < 1e-6
                    and (bag_a < bag_b or (bag_a == bag_b and len(group_a) <= len(group_b)))
                )
            )
        else:
            choose_group_a = bag_a < bag_b or (bag_a == bag_b and len(group_a) <= len(group_b))

        if choose_group_a:
            group_a.append(job)
            bag_a += job_bags
        else:
            group_b.append(job)
            bag_b += job_bags

    if not group_a or not group_b:
        return _fallback_balanced_split(jobs, order_index_by_job_id)

    return _ordered_job_split((group_a, group_b), order_index_by_job_id)


def _select_best_vehicle_for_jobs(
    jobs: list[dict],
    candidate_vehicles: list[dict],
):
    if not candidate_vehicles:
        raise HTTPException(
            status_code=400,
            detail="No spare active vehicle is available to create a second cluster",
        )

    demand = _calculate_total_bag_count(jobs)
    return min(
        candidate_vehicles,
        key=lambda vehicle: (
            _vehicle_capacity(vehicle) < demand,
            abs(_vehicle_capacity(vehicle) - demand),
            _vehicle_capacity(vehicle),
            vehicle.get("vehicle_code") or "",
        ),
    )


def _build_cluster_summary(
    cluster_id: str,
    cluster_code: str,
    area_label: str | None,
    jobs: list[dict],
    vehicle: dict,
    cluster_status: str = "adjusted",
):
    centroid_latitude, centroid_longitude = _medoid_coordinate(jobs)
    normalized_jobs = list(jobs)
    return {
        "cluster_id": cluster_id,
        "cluster_code": _display_code(cluster_code),
        "area_label": area_label or _dominant_area_label(normalized_jobs),
        "vehicle_code": vehicle.get("vehicle_code"),
        "vehicle_capacity_bag": _vehicle_capacity(vehicle),
        "total_jobs": len(normalized_jobs),
        "total_bag_count": _calculate_total_bag_count(normalized_jobs),
        "estimated_capacity_usage": _cluster_capacity_usage(normalized_jobs, vehicle),
        "cluster_status": cluster_status,
        "avg_cluster_radius_km": _cluster_radius_km(normalized_jobs),
        "centroid_latitude": round(centroid_latitude, 6) if centroid_latitude else 0.0,
        "centroid_longitude": round(centroid_longitude, 6) if centroid_longitude else 0.0,
        "jobs": normalized_jobs,
    }


def _load_optimization_run_from_db(run_id: str):
    depot = _fetch_primary_depot()
    response = _execute_with_retry(
        lambda: (
            supabase_admin.table("optimization_runs")
            .select("*")
            .eq("run_code", run_id)
            .execute()
        )
    )
    run_record = (response.data or [None])[0]

    if not run_record:
        response = _execute_with_retry(
            lambda: (
                supabase_admin.table("optimization_runs")
                .select("*")
                .eq("id", run_id)
                .execute()
            )
        )
        run_record = (response.data or [None])[0]

    if not run_record:
        raise HTTPException(status_code=404, detail="Optimization run not found")

    db_run_id = run_record["id"]
    run_job_rows = (
        _execute_with_retry(
            lambda: (
                supabase_admin.table("optimization_run_jobs")
                .select("pickup_job_id")
                .eq("optimization_run_id", db_run_id)
                .execute()
            )
        ).data
        or []
    )
    selected_job_ids = [row["pickup_job_id"] for row in run_job_rows]
    jobs_by_id = _fetch_enriched_jobs_by_ids(selected_job_ids)
    selected_jobs = sorted(
        [jobs_by_id[job_id] for job_id in selected_job_ids if job_id in jobs_by_id],
        key=lambda item: item["job_code"],
    )

    cluster_rows = (
        _execute_with_retry(
            lambda: (
                supabase_admin.table("clusters")
                .select("*")
                .eq("optimization_run_id", db_run_id)
                .order("cluster_code")
                .execute()
            )
        ).data
        or []
    )
    route_rows = (
        _execute_with_retry(
            lambda: (
                supabase_admin.table("routes")
                .select("*")
                .eq("optimization_run_id", db_run_id)
                .order("route_code")
                .execute()
            )
        ).data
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
        "nn_fallback_routes": sum(1 for route in routes if route.get("routing_method") in {"nearest_neighbor_fallback", "nearest_neighbor_2opt_fallback", "nearest_neighbor_plus_hybrid_local_search"}),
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
        "queued_task": run_record.get("queued_task"),
        "worker_started_at": run_record.get("worker_started_at"),
        "worker_heartbeat_at": run_record.get("worker_heartbeat_at"),
        "depot": depot,
        "config_snapshot": run_record.get("config_snapshot_json") or {},
        "clustering_summary": clustering_summary,
        "optimization_summary": optimization_summary,
    }


def get_optimization_run(run_id: str):
    cached_run = _RUNS.get(run_id)

    try:
        hydrated_run = _load_optimization_run_from_db(run_id)
    except HTTPException:
        if cached_run:
            return deepcopy(cached_run)
        raise

    _RUNS[hydrated_run["run_id"]] = deepcopy(hydrated_run)
    return deepcopy(hydrated_run)


def get_latest_optimization_run_for_service_date(service_date: str):
    run_response = _execute_with_retry(
        lambda: (
            supabase_admin.table("optimization_runs")
            .select("id,run_code,service_date,run_status,started_at")
            .eq("service_date", service_date)
            .neq("run_status", "superseded")
            .neq("run_status", "cancelled")
            .order("started_at", desc=True)
            .limit(1)
            .execute()
        )
    )
    run_record = (run_response.data or [None])[0]

    if not run_record:
        return None

    return get_optimization_run(run_record["run_code"])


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

    stale_route_ids = [route["route_id"] for route in target_run.get("routes", []) if route.get("route_id") in _ROUTES]
    target_cluster["cluster_status"] = "adjusted"

    if action == "reassign_vehicle" and vehicle_code:
        vehicles = {vehicle["vehicle_code"]: vehicle for vehicle in _fetch_active_vehicles()}
        selected_vehicle = vehicles.get(vehicle_code)
        if not selected_vehicle:
            raise HTTPException(status_code=400, detail="Selected vehicle is not available")

        current_vehicle_code = target_cluster.get("vehicle_code")
        current_vehicle = vehicles.get(current_vehicle_code) if current_vehicle_code else None
        source_cluster = next(
            (
                item
                for item in target_run.get("clusters", [])
                if item.get("cluster_id") != cluster_id and item.get("vehicle_code") == vehicle_code
            ),
            None,
        )

        if source_cluster and current_vehicle_code != vehicle_code:
            if not current_vehicle:
                raise HTTPException(
                    status_code=400,
                    detail="Current vehicle is not available for cluster swap",
                )

            source_cluster["vehicle_code"] = current_vehicle_code
            source_cluster["vehicle_capacity_bag"] = _vehicle_capacity(current_vehicle)
            source_cluster["estimated_capacity_usage"] = _cluster_capacity_usage(
                source_cluster.get("jobs", []),
                current_vehicle,
            )
            source_cluster["cluster_status"] = "adjusted"
            (
                supabase_admin.table("clusters")
                .update(
                    {
                        "vehicle_id": current_vehicle["id"],
                        "estimated_capacity_usage": source_cluster["estimated_capacity_usage"],
                        "cluster_status": "adjusted",
                    }
                )
                .eq("id", source_cluster["cluster_id"])
                .execute()
            )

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
        current_vehicle_code = target_cluster.get("vehicle_code")
        vehicles = {vehicle["vehicle_code"]: vehicle for vehicle in _fetch_active_vehicles()}
        current_vehicle = vehicles.get(current_vehicle_code) if current_vehicle_code else None
        if not current_vehicle:
            raise HTTPException(
                status_code=400,
                detail="The current cluster vehicle is no longer active, so the cluster cannot be split yet",
            )

        jobs_a, jobs_b = _split_cluster_jobs(target_cluster.get("jobs", []))
        available_spare_vehicles = [
            vehicle
            for vehicle in vehicles.values()
            if vehicle.get("vehicle_code")
            and vehicle.get("vehicle_code") != current_vehicle_code
            and all(
                other_cluster.get("cluster_id") == cluster_id
                or other_cluster.get("vehicle_code") != vehicle.get("vehicle_code")
                for other_cluster in target_run.get("clusters", [])
            )
        ]
        if not available_spare_vehicles:
            raise HTTPException(
                status_code=400,
                detail="No spare active vehicle is available to create a split cluster. Reassign another cluster first or activate an additional vehicle.",
            )

        candidate_orientations = []
        for primary_jobs, secondary_jobs in ((jobs_a, jobs_b), (jobs_b, jobs_a)):
            spare_vehicle = _select_best_vehicle_for_jobs(secondary_jobs, available_spare_vehicles)
            current_usage = _cluster_capacity_usage(primary_jobs, current_vehicle)
            spare_usage = _cluster_capacity_usage(secondary_jobs, spare_vehicle)
            candidate_orientations.append(
                {
                    "primary_jobs": primary_jobs,
                    "secondary_jobs": secondary_jobs,
                    "spare_vehicle": spare_vehicle,
                    "sort_key": (
                        max(current_usage - 100, 0) + max(spare_usage - 100, 0),
                        max(current_usage, spare_usage),
                        abs(_calculate_total_bag_count(primary_jobs) - _calculate_total_bag_count(secondary_jobs)),
                    ),
                }
            )

        best_orientation = min(candidate_orientations, key=lambda item: item["sort_key"])
        label_a = split_label_a or f"{target_cluster.get('area_label') or 'Split'} A"
        label_b = split_label_b or f"{target_cluster.get('area_label') or 'Split'} B"
        updated_target_cluster = _build_cluster_summary(
            cluster_id=target_cluster["cluster_id"],
            cluster_code=target_cluster["cluster_code"],
            area_label=label_a,
            jobs=best_orientation["primary_jobs"],
            vehicle=current_vehicle,
        )
        secondary_centroid_latitude, secondary_centroid_longitude = _medoid_coordinate(
            best_orientation["secondary_jobs"]
        )
        existing_codes = []
        for cluster_item in target_run.get("clusters", []):
            cluster_code_text = _display_code(cluster_item.get("cluster_code"))
            if cluster_code_text.startswith("CL-"):
                try:
                    existing_codes.append(int(cluster_code_text.split("-", 1)[1]))
                except (IndexError, ValueError):
                    continue
        next_cluster_index = max(existing_codes or [0]) + 1
        new_persisted_cluster_code = f"{target_run['db_run_id']}::CL-{next_cluster_index:03d}"
        secondary_cluster_row = (
            supabase_admin.table("clusters")
            .insert(
                {
                    "optimization_run_id": target_run["db_run_id"],
                    "cluster_code": new_persisted_cluster_code,
                    "area_label": label_b,
                    "vehicle_id": best_orientation["spare_vehicle"]["id"],
                    "centroid_lat": round(secondary_centroid_latitude, 6) if secondary_centroid_latitude else 0.0,
                    "centroid_lng": round(secondary_centroid_longitude, 6) if secondary_centroid_longitude else 0.0,
                    "total_jobs": len(best_orientation["secondary_jobs"]),
                    "total_bag_count": _calculate_total_bag_count(best_orientation["secondary_jobs"]),
                    "estimated_capacity_usage": _cluster_capacity_usage(
                        best_orientation["secondary_jobs"],
                        best_orientation["spare_vehicle"],
                    ),
                    "cluster_status": "adjusted",
                }
            )
            .execute()
            .data[0]
        )
        created_cluster = _build_cluster_summary(
            cluster_id=secondary_cluster_row["id"],
            cluster_code=new_persisted_cluster_code,
            area_label=label_b,
            jobs=best_orientation["secondary_jobs"],
            vehicle=best_orientation["spare_vehicle"],
        )
        (
            supabase_admin.table("clusters")
            .update(
                {
                    "area_label": updated_target_cluster["area_label"],
                    "vehicle_id": current_vehicle["id"],
                    "centroid_lat": updated_target_cluster["centroid_latitude"],
                    "centroid_lng": updated_target_cluster["centroid_longitude"],
                    "total_jobs": updated_target_cluster["total_jobs"],
                    "total_bag_count": updated_target_cluster["total_bag_count"],
                    "estimated_capacity_usage": updated_target_cluster["estimated_capacity_usage"],
                    "cluster_status": "adjusted",
                }
            )
            .eq("id", cluster_id)
            .execute()
        )
        (
            supabase_admin.table("cluster_jobs")
            .delete()
            .eq("cluster_id", cluster_id)
            .execute()
        )
        _insert_rows_in_chunks(
            "cluster_jobs",
            [
                {
                    "cluster_id": cluster_id,
                    "pickup_job_id": job["id"],
                    "stop_sequence_before_ga": index,
                }
                for index, job in enumerate(updated_target_cluster["jobs"], start=1)
            ]
            + [
                {
                    "cluster_id": created_cluster["cluster_id"],
                    "pickup_job_id": job["id"],
                    "stop_sequence_before_ga": index,
                }
                for index, job in enumerate(created_cluster["jobs"], start=1)
            ],
        )

        clusters = []
        for cluster_item in target_run.get("clusters", []):
            if cluster_item.get("cluster_id") == cluster_id:
                clusters.append(updated_target_cluster)
            else:
                clusters.append(cluster_item)
        clusters.append(created_cluster)
        target_run["clusters"] = sorted(
            clusters,
            key=lambda item: item.get("cluster_code") or "",
        )
        target_run["total_clusters"] = len(target_run["clusters"])
        target_cluster = updated_target_cluster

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
                "total_clusters": target_run.get("total_clusters", len(target_run.get("clusters", []))),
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
            "total_clusters": target_run.get("total_clusters", len(target_run.get("clusters", []))),
            "reason": reason,
        },
    )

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
        route_detail = deepcopy(route)
        route_detail["operational_breakdown"] = build_route_operational_breakdown(
            route_detail.get("total_distance_km"),
            route_detail.get("estimated_duration_min"),
            route_detail.get("stops", []),
        )
        return route_detail

    response = _execute_with_retry(
        lambda: (
            supabase_admin.table("routes")
            .select("*")
            .eq("id", route_id)
            .execute()
        )
    )
    route_record = (response.data or [None])[0]
    if not route_record:
        response = _execute_with_retry(
            lambda: (
                supabase_admin.table("routes")
                .select("*")
                .eq("route_code", route_id)
                .execute()
            )
        )
        route_record = (response.data or [None])[0]

    if not route_record:
        raise HTTPException(status_code=404, detail="Route not found")

    cluster = None
    if route_record.get("cluster_id"):
        cluster_response = _execute_with_retry(
            lambda: (
                supabase_admin.table("clusters")
                .select("id,cluster_code,area_label")
                .eq("id", route_record["cluster_id"])
                .execute()
            )
        )
        cluster = (cluster_response.data or [None])[0]

    vehicle = None
    if route_record.get("vehicle_id"):
        vehicle_response = _execute_with_retry(
            lambda: (
                supabase_admin.table("vehicles")
                .select("id,vehicle_code")
                .eq("id", route_record["vehicle_id"])
                .execute()
            )
        )
        vehicle = (vehicle_response.data or [None])[0]

    driver = None
    if route_record.get("driver_id"):
        driver_response = _execute_with_retry(
            lambda: (
                supabase_admin.table("drivers")
                .select("id,driver_code,full_name")
                .eq("id", route_record["driver_id"])
                .execute()
            )
        )
        driver = (driver_response.data or [None])[0]

    run_record = None
    if route_record.get("optimization_run_id"):
        run_response = _execute_with_retry(
            lambda: (
                supabase_admin.table("optimization_runs")
                .select("id,run_code,service_date")
                .eq("id", route_record["optimization_run_id"])
                .execute()
            )
        )
        run_record = (run_response.data or [None])[0]

    depot = {"depot_code": "DPT-01", "latitude": 0.0, "longitude": 0.0}
    if route_record.get("depot_id"):
        depot_response = _execute_with_retry(
            lambda: (
                supabase_admin.table("depots")
                .select("id,depot_code,latitude,longitude")
                .eq("id", route_record["depot_id"])
                .execute()
            )
        )
        depot_row = (depot_response.data or [None])[0]
        if depot_row:
            depot = {
                "depot_code": depot_row.get("depot_code") or "DPT-01",
                "latitude": _safe_float(depot_row.get("latitude")),
                "longitude": _safe_float(depot_row.get("longitude")),
            }

    stop_rows = (
        _execute_with_retry(
            lambda: (
                supabase_admin.table("route_stops")
                .select("*")
                .eq("route_id", route_record["id"])
                .order("stop_order")
                .execute()
            )
        ).data
        or []
    )
    jobs_by_id = _fetch_enriched_jobs_by_ids([row["pickup_job_id"] for row in stop_rows])
    stops = []
    route_geometry = route_record.get("route_geometry_json") or {}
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
                "customer_name": job.get("customer_name"),
                "location": job.get("location", "-"),
                "latitude": job.get("latitude", 0.0),
                "longitude": job.get("longitude", 0.0),
                "house_number": job.get("house_number"),
                "customer_phone": job.get("customer_phone"),
                "address_note": job.get("address_note"),
                "waste_placement_instruction": job.get("waste_placement_instruction"),
                "pickup_point_photo_url": job.get("pickup_point_photo_url"),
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
    rendered_route_path = route_geometry.get("points") or route_path
    latest_location = None
    latest_location_rows = (
        _execute_with_retry(
            lambda: (
                supabase_admin.table("driver_locations")
                .select("latitude,longitude,heading,speed_kph,source,recorded_at,updated_at")
                .eq("route_id", route_record["id"])
                .order("recorded_at", desc=True)
                .limit(1)
                .execute()
            )
        ).data
        or []
    )
    if latest_location_rows:
        latest_location = latest_location_rows[0]

    return {
        "route_id": route_record["id"],
        "route_code": _display_code(route_record.get("route_code")),
        "run_code": run_record.get("run_code") if run_record else None,
        "service_date": str(run_record.get("service_date")) if run_record and run_record.get("service_date") else None,
        "cluster_code": _display_code(cluster.get("cluster_code")) if cluster else "-",
        "depot_code": depot["depot_code"],
        "depot": {
            "code": depot["depot_code"],
            "latitude": depot["latitude"],
            "longitude": depot["longitude"],
        },
        "vehicle_code": vehicle.get("vehicle_code") if vehicle else "-",
        "driver_code": driver.get("driver_code") if driver else None,
        "route_status": route_record.get("route_status") or "optimized",
        "total_distance_km": _safe_float(route_record.get("total_distance_km")),
        "estimated_duration_min": _safe_int(route_record.get("estimated_duration_min")),
        "estimated_fuel_l": _safe_float(route_record.get("estimated_fuel_l")),
        "stops": stops,
        "operational_breakdown": build_route_operational_breakdown(
            route_record.get("total_distance_km"),
            route_record.get("estimated_duration_min"),
            stops,
        ),
        "routing_method": "ga",
        "route_path": rendered_route_path,
        "route_geometry": route_geometry,
        "route_geometry_source": route_record.get("route_geometry_source") or route_geometry.get("source") or "mock_straight_line",
        "optimization_evidence": route_geometry.get("optimization_evidence"),
        "route_navigation_url": route_record.get("route_navigation_url"),
        "tracking": {
            "latest_location": latest_location,
        },
    }

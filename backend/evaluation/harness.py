"""In-memory evaluation of the clustering + routing pipeline.

The production algorithms are called directly, so the numbers reported here are
produced by the same code that serves live optimization runs. No optimization
run, cluster, route, or job status is persisted.
"""

import random
import statistics
import time
from copy import deepcopy

from app.services.optimization.algorithms import (
    _mutate_sequence,
    _ordered_crossover,
    _route_cost_for_sequence,
    _tournament_selection,
    run_ga_routing,
    run_kmeans_clustering,
)
from app.services.optimization.balance_ga import ASSIGNMENT_GA_ENABLED, refine_clusters_for_balance
from app.services.optimization.common import _vehicle_capacity
from app.services.optimization.constants import (
    GA_ELITISM_COUNT,
    GA_EARLY_STOPPING_PATIENCE,
    GA_GENERATIONS,
    GA_MUTATION_RATE,
    GA_POPULATION_SIZE,
)
from app.services.route_runtime import build_travel_matrices


def _input_order_cost(routing: dict, matrix_key: str) -> float:
    # Baseline representing the operator's original job order, i.e. visiting
    # pickups in the sequence they were submitted with no optimization at all.
    matrix = routing.get(matrix_key) or []
    job_sequence = routing.get("job_sequence") or []
    if len(matrix) < 2 or not job_sequence:
        return 0.0

    return _route_cost_for_sequence(sorted(job_sequence), matrix)


def _run_plain_ga(objective_matrix: list[list[float]], job_count: int, seed_value: str) -> list[int]:
    """Ablation only — NOT the production algorithm.

    Mirrors the GA loop in `run_ga_routing` using the same operators and the same
    constants, but starts from a random population instead of a nearest-neighbour
    solution and skips the 2-opt local search. Its purpose is to isolate what the
    nearest-neighbour seeding and 2-opt refinement contribute to the hybrid design.
    """
    randomizer = random.Random(f"plain-{seed_value}")

    def cost(sequence: list[int]) -> float:
        return _route_cost_for_sequence(sequence, objective_matrix)

    population = []
    while len(population) < GA_POPULATION_SIZE:
        candidate = list(range(job_count))
        randomizer.shuffle(candidate)
        population.append(candidate)

    best_sequence = min(population, key=cost)
    best_cost = cost(best_sequence)
    stagnant_generations = 0

    for _ in range(GA_GENERATIONS):
        ranked_population = sorted(population, key=cost)
        next_population = [sequence[:] for sequence in ranked_population[:GA_ELITISM_COUNT]]

        while len(next_population) < GA_POPULATION_SIZE:
            parent_a = _tournament_selection(ranked_population, objective_matrix, randomizer)
            parent_b = _tournament_selection(ranked_population, objective_matrix, randomizer)
            child = _ordered_crossover(parent_a, parent_b, randomizer)
            child = _mutate_sequence(child, GA_MUTATION_RATE, randomizer)
            next_population.append(child)

        population = next_population
        generation_best = min(population, key=cost)
        generation_best_cost = cost(generation_best)

        if generation_best_cost < best_cost:
            best_sequence = generation_best[:]
            best_cost = generation_best_cost
            stagnant_generations = 0
        else:
            stagnant_generations += 1

        if stagnant_generations >= GA_EARLY_STOPPING_PATIENCE:
            break

    return best_sequence


def evaluate_plain_ga(clusters: list[dict], depot: dict, run_id: str) -> dict:
    total_duration = 0.0
    total_distance = 0.0

    for index, cluster in enumerate(clusters, start=1):
        coordinate_jobs = [job for job in cluster["jobs"] if job.get("has_coordinates")]
        if not coordinate_jobs:
            continue

        matrices = build_travel_matrices(depot, coordinate_jobs)
        distance_matrix = matrices.get("distance_matrix") or []
        duration_matrix = matrices.get("duration_matrix") or []
        objective_matrix = matrices.get("objective_matrix") or distance_matrix
        if len(objective_matrix) < 2:
            continue

        # A single-stop cluster has only one possible ordering, so it is counted
        # as-is rather than being skipped, keeping the totals comparable.
        sequence = (
            [0]
            if len(coordinate_jobs) == 1
            else _run_plain_ga(objective_matrix, len(coordinate_jobs), f"{run_id}-CL-{index:03d}")
        )
        total_distance += _route_cost_for_sequence(sequence, distance_matrix)
        total_duration += _route_cost_for_sequence(sequence, duration_matrix)

    return {"duration_min": total_duration, "distance_km": total_distance}


def evaluate_without_clustering(jobs: list[dict], vehicles: list[dict], depot: dict) -> dict:
    """Algorithmic baseline: split the job list into equal contiguous blocks, one
    per vehicle, with no geographic grouping and no capacity awareness. Visits
    follow the submitted order. This isolates what the clustering stage adds."""
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]
    if not coordinate_jobs or not vehicles:
        return {"duration_min": 0.0, "distance_km": 0.0, "capacity_violations": 0}

    vehicle_count = min(len(vehicles), len(coordinate_jobs))
    block_size = -(-len(coordinate_jobs) // vehicle_count)
    blocks = [coordinate_jobs[start : start + block_size] for start in range(0, len(coordinate_jobs), block_size)]

    total_duration = 0.0
    total_distance = 0.0
    capacity_violations = 0

    for index, block in enumerate(blocks):
        matrices = build_travel_matrices(depot, block)
        distance_matrix = matrices.get("distance_matrix") or []
        duration_matrix = matrices.get("duration_matrix") or []
        sequence = list(range(len(block)))

        if len(distance_matrix) > 1:
            total_distance += _route_cost_for_sequence(sequence, distance_matrix)
        if len(duration_matrix) > 1:
            total_duration += _route_cost_for_sequence(sequence, duration_matrix)

        bags = sum(job.get("estimated_bag_count") or 0 for job in block)
        capacity = _vehicle_capacity(vehicles[min(index, len(vehicles) - 1)])
        if capacity and bags > capacity:
            capacity_violations += 1

    return {
        "duration_min": total_duration,
        "distance_km": total_distance,
        "capacity_violations": capacity_violations,
    }


def evaluate_clusters(clusters: list[dict], total_jobs: int) -> dict:
    if not clusters:
        return {}

    utilizations = [cluster["estimated_capacity_usage"] for cluster in clusters]
    bag_counts = [cluster["total_bag_count"] for cluster in clusters]
    job_counts = [cluster["total_jobs"] for cluster in clusters]
    radii = [cluster["avg_cluster_radius_km"] for cluster in clusters]
    assigned_jobs = sum(job_counts)

    return {
        "clusters": len(clusters),
        "jobs_assigned": assigned_jobs,
        "assignment_coverage_pct": round(assigned_jobs / total_jobs * 100, 2) if total_jobs else 0.0,
        "capacity_violations": sum(1 for usage in utilizations if usage > 100),
        "capacity_utilization_avg_pct": round(statistics.fmean(utilizations), 2),
        "capacity_utilization_min_pct": round(min(utilizations), 2),
        "capacity_utilization_max_pct": round(max(utilizations), 2),
        "load_balance_bag_std": round(statistics.pstdev(bag_counts), 2) if len(bag_counts) > 1 else 0.0,
        "load_balance_job_std": round(statistics.pstdev(job_counts), 2) if len(job_counts) > 1 else 0.0,
        "cluster_radius_avg_km": round(statistics.fmean(radii), 3),
    }


def evaluate_date(
    service_date: str,
    seed: int,
    jobs: list[dict],
    vehicles: list[dict],
    depot: dict,
    unclustered: dict | None = None,
) -> dict:
    run_id = f"EVAL-{service_date}-S{seed:02d}"
    started_at = time.perf_counter()

    clusters = run_kmeans_clustering(jobs=deepcopy(jobs), vehicles=vehicles, run_id=run_id)
    # Mirrors production: the assignment GA stage applies only when the same
    # ASSIGNMENT_GA_ENABLED flag that gates the live pipeline is on.
    clusters = refine_clusters_for_balance(clusters, run_id, vehicles)
    clustering_elapsed = time.perf_counter() - started_at

    selected_distance = 0.0
    nn_distance = 0.0
    input_order_distance = 0.0
    selected_duration = 0.0
    nn_duration = 0.0
    input_order_duration = 0.0
    ga_selected_routes = 0
    nn_fallback_routes = 0
    trivial_routes = 0
    matrix_sources = set()
    objective_metrics = set()

    for index, cluster in enumerate(clusters, start=1):
        routing = run_ga_routing(
            cluster_jobs=cluster["jobs"],
            depot=depot,
            seed_value=f"{run_id}-CL-{index:03d}",
        )

        route_distance = routing.get("total_distance_km") or 0.0
        route_duration = routing.get("total_duration_min") or 0.0
        selected_method = routing.get("selected_method")

        # Single-stop clusters return early without baseline fields. Such a route
        # has only one possible ordering, so every scenario costs the same.
        is_trivial = selected_method is None
        route_nn_distance = route_distance if is_trivial else (routing.get("nn_distance_km") or 0.0)
        route_nn_duration = route_duration if is_trivial else (routing.get("nn_duration_min") or 0.0)
        route_input_distance = route_distance if is_trivial else _input_order_cost(routing, "distance_matrix")
        route_input_duration = route_duration if is_trivial else _input_order_cost(routing, "duration_matrix")

        selected_distance += route_distance
        nn_distance += route_nn_distance
        input_order_distance += route_input_distance

        selected_duration += route_duration
        nn_duration += route_nn_duration
        input_order_duration += route_input_duration

        matrix_sources.add(routing.get("travel_matrix_source") or "haversine")
        objective_metrics.add(routing.get("objective_metric") or "distance_km")

        if is_trivial:
            trivial_routes += 1
        elif selected_method in {"ga_plus_2opt", "ga_plus_hybrid_local_search"}:
            ga_selected_routes += 1
        else:
            nn_fallback_routes += 1

    elapsed = time.perf_counter() - started_at
    total_jobs = len(jobs)
    # Deterministic, so callers evaluating several seeds should compute it once.
    unclustered = unclustered or evaluate_without_clustering(jobs, vehicles, depot)
    plain_ga = evaluate_plain_ga(clusters, depot, run_id)

    result = {
        "service_date": service_date,
        "seed": seed,
        "total_jobs": total_jobs,
        "total_bags": sum(job.get("estimated_bag_count") or 0 for job in jobs),
        "vehicles": len(vehicles),
        **evaluate_clusters(clusters, total_jobs),
        "distance_plain_ga_km": round(plain_ga["distance_km"], 3),
        "duration_plain_ga_min": round(plain_ga["duration_min"], 2),
        "distance_no_clustering_km": round(unclustered["distance_km"], 3),
        "duration_no_clustering_min": round(unclustered["duration_min"], 2),
        "capacity_violations_no_clustering": unclustered["capacity_violations"],
        "distance_input_order_km": round(input_order_distance, 3),
        "distance_nearest_neighbor_km": round(nn_distance, 3),
        "distance_selected_km": round(selected_distance, 3),
        "duration_input_order_min": round(input_order_duration, 2),
        "duration_nearest_neighbor_min": round(nn_duration, 2),
        "duration_selected_min": round(selected_duration, 2),
        "ga_selected_routes": ga_selected_routes,
        "nn_fallback_routes": nn_fallback_routes,
        "trivial_routes": trivial_routes,
        "travel_matrix_source": "+".join(sorted(matrix_sources)) if matrix_sources else "none",
        "objective_metric": "+".join(sorted(objective_metrics)) if objective_metrics else "distance_km",
        "assignment_ga_enabled": ASSIGNMENT_GA_ENABLED,
        "clustering_seconds": round(clustering_elapsed, 3),
        "total_seconds": round(elapsed, 3),
    }

    def _improvement(baseline: float, optimized: float) -> float:
        return round((baseline - optimized) / baseline * 100, 2) if baseline else 0.0

    result["duration_improvement_vs_no_clustering_pct"] = _improvement(unclustered["duration_min"], selected_duration)
    result["hybrid_gain_vs_plain_ga_pct"] = _improvement(plain_ga["duration_min"], selected_duration)
    result["clustering_contribution_pct"] = _improvement(unclustered["duration_min"], input_order_duration)
    result["distance_improvement_vs_input_order_pct"] = _improvement(input_order_distance, selected_distance)
    result["distance_improvement_vs_nearest_neighbor_pct"] = _improvement(nn_distance, selected_distance)
    result["duration_improvement_vs_input_order_pct"] = _improvement(input_order_duration, selected_duration)
    result["duration_improvement_vs_nearest_neighbor_pct"] = _improvement(nn_duration, selected_duration)

    return result

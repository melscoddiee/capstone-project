from __future__ import annotations

import math
import random

from app.services.optimization.common import (
    _average_coordinate,
    _calculate_total_bag_count,
    _capacity_overload,
    _cluster_capacity_usage,
    _cluster_max_distance_km,
    _cluster_radius_km,
    _dominant_area_label,
    _haversine_distance_km,
    _safe_int,
    _vehicle_capacity,
)
from app.services.optimization.constants import (
    AVERAGE_SPEED_KMPH,
    GA_EARLY_STOPPING_PATIENCE,
    GA_ELITISM_COUNT,
    GA_GENERATIONS,
    GA_MUTATION_RATE,
    GA_POPULATION_SIZE,
    GA_TOURNAMENT_SIZE,
    GA_TWO_OPT_MAX_PASSES,
    KMEANS_MAX_ITERATIONS,
    MAX_CENTROID_CROSSOVER_MULTIPLIER,
    MAX_CLUSTER_MERGE_DISTANCE_KM,
    MAX_RADIUS_GROWTH_MULTIPLIER,
    MAX_TARGET_DISTANCE_MULTIPLIER,
    MIN_CLUSTER_JOBS,
    MIN_TARGET_CLUSTER_RADIUS_KM,
    OUTLIER_IMPROVEMENT_RATIO,
    OUTLIER_MIN_DISTANCE_KM,
    OUTLIER_RADIUS_MULTIPLIER,
    OVERSIZED_CLUSTER_FACTOR,
    STOP_SERVICE_MINUTES,
    UNDERSIZED_CLUSTER_FACTOR,
)
from app.services.route_runtime import build_travel_matrices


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


def _target_cluster_distance_limit_km(cluster: dict) -> float:
    return max(MIN_TARGET_CLUSTER_RADIUS_KM, _cluster_max_distance_km(cluster["jobs"]) * MAX_TARGET_DISTANCE_MULTIPLIER)


def _would_break_geographic_guardrails(job: dict, source_cluster: dict, target_cluster: dict) -> bool:
    if not job.get("has_coordinates"):
        return False

    source_distance = _cluster_distance_score(job, source_cluster)
    target_distance = _cluster_distance_score(job, target_cluster)
    target_limit = _target_cluster_distance_limit_km(target_cluster)
    if target_distance > target_limit:
        return True

    if source_distance > 0 and target_distance > source_distance * MAX_CENTROID_CROSSOVER_MULTIPLIER:
        return True

    simulated_jobs = target_cluster["jobs"] + [job]
    current_radius = _cluster_radius_km(target_cluster["jobs"])
    next_radius = _cluster_radius_km(simulated_jobs)
    allowed_radius = max(MIN_TARGET_CLUSTER_RADIUS_KM, current_radius * MAX_RADIUS_GROWTH_MULTIPLIER)
    return next_radius > allowed_radius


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
                    if _would_break_geographic_guardrails(job, source_cluster, target_cluster):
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
            candidate_targets = [
                cluster for cluster in clusters
                if cluster["cluster_id"] != source_cluster["cluster_id"]
                and (
                    _haversine_distance_km(
                        source_cluster["centroid"][0],
                        source_cluster["centroid"][1],
                        cluster["centroid"][0],
                        cluster["centroid"][1],
                    ) <= MAX_CLUSTER_MERGE_DISTANCE_KM
                    or cluster["area_label"] == source_cluster["area_label"]
                )
            ]
            if not candidate_targets:
                continue

            best_target = min(
                candidate_targets,
                key=lambda target_cluster: (
                    0 if target_cluster["area_label"] == source_cluster["area_label"] else 1,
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
                    if _would_break_geographic_guardrails(job, source_cluster, target_cluster):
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


def _reassign_cluster_outliers(clusters: list[dict]) -> int:
    moved_count = 0

    for _ in range(3):
        moved_in_pass = False
        for source_cluster in clusters:
            source_jobs = [job for job in source_cluster["jobs"] if job.get("has_coordinates")]
            if not source_jobs:
                continue

            current_radius = _cluster_radius_km(source_cluster["jobs"])
            for job in sorted(source_jobs, key=lambda item: _cluster_distance_score(item, source_cluster), reverse=True):
                own_distance = _cluster_distance_score(job, source_cluster)
                if own_distance <= max(OUTLIER_MIN_DISTANCE_KM, current_radius * OUTLIER_RADIUS_MULTIPLIER):
                    continue

                best_target = None
                best_distance = None
                for target_cluster in clusters:
                    if target_cluster["cluster_id"] == source_cluster["cluster_id"]:
                        continue
                    if _would_break_geographic_guardrails(job, source_cluster, target_cluster):
                        continue

                    target_distance = _cluster_distance_score(job, target_cluster)
                    if target_distance >= own_distance * OUTLIER_IMPROVEMENT_RATIO:
                        continue

                    score = (
                        0 if target_cluster["area_label"] == (job.get("service_area") or "Unassigned Area") else 1,
                        target_distance,
                        len(target_cluster["jobs"]),
                    )
                    if best_distance is None or score < best_distance:
                        best_distance = score
                        best_target = target_cluster

                if not best_target:
                    continue

                source_cluster["jobs"].remove(job)
                best_target["jobs"].append(job)
                source_cluster["centroid"] = _average_coordinate(source_cluster["jobs"])
                best_target["centroid"] = _average_coordinate(best_target["jobs"])
                source_cluster["area_label"] = _dominant_area_label(source_cluster["jobs"])
                best_target["area_label"] = _dominant_area_label(best_target["jobs"])
                moved_count += 1
                moved_in_pass = True
                break

        if not moved_in_pass:
            break

    return moved_count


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
    _reassign_cluster_outliers(cluster_shells)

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


def _build_haversine_distance_matrix(depot: dict, jobs: list[dict]):
    # NOTE:
    # This legacy straight-line matrix is intentionally preserved as a fallback
    # and debugging baseline. The primary optimization path can now use OSRM
    # road-network costs, but we do not remove the haversine path yet.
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


def _route_cost_for_sequence(sequence: list[int], objective_matrix: list[list[float]]) -> float:
    if not sequence:
        return 0.0

    total_distance = objective_matrix[0][sequence[0] + 1]
    for index in range(len(sequence) - 1):
        total_distance += objective_matrix[sequence[index] + 1][sequence[index + 1] + 1]
    total_distance += objective_matrix[sequence[-1] + 1][0]
    return total_distance


def _nearest_neighbor_sequence(objective_matrix: list[list[float]], job_count: int) -> list[int]:
    if job_count <= 1:
        return list(range(job_count))

    remaining = set(range(job_count))
    current = 0
    sequence = []

    while remaining:
        next_job = min(remaining, key=lambda item: objective_matrix[current][item + 1])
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


def _tournament_selection(population: list[list[int]], objective_matrix: list[list[float]], randomizer: random.Random):
    competitors = randomizer.sample(population, min(GA_TOURNAMENT_SIZE, len(population)))
    return min(competitors, key=lambda sequence: _route_cost_for_sequence(sequence, objective_matrix))


def _two_opt_improve_sequence(sequence: list[int], objective_matrix: list[list[float]]):
    if len(sequence) < 4:
        return sequence[:], _route_cost_for_sequence(sequence, objective_matrix)

    best_sequence = sequence[:]
    best_cost = _route_cost_for_sequence(best_sequence, objective_matrix)

    for _ in range(GA_TWO_OPT_MAX_PASSES):
        improved = False
        for start in range(len(best_sequence) - 2):
            for end in range(start + 2, len(best_sequence)):
                candidate = (
                    best_sequence[:start]
                    + list(reversed(best_sequence[start : end + 1]))
                    + best_sequence[end + 1 :]
                )
                candidate_cost = _route_cost_for_sequence(candidate, objective_matrix)
                if candidate_cost + 1e-9 < best_cost:
                    best_sequence = candidate
                    best_cost = candidate_cost
                    improved = True
                    break
            if improved:
                break
        if not improved:
            break

    return best_sequence, best_cost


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

    travel_matrices = build_travel_matrices(depot, coordinate_jobs)
    distance_matrix = travel_matrices.get("distance_matrix") or _build_haversine_distance_matrix(depot, coordinate_jobs)
    duration_matrix = travel_matrices.get("duration_matrix") or [
        [((cell / AVERAGE_SPEED_KMPH) * 60) if cell else 0.0 for cell in row]
        for row in distance_matrix
    ]
    objective_matrix = travel_matrices.get("objective_matrix") or distance_matrix
    job_count = len(coordinate_jobs)

    if job_count == 1:
        ordered_jobs = coordinate_jobs + non_coordinate_jobs
        total_distance = distance_matrix[0][1] * 2
        return {
            "ordered_jobs": ordered_jobs,
            "total_distance_km": total_distance,
            "distance_matrix": distance_matrix,
            "duration_matrix": duration_matrix,
            "job_sequence": [0],
            "travel_matrix_source": travel_matrices.get("source", "haversine"),
            "objective_metric": travel_matrices.get("objective", "distance_km"),
            "coordinate_index_by_job_id": {coordinate_jobs[0]["id"]: 1},
            "total_duration_min": duration_matrix[0][1] * 2,
        }

    randomizer = random.Random(seed_value)
    base_sequence = _nearest_neighbor_sequence(objective_matrix, job_count)
    base_sequence, nn_cost = _two_opt_improve_sequence(base_sequence, objective_matrix)
    population = [base_sequence]

    while len(population) < GA_POPULATION_SIZE:
        candidate = base_sequence[:]
        randomizer.shuffle(candidate)
        population.append(candidate)

    best_sequence = min(population, key=lambda sequence: _route_cost_for_sequence(sequence, objective_matrix))
    best_cost = _route_cost_for_sequence(best_sequence, objective_matrix)
    stagnant_generations = 0

    for _ in range(GA_GENERATIONS):
        ranked_population = sorted(population, key=lambda sequence: _route_cost_for_sequence(sequence, objective_matrix))
        next_population = [sequence[:] for sequence in ranked_population[:GA_ELITISM_COUNT]]

        while len(next_population) < GA_POPULATION_SIZE:
            parent_a = _tournament_selection(ranked_population, objective_matrix, randomizer)
            parent_b = _tournament_selection(ranked_population, objective_matrix, randomizer)
            child = _ordered_crossover(parent_a, parent_b, randomizer)
            child = _mutate_sequence(child, GA_MUTATION_RATE, randomizer)
            next_population.append(child)

        population = next_population
        generation_best = min(population, key=lambda sequence: _route_cost_for_sequence(sequence, objective_matrix))
        generation_best_cost = _route_cost_for_sequence(generation_best, objective_matrix)
        if generation_best_cost < best_cost:
            best_sequence = generation_best[:]
            best_cost = generation_best_cost
            stagnant_generations = 0
        else:
            stagnant_generations += 1

        if stagnant_generations >= GA_EARLY_STOPPING_PATIENCE:
            break

    best_sequence, best_cost = _two_opt_improve_sequence(best_sequence, objective_matrix)
    ga_sequence = best_sequence[:]
    ga_cost = best_cost

    selected_method = "ga_plus_2opt"
    if nn_cost + 1e-9 < best_cost:
        best_sequence = base_sequence[:]
        best_cost = nn_cost
        selected_method = "nearest_neighbor_2opt_fallback"

    ordered_coordinate_jobs = [coordinate_jobs[index] for index in best_sequence]
    ordered_jobs = ordered_coordinate_jobs + sorted(non_coordinate_jobs, key=lambda item: item["job_code"])
    route_distance_km = _route_cost_for_sequence(best_sequence, distance_matrix)
    route_duration_min = _route_cost_for_sequence(best_sequence, duration_matrix)

    if non_coordinate_jobs:
        route_distance_km += len(non_coordinate_jobs) * 1.5
        route_duration_min += len(non_coordinate_jobs) * STOP_SERVICE_MINUTES

    return {
        "ordered_jobs": ordered_jobs,
        "total_distance_km": route_distance_km,
        "total_duration_min": route_duration_min,
        "distance_matrix": distance_matrix,
        "duration_matrix": duration_matrix,
        "job_sequence": best_sequence,
        "selected_method": selected_method,
        "selected_objective_cost": best_cost,
        "nn_objective_cost": nn_cost,
        "ga_objective_cost": ga_cost,
        "nn_distance_km": _route_cost_for_sequence(base_sequence, distance_matrix),
        "nn_duration_min": _route_cost_for_sequence(base_sequence, duration_matrix),
        "ga_distance_km": _route_cost_for_sequence(ga_sequence, distance_matrix),
        "ga_duration_min": _route_cost_for_sequence(ga_sequence, duration_matrix),
        "travel_matrix_source": travel_matrices.get("source", "haversine"),
        "objective_metric": travel_matrices.get("objective", "distance_km"),
        "coordinate_index_by_job_id": {
            coordinate_jobs[index]["id"]: index + 1 for index in range(len(coordinate_jobs))
        },
    }

"""Assignment-level GA with a multi-criteria fitness (duration + load balance).

Refines the K-Means job-to-route assignment by moving jobs BETWEEN routes —
something the per-route GA in `run_ga_routing` structurally cannot do, since
reordering stops never changes what a vehicle carries. Fitness (minimised):

    fitness = estimated_total_duration_min + lambda * pstdev(bags per route)

Duration is estimated with the production NN + 2-opt heuristics over one global
travel matrix (depot + every coordinate job), sliced per route; the full hybrid
routing still runs afterwards on the final assignment. Vehicle capacity is a
hard constraint handled by repair, and routes never become empty. The
population is seeded with the K-Means assignment under elitism, so the result
can never have a worse fitness than the assignment it started from — the same
defensive design as the routing hybrid.

Feature flag: ASSIGNMENT_GA_ENABLED (default off) with ASSIGNMENT_GA_LAMBDA
(default 2.0, chosen at the knee of the duration-vs-balance trade-off measured
by evaluation/run_balance_eval.py). With the flag off the pipeline behaves
exactly as before.

The trade-off evaluation lives in evaluation/run_balance_eval.py and reuses
`run_assignment_ga` directly, so evaluated numbers come from this exact code.
"""

import os
import random
import statistics

from app.services.optimization.algorithms import (
    _nearest_neighbor_sequence,
    _route_cost_for_sequence,
    _two_opt_improve_sequence,
)
from app.services.optimization.common import (
    _average_coordinate,
    _calculate_total_bag_count,
    _cluster_radius_km,
    _dominant_area_label,
    _fetch_primary_depot,
)
from app.services.route_runtime import build_travel_matrices

ASSIGNMENT_GA_ENABLED = os.getenv("ASSIGNMENT_GA_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
ASSIGNMENT_GA_LAMBDA = float(os.getenv("ASSIGNMENT_GA_LAMBDA", "2.0"))

BALANCE_GA_POPULATION_SIZE = 36
BALANCE_GA_GENERATIONS = 80
BALANCE_GA_ELITISM_COUNT = 4
BALANCE_GA_TOURNAMENT_SIZE = 4
BALANCE_GA_EARLY_STOPPING_PATIENCE = 20
BALANCE_GA_RELOCATE_RATE = 0.7  # remaining mutations are swaps
BALANCE_GA_SEED_MUTATIONS = 3  # relocations applied to seed copies at init


def _job_bags(job: dict) -> int:
    return job.get("estimated_bag_count") or 0


class _RouteCostEstimator:
    """NN + 2-opt duration estimate for a set of jobs, on a slice of the global
    duration matrix. Costs are cached by job-index set: the GA re-evaluates the
    same unchanged routes constantly, and a route's cost does not depend on
    lambda or seed, so the cache can be shared across a whole evaluation run."""

    def __init__(self, duration_matrix: list[list[float]], cache: dict | None = None):
        self.duration_matrix = duration_matrix
        self.cache = cache if cache is not None else {}

    def route_duration(self, matrix_indices: tuple[int, ...]) -> float:
        if not matrix_indices:
            return 0.0

        key = tuple(sorted(matrix_indices))
        cached = self.cache.get(key)
        if cached is not None:
            return cached

        locations = [0, *key]
        local = [[self.duration_matrix[a][b] for b in locations] for a in locations]
        sequence = _nearest_neighbor_sequence(local, len(key))
        sequence, cost = _two_opt_improve_sequence(sequence, local)
        if len(sequence) == 1:
            cost = local[0][1] * 2

        self.cache[key] = cost
        return cost


class _AssignmentProblem:
    def __init__(self, clusters: list[dict], estimator: _RouteCostEstimator, lambda_balance: float):
        self.estimator = estimator
        self.lambda_balance = lambda_balance
        self.route_count = len(clusters)
        self.capacities = [cluster["vehicle_capacity_bag"] or 0 for cluster in clusters]

        # Movable = has coordinates (its matrix index was assigned by the caller).
        # Fixed bags/jobs stay with their original route.
        self.movable_jobs = []
        self.seed_assignment = []
        self.fixed_bags = [0] * self.route_count
        self.fixed_jobs = [0] * self.route_count
        for route_index, cluster in enumerate(clusters):
            for job in cluster["jobs"]:
                if job.get("has_coordinates"):
                    self.movable_jobs.append(job)
                    self.seed_assignment.append(route_index)
                else:
                    self.fixed_bags[route_index] += _job_bags(job)
                    self.fixed_jobs[route_index] += 1
        self.movable_bags = [_job_bags(job) for job in self.movable_jobs]

    def route_loads(self, assignment: list[int]) -> list[int]:
        loads = list(self.fixed_bags)
        for job_index, route_index in enumerate(assignment):
            loads[route_index] += self.movable_bags[job_index]
        return loads

    def route_job_counts(self, assignment: list[int]) -> list[int]:
        counts = list(self.fixed_jobs)
        for route_index in assignment:
            counts[route_index] += 1
        return counts

    def fitness(self, assignment: list[int]) -> float:
        by_route = [[] for _ in range(self.route_count)]
        for job_index, route_index in enumerate(assignment):
            by_route[route_index].append(self.movable_jobs[job_index]["matrix_index"])

        duration = sum(self.estimator.route_duration(tuple(indices)) for indices in by_route)
        balance = statistics.pstdev(self.route_loads(assignment)) if self.route_count > 1 else 0.0
        return duration + self.lambda_balance * balance

    def _can_leave(self, assignment: list[int], route_index: int) -> bool:
        return self.route_job_counts(assignment)[route_index] > 1

    def _fits(self, loads: list[int], route_index: int, extra_bags: int) -> bool:
        capacity = self.capacities[route_index]
        return not capacity or loads[route_index] + extra_bags <= capacity

    def repair(self, assignment: list[int], randomizer: random.Random) -> list[int]:
        repaired = assignment[:]

        counts = self.route_job_counts(repaired)
        for route_index in range(self.route_count):
            while counts[route_index] == 0:
                donor = max(range(self.route_count), key=lambda r: counts[r])
                candidates = [j for j, r in enumerate(repaired) if r == donor]
                job_index = randomizer.choice(candidates)
                repaired[job_index] = route_index
                counts = self.route_job_counts(repaired)

        loads = self.route_loads(repaired)
        for route_index in range(self.route_count):
            capacity = self.capacities[route_index]
            if not capacity:
                continue
            attempts = 0
            while loads[route_index] > capacity and attempts < 50:
                attempts += 1
                candidates = [j for j, r in enumerate(repaired) if r == route_index]
                if len(candidates) <= 1:
                    break
                job_index = randomizer.choice(candidates)
                bags = self.movable_bags[job_index]
                targets = [
                    r for r in range(self.route_count)
                    if r != route_index and self._fits(loads, r, bags)
                ]
                if not targets:
                    break
                target = min(targets, key=lambda r: loads[r])
                repaired[job_index] = target
                loads[route_index] -= bags
                loads[target] += bags

        return repaired

    def mutate(self, assignment: list[int], randomizer: random.Random) -> list[int]:
        mutated = assignment[:]
        if not mutated or self.route_count < 2:
            return mutated

        if randomizer.random() < BALANCE_GA_RELOCATE_RATE:
            job_index = randomizer.randrange(len(mutated))
            source = mutated[job_index]
            if self._can_leave(mutated, source):
                loads = self.route_loads(mutated)
                bags = self.movable_bags[job_index]
                targets = [
                    r for r in range(self.route_count)
                    if r != source and self._fits(loads, r, bags)
                ]
                if targets:
                    mutated[job_index] = randomizer.choice(targets)
        else:
            job_a, job_b = randomizer.sample(range(len(mutated)), 2)
            if mutated[job_a] != mutated[job_b]:
                loads = self.route_loads(mutated)
                bags_a, bags_b = self.movable_bags[job_a], self.movable_bags[job_b]
                route_a, route_b = mutated[job_a], mutated[job_b]
                if self._fits(loads, route_b, bags_a - bags_b) and self._fits(loads, route_a, bags_b - bags_a):
                    mutated[job_a], mutated[job_b] = route_b, route_a

        return mutated

    def crossover(self, parent_a: list[int], parent_b: list[int], randomizer: random.Random) -> list[int]:
        child = [
            parent_a[index] if randomizer.random() < 0.5 else parent_b[index]
            for index in range(len(parent_a))
        ]
        return self.repair(child, randomizer)


def run_assignment_ga(
    clusters: list[dict],
    duration_matrix: list[list[float]],
    lambda_balance: float,
    seed_value: str,
    cost_cache: dict | None = None,
) -> dict:
    """Refine the K-Means job-to-route assignment with a multi-criteria GA.

    `clusters` must be the run_kmeans_clustering output, with every coordinate
    job carrying a `matrix_index` key pointing at its row/column in
    `duration_matrix` (0 is the depot). Returns the refined assignment as job
    lists per route plus bookkeeping stats; the caller re-routes them with the
    production hybrid for final numbers.
    """
    estimator = _RouteCostEstimator(duration_matrix, cost_cache)
    problem = _AssignmentProblem(clusters, estimator, lambda_balance)
    randomizer = random.Random(f"balance-{seed_value}")

    seed = problem.seed_assignment[:]
    if not seed or problem.route_count < 2:
        return {
            "route_jobs": [list(cluster["jobs"]) for cluster in clusters],
            "moved_jobs": 0,
            "generations_run": 0,
            "seed_fitness": problem.fitness(seed) if seed else 0.0,
            "best_fitness": problem.fitness(seed) if seed else 0.0,
        }

    population = [seed[:]]
    while len(population) < BALANCE_GA_POPULATION_SIZE:
        candidate = seed[:]
        for _ in range(randomizer.randint(1, BALANCE_GA_SEED_MUTATIONS)):
            candidate = problem.mutate(candidate, randomizer)
        population.append(candidate)

    def tournament(ranked: list[list[int]]) -> list[int]:
        competitors = randomizer.sample(ranked, min(BALANCE_GA_TOURNAMENT_SIZE, len(ranked)))
        return min(competitors, key=problem.fitness)

    best = min(population, key=problem.fitness)
    best_fitness = problem.fitness(best)
    seed_fitness = problem.fitness(seed)
    stagnant = 0
    generations_run = 0

    for _ in range(BALANCE_GA_GENERATIONS):
        generations_run += 1
        ranked = sorted(population, key=problem.fitness)
        next_population = [individual[:] for individual in ranked[:BALANCE_GA_ELITISM_COUNT]]

        while len(next_population) < BALANCE_GA_POPULATION_SIZE:
            child = problem.crossover(tournament(ranked), tournament(ranked), randomizer)
            child = problem.mutate(child, randomizer)
            next_population.append(child)

        population = next_population
        generation_best = min(population, key=problem.fitness)
        generation_fitness = problem.fitness(generation_best)

        if generation_fitness < best_fitness:
            best = generation_best[:]
            best_fitness = generation_fitness
            stagnant = 0
        else:
            stagnant += 1

        if stagnant >= BALANCE_GA_EARLY_STOPPING_PATIENCE:
            break

    route_jobs = [[] for _ in range(problem.route_count)]
    for route_index, cluster in enumerate(clusters):
        for job in cluster["jobs"]:
            if not job.get("has_coordinates"):
                route_jobs[route_index].append(job)
    for job_index, route_index in enumerate(best):
        route_jobs[route_index].append(problem.movable_jobs[job_index])

    return {
        "route_jobs": route_jobs,
        "moved_jobs": sum(1 for a, b in zip(best, problem.seed_assignment) if a != b),
        "generations_run": generations_run,
        "seed_fitness": round(seed_fitness, 3),
        "best_fitness": round(best_fitness, 3),
    }


def refine_clusters_for_balance(clusters: list[dict], run_id: str) -> list[dict]:
    """Production entry point: apply the assignment GA to a clustering result.

    Returns the clusters unchanged when the feature flag is off, when there are
    fewer than two routes, or when the GA finds nothing to improve. Vehicles
    stay with their route, since capacity feasibility was optimized against
    each route's own vehicle.
    """
    if not ASSIGNMENT_GA_ENABLED or len(clusters) < 2:
        return clusters

    coordinate_jobs = [job for cluster in clusters for job in cluster["jobs"] if job.get("has_coordinates")]
    if len(coordinate_jobs) < 2:
        return clusters

    for index, job in enumerate(coordinate_jobs, start=1):
        job["matrix_index"] = index

    try:
        depot = _fetch_primary_depot()
        matrices = build_travel_matrices(depot, coordinate_jobs)
        result = run_assignment_ga(
            clusters=clusters,
            duration_matrix=matrices["duration_matrix"],
            lambda_balance=ASSIGNMENT_GA_LAMBDA,
            seed_value=run_id,
        )
    finally:
        for job in coordinate_jobs:
            job.pop("matrix_index", None)

    if result["moved_jobs"] == 0:
        return clusters

    refined = []
    for cluster, jobs in zip(clusters, result["route_jobs"]):
        total_bag_count = _calculate_total_bag_count(jobs)
        capacity = cluster["vehicle_capacity_bag"] or 0
        estimated_capacity_usage = round((total_bag_count / capacity) * 100, 1) if capacity else 0.0
        centroid_latitude, centroid_longitude = _average_coordinate(jobs)

        refined.append(
            {
                **cluster,
                "area_label": _dominant_area_label(jobs),
                "total_jobs": len(jobs),
                "total_bag_count": total_bag_count,
                "estimated_capacity_usage": estimated_capacity_usage,
                "cluster_status": "optimized" if estimated_capacity_usage <= 100 else "adjusted",
                "avg_cluster_radius_km": _cluster_radius_km(jobs),
                "centroid_latitude": round(centroid_latitude, 6) if centroid_latitude else 0.0,
                "centroid_longitude": round(centroid_longitude, 6) if centroid_longitude else 0.0,
                "jobs": sorted(jobs, key=lambda item: item["job_code"]),
            }
        )

    return refined

"""Assignment-level GA with operationally ordered objectives.

Refines the K-Means job-to-route assignment by moving jobs BETWEEN routes —
something the per-route GA in `run_ga_routing` structurally cannot do, since
reordering stops never changes what a vehicle carries. Fitness (minimised):

    hard constraints: capacity <= 100%, route duration <= shift limit
    priorities:       fewer vehicles -> no 1-4 stop routes -> compact routes
                      -> duration -> load balance

Duration is estimated with the production NN + 2-opt heuristics over one global
travel matrix (depot + every coordinate job), sliced per route; the full hybrid
routing still runs afterwards on the final assignment. Vehicle capacity is a
hard constraint handled by repair. Routes MAY be emptied: the vehicle-cost term
prices dispatching a truck (in minutes-equivalent), so the GA can consolidate a
near-empty route into neighbours when that is cheaper than sending the extra
vehicle — jobs without coordinates still pin their route open. The population
is seeded with the K-Means assignment under elitism, so the result can never
have a worse fitness than the assignment it started from — the same defensive
design as the routing hybrid.

Feature flags: ASSIGNMENT_GA_ENABLED (default on), ASSIGNMENT_GA_LAMBDA
(default 2.0, the knee of the duration-vs-balance trade-off measured by
evaluation/run_balance_eval.py), ASSIGNMENT_GA_VEHICLE_COST_MIN,
ASSIGNMENT_GA_CAPACITY_SOFT_TARGET and ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN.
Set the flag off only when an explicit K-Means-only baseline is needed.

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
    _cluster_max_distance_km,
    _cluster_radius_km,
    _dominant_area_label,
    _fetch_primary_depot,
    _haversine_distance_km,
    _medoid_coordinate,
    _vehicle_capacity,
)
from app.services.optimization.constants import (
    CAPACITY_SOFT_TARGET_RATIO,
    MAX_ROUTE_DURATION_MINUTES,
    MIN_CLUSTER_JOBS,
    STOP_SERVICE_MINUTES,
)
from app.services.route_runtime import build_travel_matrices

ASSIGNMENT_GA_ENABLED = os.getenv("ASSIGNMENT_GA_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"}
ASSIGNMENT_GA_LAMBDA = float(os.getenv("ASSIGNMENT_GA_LAMBDA", "2.0"))
ASSIGNMENT_GA_VEHICLE_COST_MIN = float(os.getenv("ASSIGNMENT_GA_VEHICLE_COST_MIN", "60.0"))
ASSIGNMENT_GA_CAPACITY_SOFT_TARGET = float(
    os.getenv("ASSIGNMENT_GA_CAPACITY_SOFT_TARGET", str(CAPACITY_SOFT_TARGET_RATIO))
)
ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN = float(
    os.getenv("ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN", str(MAX_ROUTE_DURATION_MINUTES))
)
ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM = float(os.getenv("ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM", "15.0"))

BALANCE_GA_POPULATION_SIZE = 36
BALANCE_GA_GENERATIONS = 80
BALANCE_GA_ELITISM_COUNT = 4
BALANCE_GA_TOURNAMENT_SIZE = 4
BALANCE_GA_EARLY_STOPPING_PATIENCE = 20
BALANCE_GA_RELOCATE_RATE = 0.7  # remaining mutations are swaps
BALANCE_GA_SEED_MUTATIONS = 3  # relocations applied to seed copies at init
BALANCE_GA_RANDOM_TARGET_RATE = 0.15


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


def _capacity_plan(
    loads: list[int],
    vehicle_capacities: list[int],
    soft_target_ratio: float,
) -> list[int] | None:
    """Return the capacity assigned to each route, or None when impossible."""
    available = sorted(max(int(capacity), 1) for capacity in vehicle_capacities)
    chosen = [0] * len(loads)
    used_routes = sorted(
        (index for index, load in enumerate(loads) if load > 0),
        key=lambda index: loads[index],
        reverse=True,
    )
    if len(used_routes) > len(available):
        return None

    for route_index in used_routes:
        load = loads[route_index]
        pick = next(
            (index for index, capacity in enumerate(available) if load <= capacity * soft_target_ratio),
            None,
        )
        if pick is None:
            pick = next((index for index, capacity in enumerate(available) if load <= capacity), None)
        if pick is None:
            return None
        chosen[route_index] = available.pop(pick)

    return chosen


def _capacity_overload_bags(loads: list[int], vehicle_capacities: list[int]) -> int:
    sorted_loads = sorted((load for load in loads if load > 0), reverse=True)
    sorted_capacities = sorted(vehicle_capacities, reverse=True)
    overload = 0
    for index, load in enumerate(sorted_loads):
        overload += max(load - (sorted_capacities[index] if index < len(sorted_capacities) else 0), 0)
    return overload


class _AssignmentProblem:
    def __init__(
        self,
        clusters: list[dict],
        estimator: _RouteCostEstimator,
        lambda_balance: float,
        vehicle_cost: float = 0.0,
        vehicle_capacities: list[int] | None = None,
        capacity_soft_target: float = CAPACITY_SOFT_TARGET_RATIO,
        max_route_duration_min: float = MAX_ROUTE_DURATION_MINUTES,
        max_cluster_radius_km: float = ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
    ):
        self.estimator = estimator
        self.lambda_balance = lambda_balance
        self.vehicle_cost = vehicle_cost
        self.route_count = len(clusters)
        self.vehicle_capacities = vehicle_capacities or [
            max(int(cluster.get("vehicle_capacity_bag") or 0), 1) for cluster in clusters
        ]
        self.capacity_soft_target = min(max(capacity_soft_target, 0.01), 1.0)
        self.max_route_duration_min = max_route_duration_min
        self.max_cluster_radius_km = max_cluster_radius_km

        # Jobs without coordinates remain pinned because no road-matrix cost is
        # available for moving them. Their service time and bag load still count.
        self.movable_jobs: list[dict] = []
        self.seed_assignment: list[int] = []
        self.fixed_job_groups = [[] for _ in range(self.route_count)]
        for route_index, cluster in enumerate(clusters):
            for job in cluster["jobs"]:
                if job.get("has_coordinates"):
                    self.movable_jobs.append(job)
                    self.seed_assignment.append(route_index)
                else:
                    self.fixed_job_groups[route_index].append(job)
        self.movable_bags = [_job_bags(job) for job in self.movable_jobs]

    def route_job_groups(self, assignment: list[int]) -> list[list[dict]]:
        groups = [list(jobs) for jobs in self.fixed_job_groups]
        for job_index, route_index in enumerate(assignment):
            groups[route_index].append(self.movable_jobs[job_index])
        return groups

    def route_loads(self, assignment: list[int]) -> list[int]:
        return [_calculate_total_bag_count(jobs) for jobs in self.route_job_groups(assignment)]

    def route_job_counts(self, assignment: list[int]) -> list[int]:
        return [len(jobs) for jobs in self.route_job_groups(assignment)]

    def route_durations(self, assignment: list[int]) -> list[float]:
        matrix_indices = [[] for _ in range(self.route_count)]
        for job_index, route_index in enumerate(assignment):
            matrix_indices[route_index].append(self.movable_jobs[job_index]["matrix_index"])
        counts = self.route_job_counts(assignment)
        return [
            self.estimator.route_duration(tuple(indices)) + counts[index] * STOP_SERVICE_MINUTES
            for index, indices in enumerate(matrix_indices)
        ]

    def _components(self, assignment: list[int]) -> dict:
        groups = self.route_job_groups(assignment)
        loads = [_calculate_total_bag_count(jobs) for jobs in groups]
        counts = [len(jobs) for jobs in groups]
        durations = self.route_durations(assignment)
        capacity_plan = _capacity_plan(loads, self.vehicle_capacities, self.capacity_soft_target)
        capacity_overload = _capacity_overload_bags(loads, self.vehicle_capacities)
        duration_overrun = sum(
            max(duration - self.max_route_duration_min, 0.0)
            for duration, count in zip(durations, counts)
            if count > 0
        )
        used_indices = [index for index, count in enumerate(counts) if count > 0]
        used_loads = [loads[index] for index in used_indices]
        small_routes = sum(1 for index in used_indices if counts[index] <= MIN_CLUSTER_JOBS)
        balance = statistics.pstdev(used_loads) if len(used_loads) > 1 else 0.0
        soft_capacity_overflow = 0.0
        if capacity_plan is not None:
            soft_capacity_overflow = sum(
                max(loads[index] - capacity_plan[index] * self.capacity_soft_target, 0.0)
                for index in used_indices
            )

        radius_sum = sum(_cluster_radius_km(groups[index]) for index in used_indices)
        area_mix = sum(
            max(len({job.get("service_area") or "Unassigned Area" for job in groups[index]}) - 1, 0)
            for index in used_indices
        )
        radius_excess = sum(
            max(_cluster_max_distance_km(groups[index]) - self.max_cluster_radius_km, 0.0)
            for index in used_indices
        )
        return {
            "capacity_overload_bags": capacity_overload,
            "duration_overrun_min": duration_overrun,
            "used_routes": len(used_indices),
            "small_routes": small_routes,
            "soft_capacity_overflow_bags": soft_capacity_overflow,
            "geographic_penalty": radius_sum + area_mix * 2.0 + radius_excess * 10.0,
            "total_duration_min": sum(durations),
            "load_balance_std_bags": balance,
            "route_durations_min": durations,
        }

    def objective_key(self, assignment: list[int]) -> tuple:
        metrics = self._components(assignment)
        hard_violation_count = int(metrics["capacity_overload_bags"] > 0) + int(
            metrics["duration_overrun_min"] > 0
        )
        return (
            hard_violation_count,
            round(metrics["capacity_overload_bags"] + metrics["duration_overrun_min"], 4),
            metrics["used_routes"],
            metrics["small_routes"],
            round(metrics["soft_capacity_overflow_bags"], 4),
            round(metrics["geographic_penalty"], 4),
            round(metrics["total_duration_min"] + self.vehicle_cost * metrics["used_routes"], 4),
            round(self.lambda_balance * metrics["load_balance_std_bags"], 4),
        )

    def fitness(self, assignment: list[int]) -> float:
        """Numeric audit score; GA ordering itself uses objective_key."""
        metrics = self._components(assignment)
        return (
            metrics["capacity_overload_bags"] * 1_000_000_000
            + metrics["duration_overrun_min"] * 10_000_000
            + metrics["used_routes"] * 1_000_000
            + metrics["small_routes"] * 100_000
            + metrics["soft_capacity_overflow_bags"] * 1_000
            + metrics["geographic_penalty"] * 100
            + metrics["total_duration_min"]
            + self.vehicle_cost * metrics["used_routes"]
            + self.lambda_balance * metrics["load_balance_std_bags"]
        )

    def is_feasible(self, assignment: list[int], enforce_radius: bool = False) -> bool:
        metrics = self._components(assignment)
        if metrics["capacity_overload_bags"] > 0 or metrics["duration_overrun_min"] > 1e-6:
            return False
        if enforce_radius:
            return all(
                _cluster_max_distance_km(jobs) <= self.max_cluster_radius_km
                for jobs in self.route_job_groups(assignment)
                if jobs
            )
        return True

    def geography_is_feasible(self, assignment: list[int], route_indices: set[int]) -> bool:
        groups = self.route_job_groups(assignment)
        return all(
            _cluster_max_distance_km(groups[index]) <= self.max_cluster_radius_km
            for index in route_indices
            if groups[index]
        )

    def repair(self, assignment: list[int], randomizer: random.Random) -> list[int]:
        repaired = assignment[:]

        # Capacity is fleet-global: an emptied route frees its truck and a
        # surviving route may receive that larger vehicle afterwards.
        for _ in range(100):
            current_overload = _capacity_overload_bags(self.route_loads(repaired), self.vehicle_capacities)
            if current_overload <= 0:
                break
            candidates = []
            for job_index, source in enumerate(repaired):
                for target in range(self.route_count):
                    if target == source:
                        continue
                    candidate = repaired[:]
                    candidate[job_index] = target
                    overload = _capacity_overload_bags(self.route_loads(candidate), self.vehicle_capacities)
                    if overload < current_overload:
                        candidates.append((overload, self.objective_key(candidate), candidate))
            if not candidates:
                break
            repaired = min(candidates, key=lambda item: (item[0], item[1]))[2]

        # A route above the shift limit is split into an available route, while
        # keeping capacity feasible. This lets a previously merged K-Means route
        # be reopened when the real OSRM duration says the merge is too long.
        for _ in range(100):
            metrics = self._components(repaired)
            if metrics["duration_overrun_min"] <= 1e-6:
                break
            current_overrun = metrics["duration_overrun_min"]
            durations = metrics["route_durations_min"]
            overloaded_routes = {
                index for index, duration in enumerate(durations)
                if duration > self.max_route_duration_min
            }
            candidates = []
            for job_index, source in enumerate(repaired):
                if source not in overloaded_routes:
                    continue
                targets = list(range(self.route_count))
                randomizer.shuffle(targets)
                for target in targets:
                    if target == source:
                        continue
                    candidate = repaired[:]
                    candidate[job_index] = target
                    candidate_metrics = self._components(candidate)
                    if candidate_metrics["capacity_overload_bags"] > 0:
                        continue
                    if candidate_metrics["duration_overrun_min"] < current_overrun:
                        candidates.append((candidate_metrics["duration_overrun_min"], self.objective_key(candidate), candidate))
            if not candidates:
                break
            repaired = min(candidates, key=lambda item: (item[0], item[1]))[2]

        return repaired

    def _distance_to_target(self, job_index: int, target: int, assignment: list[int]) -> float:
        target_jobs = [
            self.movable_jobs[index]
            for index, route_index in enumerate(assignment)
            if route_index == target and index != job_index
        ]
        if not target_jobs:
            return 0.0
        latitude, longitude = _average_coordinate(target_jobs)
        job = self.movable_jobs[job_index]
        return _haversine_distance_km(job["latitude"], job["longitude"], latitude, longitude)

    def mutate(self, assignment: list[int], randomizer: random.Random) -> list[int]:
        mutated = assignment[:]
        if not mutated or self.route_count < 2:
            return mutated

        if randomizer.random() < BALANCE_GA_RELOCATE_RATE or len(mutated) < 2:
            job_index = randomizer.randrange(len(mutated))
            source = mutated[job_index]
            candidates = []
            for target in range(self.route_count):
                if target == source:
                    continue
                candidate = mutated[:]
                candidate[job_index] = target
                if not self.is_feasible(candidate) or not self.geography_is_feasible(
                    candidate,
                    {source, target},
                ):
                    continue
                candidates.append((self._distance_to_target(job_index, target, mutated), self.objective_key(candidate), candidate))
            if candidates:
                if randomizer.random() < BALANCE_GA_RANDOM_TARGET_RATE:
                    mutated = randomizer.choice(candidates)[2]
                else:
                    mutated = min(candidates, key=lambda item: (item[0], item[1]))[2]
        else:
            job_a, job_b = randomizer.sample(range(len(mutated)), 2)
            if mutated[job_a] != mutated[job_b]:
                candidate = mutated[:]
                candidate[job_a], candidate[job_b] = candidate[job_b], candidate[job_a]
                if self.is_feasible(candidate) and self.geography_is_feasible(
                    candidate,
                    {mutated[job_a], mutated[job_b]},
                ):
                    mutated = candidate

        return mutated

    def consolidate_small_routes(self, assignment: list[int]) -> list[int]:
        """Deterministically merge 1-4 stop routes when every guardrail passes."""
        consolidated = assignment[:]
        changed = True
        while changed:
            changed = False
            groups = self.route_job_groups(consolidated)
            small_sources = [
                index for index, jobs in enumerate(groups)
                if 0 < len(jobs) <= MIN_CLUSTER_JOBS and not self.fixed_job_groups[index]
            ]
            used_targets = [index for index, jobs in enumerate(groups) if jobs]
            for source in small_sources:
                source_job_indices = [
                    index for index, route_index in enumerate(consolidated)
                    if route_index == source
                ]
                candidates = []
                for target in used_targets:
                    if target == source:
                        continue
                    candidate = consolidated[:]
                    for job_index in source_job_indices:
                        candidate[job_index] = target
                    if not self.is_feasible(candidate) or not self.geography_is_feasible(
                        candidate,
                        {source, target},
                    ):
                        continue
                    if self.objective_key(candidate) < self.objective_key(consolidated):
                        candidates.append((self.objective_key(candidate), candidate))
                if candidates:
                    consolidated = min(candidates, key=lambda item: item[0])[1]
                    changed = True
                    break
        return consolidated

    def consolidate_feasible_routes(self, assignment: list[int]) -> list[int]:
        """Close any route whose complete workload fits a neighbouring route.

        The GA can discover this through repeated relocations, but a whole-route
        pass makes the fleet-minimisation priority deterministic for routes
        larger than the 1-4 pickup business-rule threshold as well.
        """
        consolidated = assignment[:]
        changed = True
        while changed:
            changed = False
            groups = self.route_job_groups(consolidated)
            sources = sorted(
                (
                    index for index, jobs in enumerate(groups)
                    if jobs and not self.fixed_job_groups[index]
                ),
                key=lambda index: (len(groups[index]), _calculate_total_bag_count(groups[index])),
            )
            used_targets = [index for index, jobs in enumerate(groups) if jobs]
            for source in sources:
                source_job_indices = [
                    index for index, route_index in enumerate(consolidated)
                    if route_index == source
                ]
                candidates = []
                for target in used_targets:
                    if target == source:
                        continue
                    candidate = consolidated[:]
                    for job_index in source_job_indices:
                        candidate[job_index] = target
                    if not self.is_feasible(candidate) or not self.geography_is_feasible(
                        candidate,
                        {source, target},
                    ):
                        continue
                    if self.objective_key(candidate) < self.objective_key(consolidated):
                        candidates.append((self.objective_key(candidate), candidate))
                if candidates:
                    consolidated = min(candidates, key=lambda item: item[0])[1]
                    changed = True
                    break
        return consolidated

    def audit_small_routes(self, assignment: list[int]) -> list[dict]:
        """Explain why every remaining 1-4 pickup route was not merged."""
        groups = self.route_job_groups(assignment)
        counts = [len(jobs) for jobs in groups]
        audits = []
        for source, source_jobs in enumerate(groups):
            if not 0 < counts[source] <= MIN_CLUSTER_JOBS:
                continue

            source_job_indices = [
                index for index, route_index in enumerate(assignment)
                if route_index == source
            ]
            candidates = []
            for target, target_jobs in enumerate(groups):
                if target == source or not target_jobs:
                    continue
                blockers = []
                candidate = assignment[:]
                for job_index in source_job_indices:
                    candidate[job_index] = target
                metrics = self._components(candidate)
                merged_groups = self.route_job_groups(candidate)
                target_radius = _cluster_max_distance_km(merged_groups[target])
                if self.fixed_job_groups[source]:
                    blockers.append("missing_coordinate_jobs")
                if metrics["capacity_overload_bags"] > 0:
                    blockers.append("capacity")
                if metrics["duration_overrun_min"] > 1e-6:
                    blockers.append("duration")
                if target_radius > self.max_cluster_radius_km:
                    blockers.append("geographic_radius")
                candidates.append(
                    {
                        "target_route_index": target,
                        "blockers": blockers,
                        "combined_jobs": len(merged_groups[target]),
                        "combined_bags": _calculate_total_bag_count(merged_groups[target]),
                        "combined_duration_min": round(metrics["route_durations_min"][target], 1),
                        "combined_max_radius_km": round(target_radius, 2),
                    }
                )

            all_blockers = sorted({blocker for candidate in candidates for blocker in candidate["blockers"]})
            audits.append(
                {
                    "route_index": source,
                    "decision": "retained",
                    "reason": all_blockers or ["no_merge_target"],
                    "candidate_targets": candidates,
                }
            )
        return audits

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
    vehicle_cost: float = 0.0,
    vehicle_capacities: list[int] | None = None,
    capacity_soft_target: float = CAPACITY_SOFT_TARGET_RATIO,
    max_route_duration_min: float = MAX_ROUTE_DURATION_MINUTES,
    max_cluster_radius_km: float = ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
) -> dict:
    """Refine the K-Means job-to-route assignment with a multi-criteria GA.

    `clusters` must be the run_kmeans_clustering output, with every coordinate
    job carrying a `matrix_index` key pointing at its row/column in
    `duration_matrix` (0 is the depot). Returns the refined assignment as job
    lists per route plus bookkeeping stats; the caller re-routes them with the
    production hybrid for final numbers.
    """
    estimator = _RouteCostEstimator(duration_matrix, cost_cache)
    problem = _AssignmentProblem(
        clusters,
        estimator,
        lambda_balance,
        vehicle_cost,
        vehicle_capacities=vehicle_capacities,
        capacity_soft_target=capacity_soft_target,
        max_route_duration_min=max_route_duration_min,
        max_cluster_radius_km=max_cluster_radius_km,
    )
    randomizer = random.Random(f"balance-{seed_value}")

    original_seed = problem.seed_assignment[:]
    seed = problem.repair(original_seed, randomizer)
    seed = problem.consolidate_feasible_routes(seed)
    seed = problem.consolidate_small_routes(seed)
    if not original_seed or problem.route_count < 2:
        metrics = problem._components(seed) if seed else {}
        return {
            "route_jobs": [list(cluster["jobs"]) for cluster in clusters],
            "moved_jobs": 0,
            "generations_run": 0,
            "seed_fitness": problem.fitness(seed) if seed else 0.0,
            "best_fitness": problem.fitness(seed) if seed else 0.0,
            **metrics,
        }

    population = [seed[:]]
    while len(population) < BALANCE_GA_POPULATION_SIZE:
        candidate = seed[:]
        for _ in range(randomizer.randint(1, BALANCE_GA_SEED_MUTATIONS)):
            candidate = problem.mutate(candidate, randomizer)
        population.append(candidate)

    def tournament(ranked: list[list[int]]) -> list[int]:
        competitors = randomizer.sample(ranked, min(BALANCE_GA_TOURNAMENT_SIZE, len(ranked)))
        return min(competitors, key=problem.objective_key)

    best = min(population, key=problem.objective_key)
    best_fitness = problem.fitness(best)
    seed_fitness = problem.fitness(original_seed)
    stagnant = 0
    generations_run = 0

    for _ in range(BALANCE_GA_GENERATIONS):
        generations_run += 1
        ranked = sorted(population, key=problem.objective_key)
        next_population = [individual[:] for individual in ranked[:BALANCE_GA_ELITISM_COUNT]]

        while len(next_population) < BALANCE_GA_POPULATION_SIZE:
            child = problem.crossover(tournament(ranked), tournament(ranked), randomizer)
            child = problem.mutate(child, randomizer)
            next_population.append(child)

        population = next_population
        generation_best = min(population, key=problem.objective_key)
        generation_fitness = problem.fitness(generation_best)

        if problem.objective_key(generation_best) < problem.objective_key(best):
            best = generation_best[:]
            best_fitness = generation_fitness
            stagnant = 0
        else:
            stagnant += 1

        if stagnant >= BALANCE_GA_EARLY_STOPPING_PATIENCE:
            break

    best = problem.repair(best, randomizer)
    best = problem.consolidate_feasible_routes(best)
    best = problem.consolidate_small_routes(best)
    if not problem.is_feasible(best):
        repaired_seed = problem.repair(original_seed, randomizer)
        if problem.is_feasible(repaired_seed):
            best = repaired_seed

    route_jobs = [[] for _ in range(problem.route_count)]
    for route_index, cluster in enumerate(clusters):
        for job in cluster["jobs"]:
            if not job.get("has_coordinates"):
                route_jobs[route_index].append(job)
    for job_index, route_index in enumerate(best):
        route_jobs[route_index].append(problem.movable_jobs[job_index])

    metrics = problem._components(best)
    small_route_audit = problem.audit_small_routes(best)
    return {
        "route_jobs": route_jobs,
        "moved_jobs": sum(1 for a, b in zip(best, original_seed) if a != b),
        "generations_run": generations_run,
        "seed_fitness": round(seed_fitness, 3),
        "best_fitness": round(problem.fitness(best), 3),
        "small_route_audit": small_route_audit,
        **metrics,
    }


def _assign_smallest_sufficient_vehicles(
    loads: list[int],
    vehicle_pool: list[tuple],
    soft_target_ratio: float = CAPACITY_SOFT_TARGET_RATIO,
) -> list[tuple]:
    """Match routes to the smallest vehicle each can use, keeping the largest
    vehicles in reserve. `loads` is one bag count per route; `vehicle_pool` is
    every available (vehicle_code, capacity) — including vehicles freed by
    routes the GA emptied. Returns one (vehicle_code, capacity) per input route,
    in the same order.

    Greedy: assign the biggest route first the smallest vehicle that still
    fits. Processing largest-first guarantees a feasible match whenever one
    exists, so a small route never claims the last big vehicle a heavier route
    needs. Vehicles are drawn without replacement, so each dispatches once.
    """
    available = sorted(vehicle_pool, key=lambda item: item[1])  # ascending capacity
    chosen: dict[int, tuple] = {}

    for route_index in sorted(range(len(loads)), key=lambda index: loads[index], reverse=True):
        load = loads[route_index]
        pick = next(
            (i for i, (_, capacity) in enumerate(available) if capacity * soft_target_ratio >= load),
            None,
        )
        if pick is None:
            pick = next((i for i, (_, capacity) in enumerate(available) if capacity >= load), None)
        if pick is None:  # nothing fits (should not happen for a feasible plan) — take the largest
            pick = len(available) - 1
        chosen[route_index] = available.pop(pick)

    return [chosen[route_index] for route_index in range(len(loads))]


def refine_clusters_for_balance(clusters: list[dict], run_id: str, vehicles: list[dict] | None = None) -> list[dict]:
    """Production entry point: apply the assignment GA to a clustering result.

    Returns the clusters unchanged when the feature flag is off or there are
    fewer than two routes. Otherwise the GA rebalances jobs between routes,
    routes it emptied are dropped (their vehicles stay in the garage), and the
    surviving routes are matched to the smallest sufficient vehicle so the
    largest trucks are only dispatched when a route actually needs one.

    `vehicles` is the full active fleet; when given, idle vehicles K-Means never
    assigned also join the pool, so a small truck left in the garage can still
    be preferred over dispatching a large one. When omitted, the pool falls back
    to just the vehicles already on the clusters.
    """
    if not ASSIGNMENT_GA_ENABLED or (len(clusters) < 2 and len(vehicles or []) < 2):
        return clusters

    # K-Means may already have merged a route. Restore the unused active
    # vehicles as empty optimization slots so the duration repair can reopen a
    # route when the road matrix says a previous merge exceeds the shift limit.
    working_clusters = list(clusters)
    used_vehicle_codes = {cluster.get("vehicle_code") for cluster in working_clusters}
    for vehicle in vehicles or []:
        if vehicle.get("vehicle_code") in used_vehicle_codes:
            continue
        working_clusters.append(
            {
                "cluster_id": f"{run_id}-EMPTY-{len(working_clusters) + 1:03d}",
                "cluster_code": f"EMPTY-{len(working_clusters) + 1:03d}",
                "area_label": "Unassigned Area",
                "vehicle_code": vehicle.get("vehicle_code"),
                "vehicle_capacity_bag": _vehicle_capacity(vehicle),
                "total_jobs": 0,
                "total_bag_count": 0,
                "estimated_capacity_usage": 0.0,
                "cluster_status": "standby",
                "avg_cluster_radius_km": 0.0,
                "centroid_latitude": 0.0,
                "centroid_longitude": 0.0,
                "jobs": [],
            }
        )
        used_vehicle_codes.add(vehicle.get("vehicle_code"))

    coordinate_jobs = [job for cluster in working_clusters for job in cluster["jobs"] if job.get("has_coordinates")]
    if len(coordinate_jobs) < 2:
        return clusters

    for index, job in enumerate(coordinate_jobs, start=1):
        job["matrix_index"] = index

    try:
        depot = _fetch_primary_depot()
        matrices = build_travel_matrices(depot, coordinate_jobs)
        result = run_assignment_ga(
            clusters=working_clusters,
            duration_matrix=matrices["duration_matrix"],
            lambda_balance=ASSIGNMENT_GA_LAMBDA,
            seed_value=run_id,
            vehicle_cost=ASSIGNMENT_GA_VEHICLE_COST_MIN,
            vehicle_capacities=[
                _vehicle_capacity(vehicle) for vehicle in vehicles
            ] if vehicles else None,
            capacity_soft_target=ASSIGNMENT_GA_CAPACITY_SOFT_TARGET,
            max_route_duration_min=ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN,
            max_cluster_radius_km=ASSIGNMENT_GA_MAX_CLUSTER_RADIUS_KM,
        )
    finally:
        for job in coordinate_jobs:
            job.pop("matrix_index", None)

    # The full active fleet is available again (idle vehicles included), to be
    # redistributed among the surviving routes; fall back to the vehicles on
    # the clusters when the fleet was not supplied.
    if vehicles:
        vehicle_pool = [(vehicle["vehicle_code"], _vehicle_capacity(vehicle)) for vehicle in vehicles]
    else:
        vehicle_pool = [(cluster["vehicle_code"], cluster["vehicle_capacity_bag"] or 0) for cluster in clusters]
    survivors = [
        (route_index, cluster, jobs)
        for route_index, (cluster, jobs) in enumerate(zip(working_clusters, result["route_jobs"]))
        if jobs
    ]
    if not survivors:
        return clusters

    loads = [_calculate_total_bag_count(jobs) for _, _, jobs in survivors]
    assigned_vehicles = _assign_smallest_sufficient_vehicles(
        loads,
        vehicle_pool,
        ASSIGNMENT_GA_CAPACITY_SOFT_TARGET,
    )

    refined = []
    route_durations = result.get("route_durations_min") or [0.0] * len(working_clusters)
    small_route_audit = {
        item["route_index"]: item for item in result.get("small_route_audit", [])
    }
    for (route_index, cluster, jobs), total_bag_count, (vehicle_code, capacity) in zip(
        survivors,
        loads,
        assigned_vehicles,
    ):
        estimated_capacity_usage = round((total_bag_count / capacity) * 100, 1) if capacity else 0.0
        centroid_latitude, centroid_longitude = _medoid_coordinate(jobs)
        estimated_route_duration = round(route_durations[route_index], 1)
        capacity_band = (
            "safe"
            if estimated_capacity_usage <= ASSIGNMENT_GA_CAPACITY_SOFT_TARGET * 100
            else "operational-limit"
            if estimated_capacity_usage <= 100
            else "overload"
        )

        refined.append(
            {
                **cluster,
                "vehicle_code": vehicle_code,
                "vehicle_capacity_bag": capacity,
                "area_label": _dominant_area_label(jobs),
                "total_jobs": len(jobs),
                "total_bag_count": total_bag_count,
                "estimated_capacity_usage": estimated_capacity_usage,
                "cluster_status": (
                    "optimized"
                    if estimated_capacity_usage <= 100
                    and estimated_route_duration <= ASSIGNMENT_GA_MAX_ROUTE_DURATION_MIN
                    else "adjusted"
                ),
                "avg_cluster_radius_km": _cluster_radius_km(jobs),
                "estimated_route_duration_min": estimated_route_duration,
                "capacity_target_pct": round(ASSIGNMENT_GA_CAPACITY_SOFT_TARGET * 100, 1),
                "capacity_band": capacity_band,
                "centroid_method": "pickup_medoid",
                "small_cluster_decision": small_route_audit.get(route_index),
                "centroid_latitude": round(centroid_latitude, 6) if centroid_latitude else 0.0,
                "centroid_longitude": round(centroid_longitude, 6) if centroid_longitude else 0.0,
                "jobs": sorted(jobs, key=lambda item: item["job_code"]),
            }
        )

    return refined

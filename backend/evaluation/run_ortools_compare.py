"""Benchmark the production hybrid route optimizer against Google OR-Tools.

Reviewers of routing work reasonably ask how a proposed method compares to a
recognized external solver rather than only to self-built baselines. This
experiment answers that. It reuses the EXACT instances of the scalability study
(same node pool, same per-(size, replicate) sampling seed) so the two studies
line up row for row, builds the same OSRM travel-time matrix, and then sequences
each single-route instance with:

  * hybrid   : the production run_ga_routing, verbatim (Stage 3)
  * ortools  : Google OR-Tools routing solver on the SAME objective matrix,
               PATH_CHEAPEST_ARC construction + guided local search

OR-Tools is treated as the quality reference: it is given a generous time budget
so the comparison measures how close the deployed hybrid lands to a world-class
solver, not a speed race. Both tours are scored by the same production cost
function on the same duration matrix, so the numbers are directly comparable
with run_scalability.py and the main evaluation.

Read-only: nothing is persisted to the database. Run inside the backend
container so the OSRM matrix is used:

    docker exec backend python -m evaluation.run_ortools_compare
"""

import argparse
import csv
import os
import statistics
import sys
import time
from datetime import datetime

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.dirname(CURRENT_DIR)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from ortools.constraint_solver import pywrapcp, routing_enums_pb2  # noqa: E402

from app.services.optimization.algorithms import (  # noqa: E402
    _nearest_neighbor_sequence,
    _route_cost_for_sequence,
    _two_opt_improve_sequence,
    run_ga_routing,
)
from app.services.route_runtime import build_travel_matrices  # noqa: E402
from evaluation.data_source import fetch_depot, fetch_pickup_nodes  # noqa: E402
from evaluation.run_scalability import _sample_instance  # noqa: E402 - identical instances

DEFAULT_SIZES = [10, 15, 20, 30, 40, 50]
DEFAULT_REPLICATES = 5
DEFAULT_SEEDS = 5
DEFAULT_BASE_SEED = 2026  # must match run_scalability for identical instances
DEFAULT_OUTPUT_DIR = os.path.join(CURRENT_DIR, "results")
COST_SCALE = 1000  # OR-Tools needs integer arc costs; minutes -> milli-minutes


def parse_args():
    parser = argparse.ArgumentParser(description="Compare the production hybrid against Google OR-Tools. Read-only.")
    parser.add_argument("--sizes", type=int, nargs="+", default=DEFAULT_SIZES)
    parser.add_argument("--replicates", type=int, default=DEFAULT_REPLICATES)
    parser.add_argument("--seeds", type=int, default=DEFAULT_SEEDS, help="Hybrid GA seeds per instance.")
    parser.add_argument("--base-seed", type=int, default=DEFAULT_BASE_SEED)
    parser.add_argument("--ortools-seconds", type=float, default=5.0, help="OR-Tools time budget per instance.")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR)
    return parser.parse_args()


def _solve_ortools(objective_matrix: list[list[float]], job_count: int, time_budget_s: float) -> list[int]:
    """Return a visit order of 0-based job indices for a depot-anchored tour."""
    node_count = job_count + 1  # index 0 is the depot
    scaled = [[int(round(objective_matrix[i][j] * COST_SCALE)) for j in range(node_count)] for i in range(node_count)]

    manager = pywrapcp.RoutingIndexManager(node_count, 1, 0)  # 1 vehicle, depot = node 0
    routing = pywrapcp.RoutingModel(manager)

    def cost(from_index, to_index):
        return scaled[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

    transit = routing.RegisterTransitCallback(cost)
    routing.SetArcCostEvaluatorOfAllVehicles(transit)

    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.FromMilliseconds(int(time_budget_s * 1000))

    solution = routing.SolveWithParameters(params)
    if solution is None:
        raise RuntimeError("OR-Tools returned no solution")

    order = []
    index = routing.Start(0)
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        if node != 0:  # skip depot; cost function re-adds depot legs
            order.append(node - 1)
        index = solution.Value(routing.NextVar(index))
    return order


def _improvement(baseline: float, optimized: float) -> float:
    return round((baseline - optimized) / baseline * 100, 2) if baseline else 0.0


def evaluate_instance(jobs, depot, size, replicate, seeds, ortools_seconds):
    matrices = build_travel_matrices(depot, jobs)
    duration_matrix = matrices["duration_matrix"]
    distance_matrix = matrices["distance_matrix"]
    objective_matrix = matrices["objective_matrix"]
    job_count = len(jobs)

    # NN + 2-opt reference (the hybrid's seed), same as run_scalability.
    nn_sequence = _nearest_neighbor_sequence(objective_matrix, job_count)
    nn_2opt_sequence, _ = _two_opt_improve_sequence(nn_sequence, objective_matrix)
    nn_2opt_duration = _route_cost_for_sequence(nn_2opt_sequence, duration_matrix)

    # OR-Tools is deterministic for a fixed matrix and time budget: solve once.
    ortools_started = time.perf_counter()
    ortools_sequence = _solve_ortools(objective_matrix, job_count, ortools_seconds)
    ortools_seconds_elapsed = time.perf_counter() - ortools_started
    ortools_duration = _route_cost_for_sequence(ortools_sequence, duration_matrix)
    ortools_distance = _route_cost_for_sequence(ortools_sequence, distance_matrix)

    if len(set(ortools_sequence)) != job_count:
        raise RuntimeError(f"OR-Tools tour is not a permutation of {job_count} stops")

    rows = []
    for seed in range(1, seeds + 1):
        seed_value = f"SCAL-N{size:03d}-R{replicate:02d}-S{seed:02d}"  # identical seed labels to run_scalability

        hybrid_started = time.perf_counter()
        routing = run_ga_routing(cluster_jobs=jobs, depot=depot, seed_value=seed_value)
        hybrid_seconds = time.perf_counter() - hybrid_started

        if routing.get("travel_matrix_source") != matrices.get("source"):
            raise RuntimeError(
                f"{seed_value}: matrix source mismatch "
                f"(baselines: {matrices.get('source')}, production: {routing.get('travel_matrix_source')})"
            )

        hybrid_duration = routing["total_duration_min"]
        rows.append(
            {
                "n_stops": size,
                "replicate": replicate,
                "seed": seed,
                "duration_nn_2opt_min": round(nn_2opt_duration, 2),
                "duration_hybrid_min": round(hybrid_duration, 2),
                "duration_ortools_min": round(ortools_duration, 2),
                "distance_hybrid_km": round(routing["total_distance_km"], 3),
                "distance_ortools_km": round(ortools_distance, 3),
                # Positive => hybrid duration LONGER than OR-Tools (hybrid worse);
                # 0 => hybrid reached the same tour cost; negative => hybrid shorter.
                "hybrid_gap_vs_ortools_pct": round((hybrid_duration - ortools_duration) / ortools_duration * 100, 2)
                if ortools_duration else 0.0,
                "ortools_gain_vs_nn_2opt_pct": _improvement(nn_2opt_duration, ortools_duration),
                "hybrid_matches_ortools": 1 if abs(hybrid_duration - ortools_duration) < 1e-6 else 0,
                "travel_matrix_source": matrices.get("source"),
                "objective_metric": matrices.get("objective"),
                "hybrid_seconds": round(hybrid_seconds, 3),
                "ortools_seconds": round(ortools_seconds_elapsed, 3),
            }
        )
    return rows


def _summarize(rows):
    grouped = {}
    for row in rows:
        grouped.setdefault(row["n_stops"], []).append(row)

    print("\nHybrid vs OR-Tools by instance size (duration; + means hybrid is LONGER/worse)")
    header = f"  {'n':>4} | {'hybrid min':>11} | {'ortools min':>12} | {'hybrid gap':>11} | {'matches':>8} | {'ortools s':>9}"
    print(header)
    print("  " + "-" * (len(header) - 2))
    for size in sorted(grouped):
        sr = grouped[size]
        hyb = statistics.fmean(r["duration_hybrid_min"] for r in sr)
        ort = statistics.fmean(r["duration_ortools_min"] for r in sr)
        gap = [r["hybrid_gap_vs_ortools_pct"] for r in sr]
        matches = sum(r["hybrid_matches_ortools"] for r in sr)
        osec = statistics.fmean(r["ortools_seconds"] for r in sr)
        print(
            f"  {size:>4} | {hyb:>9.1f}   | {ort:>10.1f}   | "
            f"{statistics.fmean(gap):>+8.2f}%  | {matches:>3}/{len(sr):<3} | {osec:>8.2f}s"
        )

    all_gap = [r["hybrid_gap_vs_ortools_pct"] for r in rows]
    matches = sum(r["hybrid_matches_ortools"] for r in rows)
    print(
        f"\nOverall: hybrid gap vs OR-Tools = {statistics.fmean(all_gap):+.2f}% "
        f"(min {min(all_gap):+.2f}%, max {max(all_gap):+.2f}%); "
        f"hybrid matched OR-Tools exactly on {matches}/{len(rows)} runs."
    )


def _write_csv(rows, output_dir):
    os.makedirs(output_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    path = os.path.join(output_dir, f"ortools_compare_{stamp}.csv")
    with open(path, "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    return path


def main():
    args = parse_args()
    depot = fetch_depot()
    pool = fetch_pickup_nodes()
    print(f"Depot        : {depot.get('depot_code')} ({depot.get('latitude')}, {depot.get('longitude')})")
    print(f"Node pool    : {len(pool)} unique real customer locations")
    print(f"Sizes        : {args.sizes}")
    print(f"Replicates   : {args.replicates} per size, {args.seeds} hybrid seeds each")
    print(f"OR-Tools     : {args.ortools_seconds:.1f}s budget, PATH_CHEAPEST_ARC + guided local search\n")

    oversized = [s for s in args.sizes if s > len(pool)]
    if oversized:
        print(f"Sizes {oversized} exceed the pool of {len(pool)} locations. Aborting.")
        return

    rows = []
    for size in args.sizes:
        for replicate in range(1, args.replicates + 1):
            jobs = _sample_instance(pool, size, replicate, args.base_seed)
            instance_rows = evaluate_instance(jobs, depot, size, replicate, args.seeds, args.ortools_seconds)
            rows.extend(instance_rows)
            gap = statistics.fmean(r["hybrid_gap_vs_ortools_pct"] for r in instance_rows)
            print(
                f"n {size:>3} rep {replicate} | "
                f"hybrid {statistics.fmean(r['duration_hybrid_min'] for r in instance_rows):>7.1f} min | "
                f"ortools {instance_rows[0]['duration_ortools_min']:>7.1f} min | "
                f"gap {gap:>+6.2f}%"
            )

    if not rows:
        return
    print(f"\nTravel matrix source : {rows[0]['travel_matrix_source']}")
    print(f"Runs                 : {len(rows)}")
    _summarize(rows)
    path = _write_csv(rows, args.out)
    print(f"\nCSV written to {path}")


if __name__ == "__main__":
    main()

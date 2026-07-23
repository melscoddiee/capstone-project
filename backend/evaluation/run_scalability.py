"""Scalability experiment: contribution of the GA stage versus instance size.

The main evaluation (run_eval.py) showed that on current client workloads a
route holds ~10 stops, where NN + 2-opt already lands near the optimum and the
GA stage adds ~1%. That per-size gain, however, grows with cluster size. This
experiment measures the relationship directly: it builds instances of
increasing size from REAL customer locations and runs the production routing
on each, isolating how much the GA stage contributes as routes grow.

Method
------
* Instance = depot + n pickup nodes sampled WITHOUT replacement from the pool
  of real, coordinate-valid pickup nodes (deduplicated by coordinate). Real
  locations keep the spatial distribution honest and guarantee the points are
  inside the OSRM road-network extract.
* Sampling is seeded per (n, replicate), so every instance is reproducible.
* Four methods over the SAME instance and the SAME travel matrix:
    - input order        : visit in sampled order (unoptimized reference)
    - nn                 : nearest-neighbour construction only
    - nn_2opt            : nearest neighbour + 2-opt (the hybrid's seed)
    - plain_ga           : GA from a random population, no 2-opt (ablation,
                           same loop as evaluation.harness._run_plain_ga)
    - hybrid             : the production run_ga_routing, verbatim
* nn and nn_2opt are deterministic; plain_ga and hybrid are evaluated over
  several seeds per instance.
* Consistency guard: the nn_2opt duration computed here must equal the
  nn_duration_min reported by the production code (same matrix, same
  operators). A mismatch aborts the run instead of producing silent nonsense.

Like run_eval.py this is read-only: nothing is persisted to the database.
Run inside the backend container so the OSRM travel matrix is used:

    docker exec backend python -m evaluation.run_scalability
"""

import argparse
import csv
import os
import random
import statistics
import sys
import time
from datetime import datetime

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.dirname(CURRENT_DIR)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.services.optimization.algorithms import (  # noqa: E402
    _nearest_neighbor_sequence,
    _route_cost_for_sequence,
    _two_opt_improve_sequence,
    run_ga_routing,
)
from app.services.route_runtime import build_travel_matrices  # noqa: E402
from evaluation.data_source import fetch_depot, fetch_pickup_nodes  # noqa: E402
from evaluation.harness import _run_plain_ga  # noqa: E402

DEFAULT_SIZES = [10, 15, 20, 30, 40, 50]
DEFAULT_REPLICATES = 5
DEFAULT_SEEDS = 5
DEFAULT_BASE_SEED = 2026
DEFAULT_OUTPUT_DIR = os.path.join(CURRENT_DIR, "results")

CONSISTENCY_TOLERANCE = 1e-6


def parse_args():
    parser = argparse.ArgumentParser(description="Measure GA-stage contribution as route size grows. Read-only.")
    parser.add_argument("--sizes", type=int, nargs="+", default=DEFAULT_SIZES, help="Instance sizes (stops per route).")
    parser.add_argument("--replicates", type=int, default=DEFAULT_REPLICATES, help="Sampled instances per size.")
    parser.add_argument("--seeds", type=int, default=DEFAULT_SEEDS, help="GA seeds per instance.")
    parser.add_argument("--base-seed", type=int, default=DEFAULT_BASE_SEED, help="Base seed for instance sampling.")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR, help="Directory for CSV output.")
    return parser.parse_args()


def _sample_instance(pool: list[dict], size: int, replicate: int, base_seed: int) -> list[dict]:
    sampler = random.Random(f"scalability-{base_seed}-N{size}-R{replicate}")
    nodes = sampler.sample(pool, size)

    return [
        {
            "id": node["id"],
            "job_code": f"SCAL-N{size}-R{replicate}-{index:03d}",
            "latitude": node["latitude"],
            "longitude": node["longitude"],
            "has_coordinates": True,
            "estimated_bag_count": 0,
        }
        for index, node in enumerate(nodes, start=1)
    ]


def _improvement(baseline: float, optimized: float) -> float:
    return round((baseline - optimized) / baseline * 100, 2) if baseline else 0.0


def evaluate_instance(jobs: list[dict], depot: dict, size: int, replicate: int, seeds: int) -> list[dict]:
    matrices = build_travel_matrices(depot, jobs)
    distance_matrix = matrices["distance_matrix"]
    duration_matrix = matrices["duration_matrix"]
    objective_matrix = matrices["objective_matrix"]
    job_count = len(jobs)

    input_sequence = list(range(job_count))
    nn_sequence = _nearest_neighbor_sequence(objective_matrix, job_count)
    nn_2opt_sequence, _ = _two_opt_improve_sequence(nn_sequence, objective_matrix)

    input_duration = _route_cost_for_sequence(input_sequence, duration_matrix)
    nn_duration = _route_cost_for_sequence(nn_sequence, duration_matrix)
    nn_2opt_duration = _route_cost_for_sequence(nn_2opt_sequence, duration_matrix)
    nn_2opt_distance = _route_cost_for_sequence(nn_2opt_sequence, distance_matrix)

    rows = []
    for seed in range(1, seeds + 1):
        seed_value = f"SCAL-N{size:03d}-R{replicate:02d}-S{seed:02d}"

        plain_started = time.perf_counter()
        plain_sequence = _run_plain_ga(objective_matrix, job_count, seed_value)
        plain_seconds = time.perf_counter() - plain_started
        plain_duration = _route_cost_for_sequence(plain_sequence, duration_matrix)
        plain_distance = _route_cost_for_sequence(plain_sequence, distance_matrix)

        hybrid_started = time.perf_counter()
        routing = run_ga_routing(cluster_jobs=jobs, depot=depot, seed_value=seed_value)
        hybrid_seconds = time.perf_counter() - hybrid_started
        hybrid_duration = routing["total_duration_min"]
        hybrid_distance = routing["total_distance_km"]

        # The production call builds its own travel matrix. If it disagrees with
        # the matrix used for the baselines, every comparison below is invalid.
        if routing.get("travel_matrix_source") != matrices.get("source"):
            raise RuntimeError(
                f"{seed_value}: matrix source mismatch "
                f"(baselines: {matrices.get('source')}, production: {routing.get('travel_matrix_source')})"
            )
        nn_reported = routing.get("nn_duration_min") or 0.0
        if abs(nn_reported - nn_2opt_duration) > CONSISTENCY_TOLERANCE:
            raise RuntimeError(
                f"{seed_value}: NN+2-opt duration mismatch "
                f"(experiment: {nn_2opt_duration}, production: {nn_reported})"
            )

        rows.append(
            {
                "n_stops": size,
                "replicate": replicate,
                "seed": seed,
                "duration_input_order_min": round(input_duration, 2),
                "duration_nn_min": round(nn_duration, 2),
                "duration_nn_2opt_min": round(nn_2opt_duration, 2),
                "duration_plain_ga_min": round(plain_duration, 2),
                "duration_hybrid_min": round(hybrid_duration, 2),
                "distance_nn_2opt_km": round(nn_2opt_distance, 3),
                "distance_plain_ga_km": round(plain_distance, 3),
                "distance_hybrid_km": round(hybrid_distance, 3),
                "hybrid_gain_vs_nn_2opt_pct": _improvement(nn_2opt_duration, hybrid_duration),
                "hybrid_gain_vs_plain_ga_pct": _improvement(plain_duration, hybrid_duration),
                "nn_2opt_gain_vs_nn_pct": _improvement(nn_duration, nn_2opt_duration),
                "selected_method": routing.get("selected_method"),
                "ga_selected": 1 if routing.get("selected_method") in {"ga_plus_2opt", "ga_plus_hybrid_local_search"} else 0,
                "travel_matrix_source": matrices.get("source"),
                "objective_metric": matrices.get("objective"),
                "plain_ga_seconds": round(plain_seconds, 3),
                "hybrid_seconds": round(hybrid_seconds, 3),
            }
        )

    return rows


def _summarize(rows: list[dict]):
    grouped = {}
    for row in rows:
        grouped.setdefault(row["n_stops"], []).append(row)

    print("\nGA-stage contribution by instance size")
    header = (
        f"  {'n':>4} | {'hybrid vs NN+2opt':>22} | {'hybrid vs plain GA':>22} | "
        f"{'GA kept':>8} | {'hybrid s':>9}"
    )
    print(header)
    print("  " + "-" * (len(header) - 2))

    for size in sorted(grouped):
        size_rows = grouped[size]
        vs_nn = [row["hybrid_gain_vs_nn_2opt_pct"] for row in size_rows]
        vs_plain = [row["hybrid_gain_vs_plain_ga_pct"] for row in size_rows]
        kept = sum(row["ga_selected"] for row in size_rows)
        seconds = [row["hybrid_seconds"] for row in size_rows]
        print(
            f"  {size:>4} | "
            f"{statistics.fmean(vs_nn):>8.2f}% sd {statistics.pstdev(vs_nn):>6.2f} | "
            f"{statistics.fmean(vs_plain):>8.2f}% sd {statistics.pstdev(vs_plain):>6.2f} | "
            f"{kept:>3}/{len(size_rows):<3} | "
            f"{statistics.fmean(seconds):>8.2f}s"
        )


def _write_csv(rows: list[dict], output_dir: str) -> str:
    os.makedirs(output_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    path = os.path.join(output_dir, f"scalability_{stamp}.csv")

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
    print(f"Replicates   : {args.replicates} per size, {args.seeds} GA seeds each\n")

    oversized = [size for size in args.sizes if size > len(pool)]
    if oversized:
        print(f"Sizes {oversized} exceed the pool of {len(pool)} unique locations. Aborting.")
        return

    rows = []
    for size in args.sizes:
        for replicate in range(1, args.replicates + 1):
            jobs = _sample_instance(pool, size, replicate, args.base_seed)
            instance_rows = evaluate_instance(jobs, depot, size, replicate, args.seeds)
            rows.extend(instance_rows)

            vs_nn = statistics.fmean(row["hybrid_gain_vs_nn_2opt_pct"] for row in instance_rows)
            vs_plain = statistics.fmean(row["hybrid_gain_vs_plain_ga_pct"] for row in instance_rows)
            print(
                f"n {size:>3} rep {replicate} | "
                f"NN+2opt {instance_rows[0]['duration_nn_2opt_min']:>7.1f} min | "
                f"hybrid {statistics.fmean(r['duration_hybrid_min'] for r in instance_rows):>7.1f} min | "
                f"vs NN+2opt {vs_nn:>5.2f}% | vs plainGA {vs_plain:>6.2f}% | "
                f"GA kept {sum(r['ga_selected'] for r in instance_rows)}/{len(instance_rows)}"
            )

    if not rows:
        return

    print(f"\nTravel matrix source : {rows[0]['travel_matrix_source']}")
    print(f"Objective metric     : {rows[0]['objective_metric']}")
    print(f"Runs                 : {len(rows)}")
    _summarize(rows)

    path = _write_csv(rows, args.out)
    print(f"\nCSV written to {path}")


if __name__ == "__main__":
    main()

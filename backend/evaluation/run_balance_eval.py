"""Trade-off evaluation for the assignment-level GA (balance_ga.py).

For every service date this runs the production clustering once, then compares:

* baseline      — K-Means assignment as-is (the current system)
* lambda = L    — assignment refined by the multi-criteria GA, for each L in
                  the sweep; L is the weight of load balance in the fitness
                  (minutes per bag of stdev). L = 0 optimizes duration only.

Every scenario is finished with the production hybrid GA routing per route, so
the reported durations come from the same code that serves live optimization.
Read-only: nothing is persisted. Run inside the backend container:

    docker exec backend python -m evaluation.run_balance_eval --service-date 2026-06-11
"""

import argparse
import csv
import os
import statistics
import sys
import time
from copy import deepcopy
from datetime import datetime

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.dirname(CURRENT_DIR)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.services.optimization.algorithms import run_ga_routing, run_kmeans_clustering  # noqa: E402
from app.services.optimization.balance_ga import (  # noqa: E402
    _assign_smallest_sufficient_vehicles,
    _job_bags,
    run_assignment_ga,
)
from app.services.route_runtime import build_travel_matrices  # noqa: E402
from evaluation.data_source import (  # noqa: E402
    fetch_depot,
    fetch_jobs_for_date,
    fetch_service_dates,
    fetch_vehicles,
)

DEFAULT_LAMBDAS = [0.0, 1.0, 2.0, 5.0, 10.0]
DEFAULT_SEEDS = 3
DEFAULT_OUTPUT_DIR = os.path.join(CURRENT_DIR, "results")


def parse_args():
    parser = argparse.ArgumentParser(description="Duration vs load-balance trade-off of the assignment GA. Read-only.")
    parser.add_argument("--service-date", action="append", default=[], help="Service date to evaluate. Repeat for multiple dates.")
    parser.add_argument("--all-dates", action="store_true", help="Evaluate every service date that has pickup jobs.")
    parser.add_argument("--lambdas", type=float, nargs="+", default=DEFAULT_LAMBDAS, help="Balance weights to sweep.")
    parser.add_argument("--vehicle-costs", type=float, nargs="+", default=[0.0], help="Vehicle dispatch costs (minutes-equivalent) to sweep.")
    parser.add_argument("--seeds", type=int, default=DEFAULT_SEEDS, help="Assignment GA seeds per scenario.")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR, help="Directory for CSV output.")
    return parser.parse_args()


def _route_all(route_jobs: list[list[dict]], depot: dict, run_id: str) -> dict:
    total_duration = 0.0
    total_distance = 0.0
    sources = set()

    for index, jobs in enumerate(route_jobs, start=1):
        if not jobs:
            continue
        routing = run_ga_routing(cluster_jobs=jobs, depot=depot, seed_value=f"{run_id}-CL-{index:03d}")
        total_duration += routing.get("total_duration_min") or 0.0
        total_distance += routing.get("total_distance_km") or 0.0
        sources.add(routing.get("travel_matrix_source") or "haversine")

    return {"duration_min": total_duration, "distance_km": total_distance, "sources": sources}


def _load_metrics(route_jobs: list[list[dict]], vehicle_pool: list[tuple]) -> dict:
    # Fairness is judged among the vehicles that actually dispatch; an emptied
    # route stays home and does not drag the statistics.
    used_jobs = [jobs for jobs in route_jobs if jobs]
    loads = [sum(_job_bags(job) for job in jobs) for jobs in used_jobs]
    assigned_vehicles = _assign_smallest_sufficient_vehicles(loads, list(vehicle_pool))
    violations = sum(1 for load, (_, capacity) in zip(loads, assigned_vehicles) if load > capacity)
    return {
        "bag_std": round(statistics.pstdev(loads), 2) if len(loads) > 1 else 0.0,
        "bag_max": max(loads) if loads else 0,
        "bag_min": min(loads) if loads else 0,
        "capacity_violations": violations,
    }


def evaluate_service_date(
    service_date: str,
    jobs: list[dict],
    vehicles: list[dict],
    depot: dict,
    lambdas: list[float],
    vehicle_costs: list[float],
    seeds: int,
) -> list[dict]:
    run_id = f"BAL-{service_date}"
    clusters = run_kmeans_clustering(jobs=deepcopy(jobs), vehicles=vehicles, run_id=run_id)
    if len(clusters) < 2:
        print(f"{service_date}: fewer than 2 routes, skipped.")
        return []

    vehicle_pool = [
        (vehicle.get("vehicle_code"), vehicle.get("capacity_bag") or 0)
        for vehicle in vehicles
    ]

    # One global matrix (depot + every coordinate job) shared by all scenarios.
    # Each coordinate job is tagged with its matrix row/column for balance_ga.
    coordinate_jobs = [job for cluster in clusters for job in cluster["jobs"] if job.get("has_coordinates")]
    for index, job in enumerate(coordinate_jobs, start=1):
        job["matrix_index"] = index
    matrices = build_travel_matrices(depot, coordinate_jobs)
    duration_matrix = matrices["duration_matrix"]

    rows = []

    def record(scenario: str, seed: int, route_jobs: list[list[dict]], extra: dict):
        routed = _route_all(route_jobs, depot, f"{run_id}-{scenario}-S{seed:02d}")
        rows.append(
            {
                "service_date": service_date,
                "scenario": scenario,
                "seed": seed,
                "routes": sum(1 for jobs_ in route_jobs if jobs_),
                "duration_min": round(routed["duration_min"], 2),
                "distance_km": round(routed["distance_km"], 3),
                **_load_metrics(route_jobs, vehicle_pool),
                "travel_matrix_source": "+".join(sorted(routed["sources"])),
                "global_matrix_source": matrices.get("source"),
                **extra,
            }
        )

    baseline_routes = [list(cluster["jobs"]) for cluster in clusters]
    record(
        "baseline", 0, baseline_routes,
        {"lambda_balance": "", "vehicle_cost": "", "moved_jobs": 0, "assignment_seconds": 0.0},
    )

    cost_cache: dict = {}
    for lambda_balance in lambdas:
        for vehicle_cost in vehicle_costs:
            scenario = f"lambda_{lambda_balance:g}"
            if vehicle_cost:
                scenario += f"_mu_{vehicle_cost:g}"
            for seed in range(1, seeds + 1):
                started = time.perf_counter()
                refined = run_assignment_ga(
                    clusters=clusters,
                    duration_matrix=duration_matrix,
                    lambda_balance=lambda_balance,
                    seed_value=f"{run_id}-L{lambda_balance}-M{vehicle_cost}-S{seed:02d}",
                    cost_cache=cost_cache,
                    vehicle_cost=vehicle_cost,
                    vehicle_capacities=[capacity for _, capacity in vehicle_pool],
                )
                elapsed = time.perf_counter() - started
                record(
                    scenario,
                    seed,
                    refined["route_jobs"],
                    {
                        "lambda_balance": lambda_balance,
                        "vehicle_cost": vehicle_cost,
                        "moved_jobs": refined["moved_jobs"],
                        "assignment_seconds": round(elapsed, 3),
                    },
                )

    return rows


def _summarize(rows: list[dict]):
    scenarios = []
    for row in rows:
        if row["scenario"] not in scenarios:
            scenarios.append(row["scenario"])

    print("\nDuration vs balance vs fleet trade-off (mean across dates and seeds)")
    print(f"  {'scenario':<18} | {'duration min':>12} | {'routes':>6} | {'bag std':>8} | {'max-min':>8} | {'moved':>6} | {'viol':>5}")
    print("  " + "-" * 82)
    for scenario in scenarios:
        scenario_rows = [row for row in rows if row["scenario"] == scenario]
        duration = statistics.fmean(row["duration_min"] for row in scenario_rows)
        routes = statistics.fmean(row["routes"] for row in scenario_rows)
        bag_std = statistics.fmean(row["bag_std"] for row in scenario_rows)
        spread = statistics.fmean(row["bag_max"] - row["bag_min"] for row in scenario_rows)
        moved = statistics.fmean(row["moved_jobs"] for row in scenario_rows)
        violations = sum(row["capacity_violations"] for row in scenario_rows)
        print(
            f"  {scenario:<18} | {duration:>12.1f} | {routes:>6.2f} | {bag_std:>8.2f} | {spread:>8.1f} | {moved:>6.1f} | {violations:>5}"
        )


def _write_csv(rows: list[dict], output_dir: str) -> str:
    os.makedirs(output_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    path = os.path.join(output_dir, f"balance_{stamp}.csv")

    with open(path, "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    return path


def main():
    args = parse_args()

    service_dates = args.service_date
    if args.all_dates:
        service_dates = [entry["service_date"] for entry in fetch_service_dates()]

    if not service_dates:
        print("No --service-date given. Use --all-dates, or run_eval.py --list-dates to see what is available.")
        return

    vehicles = fetch_vehicles()
    depot = fetch_depot()
    print(f"Vehicles : {len(vehicles)}")
    print(f"Lambdas  : {args.lambdas}, {args.seeds} seeds each\n")

    rows = []
    for service_date in service_dates:
        jobs = fetch_jobs_for_date(service_date)
        if not jobs:
            print(f"{service_date}: no pickup jobs, skipped.")
            continue

        date_rows = evaluate_service_date(service_date, jobs, vehicles, depot, args.lambdas, args.vehicle_costs, args.seeds)
        rows.extend(date_rows)

        baseline = next((row for row in date_rows if row["scenario"] == "baseline"), None)
        if baseline:
            print(
                f"{service_date} | baseline {baseline['duration_min']:>7.1f} min, bag std {baseline['bag_std']:>6.2f} | "
                + " | ".join(
                    f"L{row['lambda_balance']:g}: {row['duration_min']:.1f} min, std {row['bag_std']:.2f}"
                    for row in date_rows
                    if row["scenario"] != "baseline" and row["seed"] == 1
                )
            )

    if not rows:
        return

    print(f"\nGlobal matrix source : {rows[0]['global_matrix_source']}")
    print(f"Routing source       : {rows[0]['travel_matrix_source']}")
    print(f"Runs                 : {len(rows)}")
    _summarize(rows)

    path = _write_csv(rows, args.out)
    print(f"\nCSV written to {path}")


if __name__ == "__main__":
    main()

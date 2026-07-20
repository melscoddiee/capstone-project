"""Exact optimality-gap evaluation for the per-cluster routing step.

This module is intentionally read-only. It calls the production clustering and
routing functions, then compares each eligible route against a Held-Karp exact
TSP optimum over the same travel matrix. The goal is diagnostic: if the hybrid
route is already close to optimal inside each cluster, future improvement should
focus on cross-cluster assignment rather than tuning GA parameters.

Run inside the backend container so OSRM matrices are available:

    docker exec backend python -m evaluation.optimal_gap --service-date 2026-06-11
"""

from __future__ import annotations

import argparse
import csv
import math
import os
import statistics
import sys
import time
from datetime import datetime

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.dirname(CURRENT_DIR)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.services.optimization.algorithms import run_ga_routing, run_kmeans_clustering  # noqa: E402
from evaluation.data_source import fetch_depot, fetch_jobs_for_date, fetch_service_dates, fetch_vehicles  # noqa: E402

DEFAULT_OUTPUT_DIR = os.path.join(CURRENT_DIR, "results")
DEFAULT_MAX_STOPS = 16


def held_karp_route_cost(objective_matrix: list[list[float]], job_count: int) -> float:
    """Return the exact depot -> jobs -> depot optimum for a small TSP instance."""
    if job_count <= 0:
        return 0.0
    if job_count == 1:
        return objective_matrix[0][1] + objective_matrix[1][0]

    # State is (visited_job_mask, last_job_index) -> best cost ending at last.
    previous: dict[tuple[int, int], float] = {
        (1 << job_index, job_index): objective_matrix[0][job_index + 1]
        for job_index in range(job_count)
    }

    for subset_size in range(2, job_count + 1):
        current: dict[tuple[int, int], float] = {}

        for mask in range(1 << job_count):
            if mask.bit_count() != subset_size:
                continue

            for last in range(job_count):
                if not (mask & (1 << last)):
                    continue

                previous_mask = mask ^ (1 << last)
                best = math.inf

                for before_last in range(job_count):
                    if not (previous_mask & (1 << before_last)):
                        continue

                    candidate = previous.get((previous_mask, before_last), math.inf)
                    candidate += objective_matrix[before_last + 1][last + 1]
                    if candidate < best:
                        best = candidate

                current[(mask, last)] = best

        previous = current

    full_mask = (1 << job_count) - 1
    return min(
        previous[(full_mask, last)] + objective_matrix[last + 1][0]
        for last in range(job_count)
    )


def _pct_gap(candidate: float | None, optimum: float) -> float | None:
    if candidate is None or not optimum:
        return None
    return round((candidate - optimum) / optimum * 100, 4)


def _evaluate_route_gap(
    service_date: str,
    seed: int,
    cluster: dict,
    depot: dict,
    max_stops: int,
    cluster_index: int,
) -> dict:
    routing = run_ga_routing(
        cluster_jobs=cluster["jobs"],
        depot=depot,
        seed_value=f"GAP-{service_date}-S{seed:02d}-CL-{cluster_index:03d}",
    )
    coordinate_jobs = [job for job in cluster["jobs"] if job.get("has_coordinates")]
    job_count = len(coordinate_jobs)
    selected_cost = routing.get("selected_objective_cost")
    objective_matrix = (
        routing.get("duration_matrix")
        if routing.get("objective_metric") == "duration_min"
        else routing.get("distance_matrix")
    )
    objective_matrix = objective_matrix or []

    row = {
        "service_date": service_date,
        "seed": seed,
        "cluster_code": cluster.get("cluster_code"),
        "total_jobs": cluster.get("total_jobs"),
        "coordinate_jobs": job_count,
        "total_bag_count": cluster.get("total_bag_count"),
        "capacity_usage_pct": cluster.get("estimated_capacity_usage"),
        "cluster_radius_km": cluster.get("avg_cluster_radius_km"),
        "selected_method": routing.get("selected_method") or "trivial",
        "travel_matrix_source": routing.get("travel_matrix_source") or "none",
        "objective_metric": routing.get("objective_metric") or "duration_min",
        "selected_objective_cost": round(selected_cost, 4) if selected_cost is not None else None,
        "nn_objective_cost": round(routing["nn_objective_cost"], 4) if routing.get("nn_objective_cost") is not None else None,
        "ga_objective_cost": round(routing["ga_objective_cost"], 4) if routing.get("ga_objective_cost") is not None else None,
        "optimal_objective_cost": None,
        "selected_optimality_gap_pct": None,
        "nn_optimality_gap_pct": None,
        "ga_optimality_gap_pct": None,
        "absolute_gap": None,
        "held_karp_seconds": None,
        "status": "skipped",
    }

    if job_count <= 1:
        route_cost = routing.get("total_duration_min") if row["objective_metric"] == "duration_min" else routing.get("total_distance_km")
        route_cost = route_cost or 0.0
        row.update(
            {
                "selected_objective_cost": round(route_cost, 4),
                "optimal_objective_cost": round(route_cost, 4),
                "selected_optimality_gap_pct": 0.0,
                "nn_optimality_gap_pct": 0.0,
                "ga_optimality_gap_pct": 0.0,
                "absolute_gap": 0.0,
                "held_karp_seconds": 0.0,
                "status": "trivial",
            }
        )
        return row

    if job_count > max_stops:
        row["status"] = f"skipped_over_{max_stops}_stops"
        return row

    if len(objective_matrix) != job_count + 1:
        row["status"] = "skipped_missing_matrix"
        return row

    started_at = time.perf_counter()
    optimum = held_karp_route_cost(objective_matrix, job_count)
    elapsed = time.perf_counter() - started_at

    if selected_cost is None:
        selected_cost = routing.get("total_duration_min") if row["objective_metric"] == "duration_min" else routing.get("total_distance_km")

    row.update(
        {
            "optimal_objective_cost": round(optimum, 4),
            "selected_optimality_gap_pct": _pct_gap(selected_cost, optimum),
            "nn_optimality_gap_pct": _pct_gap(routing.get("nn_objective_cost"), optimum),
            "ga_optimality_gap_pct": _pct_gap(routing.get("ga_objective_cost"), optimum),
            "absolute_gap": round((selected_cost or 0.0) - optimum, 4),
            "held_karp_seconds": round(elapsed, 4),
            "status": "ok",
        }
    )
    return row


def evaluate_optimal_gaps(service_dates: list[str], seeds: int, max_stops: int) -> list[dict]:
    vehicles = fetch_vehicles()
    depot = fetch_depot()
    rows = []

    for service_date in service_dates:
        jobs = fetch_jobs_for_date(service_date)
        if not jobs:
            print(f"{service_date}: no pickup jobs, skipped.")
            continue

        for seed in range(1, seeds + 1):
            clusters = run_kmeans_clustering(
                jobs=[job.copy() for job in jobs],
                vehicles=vehicles,
                run_id=f"GAP-{service_date}-S{seed:02d}",
            )

            for index, cluster in enumerate(clusters, start=1):
                row = _evaluate_route_gap(service_date, seed, cluster, depot, max_stops, index)
                rows.append(row)

            ok_rows = [row for row in rows if row["service_date"] == service_date and row["seed"] == seed and row["status"] in {"ok", "trivial"}]
            skipped_count = sum(1 for row in rows if row["service_date"] == service_date and row["seed"] == seed and row["status"].startswith("skipped"))
            mean_gap = statistics.fmean(row["selected_optimality_gap_pct"] for row in ok_rows) if ok_rows else 0.0
            print(
                f"{service_date} seed {seed:>2} | "
                f"clusters {len(clusters):>2} | exact {len(ok_rows):>2} | skipped {skipped_count:>2} | "
                f"mean gap {mean_gap:>6.3f}%"
            )

    return rows


def _write_csv(rows: list[dict], output_dir: str) -> str:
    os.makedirs(output_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    path = os.path.join(output_dir, f"optimal_gap_{stamp}.csv")

    with open(path, "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    return path


def _print_summary(rows: list[dict]) -> None:
    exact_rows = [row for row in rows if row["status"] in {"ok", "trivial"}]
    skipped_rows = [row for row in rows if row["status"].startswith("skipped")]

    print("\nHeld-Karp optimality summary")
    print(f"  routes evaluated exactly : {len(exact_rows)}")
    print(f"  routes skipped           : {len(skipped_rows)}")
    if not exact_rows:
        return

    gaps = [row["selected_optimality_gap_pct"] for row in exact_rows if row["selected_optimality_gap_pct"] is not None]
    absolute_gaps = [row["absolute_gap"] for row in exact_rows if row["absolute_gap"] is not None]
    optimum_total = sum(row["optimal_objective_cost"] for row in exact_rows if row["optimal_objective_cost"] is not None)
    weighted_gap = sum(absolute_gaps) / optimum_total * 100 if optimum_total else 0.0
    print(f"  mean selected gap        : {statistics.fmean(gaps):.4f}%")
    print(f"  median selected gap      : {statistics.median(gaps):.4f}%")
    print(f"  weighted selected gap    : {weighted_gap:.4f}%")
    print(f"  max selected gap         : {max(gaps):.4f}%")
    print(f"  total absolute gap       : {sum(absolute_gaps):.4f}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Compare route optimizer output to exact Held-Karp optima.")
    parser.add_argument("--service-date", action="append", default=[], help="Service date to evaluate. Repeat for multiple dates.")
    parser.add_argument("--all-dates", action="store_true", help="Evaluate every service date with pickup jobs.")
    parser.add_argument("--seeds", type=int, default=1, help="Number of seeds per service date.")
    parser.add_argument("--max-stops", type=int, default=DEFAULT_MAX_STOPS, help="Largest cluster solved exactly.")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR, help="Directory for CSV output.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    service_dates = args.service_date
    if args.all_dates:
        service_dates = [entry["service_date"] for entry in fetch_service_dates()]

    if not service_dates:
        print("No --service-date given. Use --all-dates, or repeat --service-date.")
        return

    rows = evaluate_optimal_gaps(service_dates, args.seeds, args.max_stops)
    if not rows:
        return

    _print_summary(rows)
    path = _write_csv(rows, args.out)
    print(f"\nCSV written to {path}")


if __name__ == "__main__":
    main()

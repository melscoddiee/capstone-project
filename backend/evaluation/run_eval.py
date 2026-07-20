"""CLI for the read-only route optimization evaluation.

Run this inside the backend container so the OSRM travel matrix is used:

    docker exec backend python -m evaluation.run_eval --service-date 2026-06-11
"""

import argparse
import csv
import os
import statistics
import sys
from datetime import datetime

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_ROOT = os.path.dirname(CURRENT_DIR)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from evaluation.data_source import (  # noqa: E402
    fetch_depot,
    fetch_jobs_for_date,
    fetch_service_dates,
    fetch_vehicles,
)
from evaluation.harness import evaluate_date, evaluate_without_clustering  # noqa: E402

DEFAULT_OUTPUT_DIR = os.path.join(CURRENT_DIR, "results")

STABILITY_FIELDS = [
    "duration_selected_min",
    "duration_improvement_vs_nearest_neighbor_pct",
    "duration_improvement_vs_input_order_pct",
    "distance_selected_km",
    "distance_improvement_vs_input_order_pct",
    "total_seconds",
]

TOTAL_FIELDS = [
    "duration_no_clustering_min",
    "distance_no_clustering_km",
    "duration_plain_ga_min",
    "distance_plain_ga_km",
    "duration_input_order_min",
    "duration_nearest_neighbor_min",
    "duration_selected_min",
    "distance_input_order_km",
    "distance_nearest_neighbor_km",
    "distance_selected_km",
]


def parse_args():
    parser = argparse.ArgumentParser(description="Evaluate clustering + routing without writing to the database.")
    parser.add_argument("--service-date", action="append", default=[], help="Service date to evaluate. Repeat for multiple dates.")
    parser.add_argument("--all-dates", action="store_true", help="Evaluate every service date that has pickup jobs.")
    parser.add_argument("--seeds", type=int, default=1, help="Number of GA seeds per service date.")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR, help="Directory for CSV output.")
    parser.add_argument("--list-dates", action="store_true", help="Print available service dates and exit.")
    return parser.parse_args()


def _print_available_dates():
    dates = fetch_service_dates()
    print(f"{'service_date':<14}{'jobs':>6}{'bags':>7}")
    for entry in dates:
        print(f"{entry['service_date']:<14}{entry['total_jobs']:>6}{entry['total_bags']:>7}")
    print(f"\n{len(dates)} service dates available.")


def _stats(values: list[float]) -> dict:
    return {
        "mean": round(statistics.fmean(values), 3),
        "stdev": round(statistics.pstdev(values), 3) if len(values) > 1 else 0.0,
        "min": round(min(values), 3),
        "max": round(max(values), 3),
    }


def _summarize_per_date(rows: list[dict]) -> dict:
    # GA stability is only meaningful within a service date; pooling dates would
    # report the spread between workloads instead of the spread between seeds.
    grouped = {}
    for row in rows:
        grouped.setdefault(row["service_date"], []).append(row)

    summary = {}
    for service_date, date_rows in sorted(grouped.items()):
        summary[service_date] = {
            field: _stats([row[field] for row in date_rows if row.get(field) is not None])
            for field in STABILITY_FIELDS
            if any(row.get(field) is not None for row in date_rows)
        }

    return summary


def _summarize_overall(rows: list[dict]) -> dict:
    # Each service date is averaged over its seeds first, so the totals describe a
    # single operational pass over the evaluated period rather than one pass per seed.
    grouped = {}
    for row in rows:
        grouped.setdefault(row["service_date"], []).append(row)

    totals = {}
    for field in TOTAL_FIELDS:
        totals[field] = round(
            sum(statistics.fmean([row[field] for row in date_rows]) for date_rows in grouped.values()), 2
        )

    def _improvement(baseline_field: str, optimized_field: str) -> float:
        baseline = totals[baseline_field]
        return round((baseline - totals[optimized_field]) / baseline * 100, 2) if baseline else 0.0

    return {
        "service_dates": len(grouped),
        "pickup_jobs": sum(date_rows[0]["total_jobs"] for date_rows in grouped.values()),
        "routes_per_pass": sum(round(statistics.fmean([row["clusters"] for row in date_rows])) for date_rows in grouped.values()),
        **totals,
        "duration_improvement_vs_no_clustering_pct": _improvement("duration_no_clustering_min", "duration_selected_min"),
        "clustering_contribution_pct": _improvement("duration_no_clustering_min", "duration_input_order_min"),
        "hybrid_gain_vs_plain_ga_pct": _improvement("duration_plain_ga_min", "duration_selected_min"),
        "duration_improvement_vs_input_order_pct": _improvement("duration_input_order_min", "duration_selected_min"),
        "duration_improvement_vs_nearest_neighbor_pct": _improvement("duration_nearest_neighbor_min", "duration_selected_min"),
        "distance_improvement_vs_input_order_pct": _improvement("distance_input_order_km", "distance_selected_km"),
        "distance_improvement_vs_nearest_neighbor_pct": _improvement("distance_nearest_neighbor_km", "distance_selected_km"),
        "capacity_violations": sum(row["capacity_violations"] for row in rows),
        "ga_selected_routes": sum(row["ga_selected_routes"] for row in rows),
        "nn_fallback_routes": sum(row["nn_fallback_routes"] for row in rows),
        "trivial_routes": sum(row["trivial_routes"] for row in rows),
        "assignment_coverage_pct": round(statistics.fmean([row["assignment_coverage_pct"] for row in rows]), 2),
    }


def _write_csv(rows: list[dict], output_dir: str) -> str:
    os.makedirs(output_dir, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%dT%H%M%S")
    path = os.path.join(output_dir, f"evaluation_{stamp}.csv")

    with open(path, "w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    return path


def main():
    args = parse_args()

    if args.list_dates:
        _print_available_dates()
        return

    service_dates = args.service_date
    if args.all_dates:
        service_dates = [entry["service_date"] for entry in fetch_service_dates()]

    if not service_dates:
        print("No --service-date given. Use --all-dates, or --list-dates to see what is available.")
        return

    vehicles = fetch_vehicles()
    depot = fetch_depot()
    print(f"Vehicles : {len(vehicles)}")
    print(f"Depot    : {depot.get('depot_code')} ({depot.get('latitude')}, {depot.get('longitude')})\n")

    rows = []
    for service_date in service_dates:
        jobs = fetch_jobs_for_date(service_date)
        if not jobs:
            print(f"{service_date}: no pickup jobs, skipped.")
            continue

        unclustered = evaluate_without_clustering(jobs, vehicles, depot)

        for seed in range(1, args.seeds + 1):
            result = evaluate_date(service_date, seed, jobs, vehicles, depot, unclustered)
            rows.append(result)
            print(
                f"{service_date} seed {seed:>2} | "
                f"jobs {result['total_jobs']:>3} | "
                f"clusters {result['clusters']:>2} | "
                f"dur {result['duration_selected_min']:>8.1f} min | "
                f"vs NN {result['duration_improvement_vs_nearest_neighbor_pct']:>6.2f}% | "
                f"vs input {result['duration_improvement_vs_input_order_pct']:>6.2f}% | "
                f"dist {result['distance_selected_km']:>7.1f} km | "
                f"viol {result['capacity_violations']} | "
                f"{result['total_seconds']:>5.2f}s"
            )

    if not rows:
        return

    print(f"\nTravel matrix source : {rows[0]['travel_matrix_source']}")
    print(f"Runs                 : {len(rows)}")

    print("\nGA stability per service date (across seeds)")
    for service_date, fields in _summarize_per_date(rows).items():
        print(f"  {service_date}")
        for field, stats in fields.items():
            print(f"    {field:<38} mean {stats['mean']:>9} | sd {stats['stdev']:>7} | min {stats['min']:>9} | max {stats['max']:>9}")

    print("\nEnd-to-end result across all evaluated routes")
    for field, value in _summarize_overall(rows).items():
        print(f"  {field:<38} {value}")

    path = _write_csv(rows, args.out)
    print(f"\nCSV written to {path}")


if __name__ == "__main__":
    main()

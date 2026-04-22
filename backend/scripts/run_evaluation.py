import argparse
import os
import sys

from dotenv import load_dotenv


CURRENT_DIR = os.path.dirname(__file__)
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_ROOT, ".env")

if BACKEND_ROOT not in sys.path:
    sys.path.append(BACKEND_ROOT)
if CURRENT_DIR not in sys.path:
    sys.path.append(CURRENT_DIR)

load_dotenv(ENV_PATH)

from app.services.optimization_service import (  # noqa: E402
    create_optimization_run,
    generate_clusters_for_run,
    optimize_run,
)
from evaluate_optimization import evaluate, evaluate_with_stops  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Run route optimization and print cluster/GA evaluation metrics."
    )
    parser.add_argument(
        "--service-date",
        required=True,
        help="Service date to evaluate, for example 2026-04-12",
    )
    parser.add_argument(
        "--trigger-type",
        default="manual",
        choices=["manual", "batch"],
        help="Trigger type used when creating the optimization run.",
    )
    parser.add_argument(
        "--force-run",
        action="store_true",
        help="Allow evaluation even when demand exceeds total vehicle capacity.",
    )
    parser.add_argument(
        "--job-code",
        action="append",
        default=[],
        help="Optional specific job code to include. Repeat this flag for multiple jobs.",
    )
    parser.add_argument(
        "--show-stops",
        action="store_true",
        help="Print stop-by-stop route details after the evaluation summary.",
    )
    return parser.parse_args()


def main():
    args = parse_args()

    print("\n========================================")
    print("ROUTE OPTIMIZATION ENGINE EVALUATION")
    print("========================================")
    print(f"Service Date : {args.service_date}")
    print(f"Trigger Type : {args.trigger_type}")
    print(f"Force Run    : {args.force_run}")
    print(f"Job Codes    : {', '.join(args.job_code) if args.job_code else 'All waiting jobs'}")

    run = create_optimization_run(
        service_date=args.service_date,
        trigger_type=args.trigger_type,
        job_codes=args.job_code,
        force_run=args.force_run,
    )
    print(f"\nCreated Run  : {run['run_code']}")
    print(f"Total Jobs   : {run['total_jobs']}")

    clustered_run = generate_clusters_for_run(run["run_id"])
    print(f"Clusters     : {clustered_run['total_clusters']}")

    optimized_run = optimize_run(run["run_id"])
    print(f"Routes       : {optimized_run['total_routes']}")

    if optimized_run.get("clustering_summary"):
        summary = optimized_run["clustering_summary"]
        print("\nClustering Summary")
        print(f" - Coordinate Coverage : {summary.get('coordinate_coverage_ratio', 0) * 100:.1f}%")
        print(f" - Avg Cluster Radius  : {summary.get('average_cluster_radius_km', 0)} km")
        print(f" - Avg Capacity Usage  : {summary.get('average_capacity_usage', 0)}%")
        print(f" - Overloaded Clusters : {summary.get('overloaded_clusters', 0)}")

    if optimized_run.get("optimization_summary"):
        summary = optimized_run["optimization_summary"]
        print("\nOptimization Summary")
        print(f" - Total Distance      : {summary.get('total_distance_km', 0)} km")
        print(f" - Total Duration      : {summary.get('total_estimated_duration_min', 0)} min")
        print(f" - Total Fuel          : {summary.get('total_estimated_fuel_l', 0)} L")

    if args.show_stops:
        evaluate_with_stops(optimized_run)
    else:
        evaluate(optimized_run)


if __name__ == "__main__":
    main()

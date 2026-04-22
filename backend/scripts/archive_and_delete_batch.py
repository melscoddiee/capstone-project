import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv


CURRENT_DIR = os.path.dirname(__file__)
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_ROOT, ".env")
ARCHIVE_DIR = os.path.join(BACKEND_ROOT, "archives", "dummy_batches")
PAGE_SIZE = 1000
CHUNK_SIZE = 200

if BACKEND_ROOT not in sys.path:
    sys.path.append(BACKEND_ROOT)

load_dotenv(ENV_PATH)

from app.core.supabase_client import supabase_admin  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Archive one service-date batch to JSON, then optionally delete it safely."
    )
    parser.add_argument(
        "--service-date",
        default="2026-04-12",
        help="Target batch service date in YYYY-MM-DD format.",
    )
    parser.add_argument(
        "--output-dir",
        default=ARCHIVE_DIR,
        help="Directory to store the archive JSON.",
    )
    parser.add_argument(
        "--delete",
        action="store_true",
        help="After archiving successfully, delete the batch and all related optimization outputs.",
    )
    return parser.parse_args()


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def fetch_all_rows(table_name: str, select_query: str = "*", filters=None, order_by: str | None = None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)
        if filters:
            for filter_type, column_name, value in filters:
                if filter_type == "eq":
                    query = query.eq(column_name, value)
                elif filter_type == "in":
                    query = query.in_(column_name, value)
        if order_by:
            query = query.order(order_by)

        response = query.execute()
        batch = response.data or []
        rows.extend(batch)
        if len(batch) < PAGE_SIZE:
            break
        start += PAGE_SIZE

    return rows


def fetch_rows_by_ids(table_name: str, column_name: str, ids: list[str], select_query: str = "*"):
    if not ids:
        return []

    rows = []
    for start in range(0, len(ids), CHUNK_SIZE):
        chunk = ids[start : start + CHUNK_SIZE]
        response = (
            supabase_admin.table(table_name)
            .select(select_query)
            .in_(column_name, chunk)
            .execute()
        )
        rows.extend(response.data or [])
    return rows


def delete_rows_by_ids(table_name: str, column_name: str, ids: list[str]):
    if not ids:
        return 0

    deleted = 0
    for start in range(0, len(ids), CHUNK_SIZE):
        chunk = ids[start : start + CHUNK_SIZE]
        (
            supabase_admin.table(table_name)
            .delete()
            .in_(column_name, chunk)
            .execute()
        )
        deleted += len(chunk)
    return deleted


def build_archive_payload(service_date: str):
    pickup_jobs = fetch_all_rows(
        "pickup_jobs",
        filters=[("eq", "service_date", service_date)],
        order_by="job_code",
    )
    pickup_job_ids = [row["id"] for row in pickup_jobs]

    optimization_runs = fetch_all_rows(
        "optimization_runs",
        filters=[("eq", "service_date", service_date)],
        order_by="run_code",
    )
    run_ids = [row["id"] for row in optimization_runs]

    optimization_run_jobs = fetch_rows_by_ids("optimization_run_jobs", "optimization_run_id", run_ids)
    optimization_audit_logs = fetch_rows_by_ids("optimization_audit_logs", "optimization_run_id", run_ids)
    clusters = fetch_rows_by_ids("clusters", "optimization_run_id", run_ids)
    routes = fetch_rows_by_ids("routes", "optimization_run_id", run_ids)

    cluster_ids = [row["id"] for row in clusters]
    route_ids = [row["id"] for row in routes]

    cluster_jobs = fetch_rows_by_ids("cluster_jobs", "cluster_id", cluster_ids)
    route_stops = fetch_rows_by_ids("route_stops", "route_id", route_ids)

    return {
        "archived_at": now_iso(),
        "service_date": service_date,
        "summary": {
            "pickup_jobs": len(pickup_jobs),
            "optimization_runs": len(optimization_runs),
            "optimization_run_jobs": len(optimization_run_jobs),
            "optimization_audit_logs": len(optimization_audit_logs),
            "clusters": len(clusters),
            "cluster_jobs": len(cluster_jobs),
            "routes": len(routes),
            "route_stops": len(route_stops),
        },
        "data": {
            "pickup_jobs": pickup_jobs,
            "optimization_runs": optimization_runs,
            "optimization_run_jobs": optimization_run_jobs,
            "optimization_audit_logs": optimization_audit_logs,
            "clusters": clusters,
            "cluster_jobs": cluster_jobs,
            "routes": routes,
            "route_stops": route_stops,
        },
        "delete_plan": {
            "pickup_job_ids": pickup_job_ids,
            "run_ids": run_ids,
            "cluster_ids": cluster_ids,
            "route_ids": route_ids,
        },
    }


def write_archive_file(output_dir: str, payload: dict):
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    archive_path = os.path.join(output_dir, f"batch_{payload['service_date']}_{timestamp}.json")
    with open(archive_path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2, ensure_ascii=True)
    return archive_path


def delete_batch(payload: dict):
    plan = payload["delete_plan"]
    counts = {}

    counts["route_stops"] = delete_rows_by_ids("route_stops", "route_id", plan["route_ids"])
    counts["routes"] = delete_rows_by_ids("routes", "id", plan["route_ids"])
    counts["cluster_jobs"] = delete_rows_by_ids("cluster_jobs", "cluster_id", plan["cluster_ids"])
    counts["clusters"] = delete_rows_by_ids("clusters", "id", plan["cluster_ids"])
    counts["optimization_audit_logs"] = delete_rows_by_ids("optimization_audit_logs", "optimization_run_id", plan["run_ids"])
    counts["optimization_run_jobs"] = delete_rows_by_ids("optimization_run_jobs", "optimization_run_id", plan["run_ids"])
    counts["optimization_runs"] = delete_rows_by_ids("optimization_runs", "id", plan["run_ids"])
    counts["pickup_jobs"] = delete_rows_by_ids("pickup_jobs", "id", plan["pickup_job_ids"])

    return counts


def main():
    args = parse_args()
    payload = build_archive_payload(args.service_date)
    archive_path = write_archive_file(args.output_dir, payload)

    print("\n========================================")
    print("BATCH ARCHIVE")
    print("========================================")
    print(f"Service Date     : {args.service_date}")
    print(f"Archive File     : {archive_path}")
    print(f"Mode             : {'ARCHIVE + DELETE' if args.delete else 'ARCHIVE ONLY'}")
    print("\nArchive Summary")
    for key, count in payload["summary"].items():
        print(f" - {key}: {count}")

    if not args.delete:
        print("\nNo rows deleted. Re-run with --delete after reviewing the archive.")
        return

    delete_counts = delete_batch(payload)
    print("\nDelete Summary")
    for key, count in delete_counts.items():
        print(f" - {key}: {count}")


if __name__ == "__main__":
    main()

import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv


CURRENT_DIR = os.path.dirname(__file__)
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_ROOT, ".env")
CHUNK_SIZE = 200
RESTORE_ORDER = [
    "pickup_jobs",
    "optimization_runs",
    "optimization_run_jobs",
    "optimization_audit_logs",
    "clusters",
    "cluster_jobs",
    "routes",
    "route_stops",
]

if BACKEND_ROOT not in sys.path:
    sys.path.append(BACKEND_ROOT)

load_dotenv(ENV_PATH)

from app.core.supabase_client import supabase_admin  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Restore an archived batch JSON back into Supabase."
    )
    parser.add_argument(
        "--archive-file",
        required=True,
        help="Absolute or relative path to the archive JSON file created by archive_and_delete_batch.py.",
    )
    parser.add_argument(
        "--write",
        action="store_true",
        help="Actually restore the archived rows. Default is dry-run.",
    )
    return parser.parse_args()


def load_archive(path: str):
    archive_path = Path(path).expanduser()
    if not archive_path.is_absolute():
        archive_path = Path(BACKEND_ROOT) / archive_path

    with open(archive_path, "r", encoding="utf-8") as handle:
        payload = json.load(handle)

    return archive_path, payload


def upsert_rows_in_chunks(table_name: str, rows: list[dict], chunk_size: int = CHUNK_SIZE):
    if not rows:
        return 0

    affected = 0
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        (
            supabase_admin.table(table_name)
            .upsert(chunk, on_conflict="id")
            .execute()
        )
        affected += len(chunk)
    return affected


def main():
    args = parse_args()
    archive_path, payload = load_archive(args.archive_file)
    service_date = payload.get("service_date", "-")
    summary = payload.get("summary", {})
    data = payload.get("data", {})

    print("\n========================================")
    print("BATCH ARCHIVE RESTORE")
    print("========================================")
    print(f"Archive File      : {archive_path}")
    print(f"Service Date      : {service_date}")
    print(f"Mode              : {'WRITE' if args.write else 'DRY RUN'}")
    print("\nArchive Contents")
    for table_name in RESTORE_ORDER:
        print(f" - {table_name}: {summary.get(table_name, len(data.get(table_name, [])))}")

    if not args.write:
        print("\nNo rows restored. Re-run with --write after reviewing the archive.")
        return

    restored_counts = {}
    for table_name in RESTORE_ORDER:
        rows = data.get(table_name, [])
        restored_counts[table_name] = upsert_rows_in_chunks(table_name, rows)

    print("\nRestore Summary")
    for table_name in RESTORE_ORDER:
        print(f" - {table_name}: {restored_counts.get(table_name, 0)}")


if __name__ == "__main__":
    main()

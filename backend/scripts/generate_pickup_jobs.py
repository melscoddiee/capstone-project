import argparse
import os
import sys

from dotenv import load_dotenv


CURRENT_DIR = os.path.dirname(__file__)
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_ROOT, ".env")

if BACKEND_ROOT not in sys.path:
    sys.path.append(BACKEND_ROOT)

load_dotenv(ENV_PATH)

from app.services.pickup_generation_service import generate_pickup_jobs_for_date  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Generate pickup_jobs for a service date from pickup_nodes + pickup_node_schedules + pickup_node_metadata."
    )
    parser.add_argument("--service-date", required=True, help="Target service date in YYYY-MM-DD format.")
    parser.add_argument(
        "--write",
        action="store_true",
        help="Actually insert generated jobs into the database. Default is dry-run.",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    result = generate_pickup_jobs_for_date(args.service_date, write=args.write)

    print("\n========================================")
    print("PICKUP JOB GENERATOR")
    print("========================================")
    print(f"Service Date       : {result['service_date']}")
    print(f"Weekday            : {result['weekday']}")
    print(f"Metadata Rows      : {result['metadata_rows']}")
    print(f"Existing Jobs      : {result['existing_jobs']}")
    print(f"New Due Jobs       : {result['new_due_jobs']}")
    print(f"Mode               : {'WRITE' if args.write else 'DRY RUN'}")
    print("\nSkipped Summary")
    for key, count in sorted(result["skipped"].items(), key=lambda item: item[0]):
        print(f" - {key}: {count}")

    if result["generated_job_codes"]:
        print("\nSample Generated Jobs")
        for job_code in result["generated_job_codes"][:10]:
            print(f" - {job_code}")

    if not args.write:
        print("\nNo rows written. Re-run with --write to insert pickup_jobs.")
        return

    print(f"\nInserted {result['inserted_count']} pickup_jobs into the database.")


if __name__ == "__main__":
    main()

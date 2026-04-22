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

from app.services.pickup_service import validate_pickup_batch  # noqa: E402


def parse_args():
    parser = argparse.ArgumentParser(
        description="Validate an existing pickup_jobs batch by service_date."
    )
    parser.add_argument(
        "--service-date",
        required=True,
        help="Target service date in YYYY-MM-DD format.",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    result = validate_pickup_batch(args.service_date)

    print("\n========================================")
    print("PICKUP BATCH VALIDATION")
    print("========================================")
    print(f"Service Date     : {args.service_date}")
    print(f"Validated Jobs   : {result['total_queued']}")
    print(f"Message          : {result['message']}")

    if result["queued_job_codes"]:
        print("\nValidated Job Sample")
        for job_code in result["queued_job_codes"][:10]:
            print(f" - {job_code}")


if __name__ == "__main__":
    main()

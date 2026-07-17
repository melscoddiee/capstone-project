import argparse
import csv
import json
import os
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv


CURRENT_DIR = os.path.dirname(__file__)
BACKEND_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
ENV_PATH = os.path.join(BACKEND_ROOT, ".env")

if BACKEND_ROOT not in sys.path:
    sys.path.append(BACKEND_ROOT)

load_dotenv(ENV_PATH)

from app.core.supabase_client import supabase_admin  # noqa: E402


PAGE_SIZE = 1000
VALID_WEEKDAYS = {
    "monday": "Monday",
    "tuesday": "Tuesday",
    "wednesday": "Wednesday",
    "thursday": "Thursday",
    "friday": "Friday",
    "saturday": "Saturday",
    "sunday": "Sunday",
    "thrusday": "Thursday",
}
CONTAINER_FIELD_MAP = {
    "Merah L": "merah_l",
    "Hijau L": "hijau_l",
    "Merah M": "merah_m",
    "Hijau M": "hijau_m",
    "Hitam XL": "hitam_xl",
    "Bucket 20L": "bucket_20l",
}
# Bobot "setara M" (capacity_equivalent_m) PER BIN. Katalog paket non-organik
# mendefinisikan capacity_equivalent_m per SET: M=2, L=4, XL=12. Satu set M/L =
# 2 bin (merah + hijau), jadi per bin = setengahnya (M=1, L=2). Set XL = 1 bin
# hitam, jadi per bin = 12. Bucket 20L (organik) tidak dihitung di sini.
CONTAINER_WEIGHT_MAP = {
    "Merah M": 1,
    "Hijau M": 1,
    "Merah L": 2,
    "Hijau L": 2,
    "Hitam XL": 12,
}


def parse_args():
    parser = argparse.ArgumentParser(
        description="Import client master data and schedule CSVs into staging tables, then sync pickup_node_metadata."
    )
    parser.add_argument(
        "--master-csv",
        default="/Users/mels/Downloads/master_data.csv - Sheet1.csv",
        help="Path to the client master data CSV.",
    )
    parser.add_argument(
        "--schedule-csv",
        default="/Users/mels/Downloads/pickup_node_schedules_final - pickup_node_schedules_final.csv",
        help="Path to the client schedule CSV.",
    )
    parser.add_argument(
        "--write",
        action="store_true",
        help="Actually insert into staging tables and sync pickup_node_metadata. Default is dry-run.",
    )
    return parser.parse_args()


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)
        if order_by:
            query = query.order(order_by)

        response = query.execute()
        batch = response.data or []
        rows.extend(batch)
        if len(batch) < PAGE_SIZE:
            break
        start += PAGE_SIZE

    return rows


def insert_rows_in_chunks(table_name: str, rows: list[dict], chunk_size: int = 200):
    inserted = []
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        response = supabase_admin.table(table_name).insert(chunk).execute()
        inserted.extend(response.data or [])
    return inserted


def upsert_rows_in_chunks(table_name: str, rows: list[dict], on_conflict: str, chunk_size: int = 200):
    upserted = []
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        response = (
            supabase_admin.table(table_name)
            .upsert(chunk, on_conflict=on_conflict)
            .execute()
        )
        upserted.extend(response.data or [])
    return upserted


def parse_client_date(value: str | None):
    text = (value or "").strip()
    if not text or text in {"00/00/0000", "-", "nan"}:
        return None
    try:
        return datetime.strptime(text, "%d/%m/%Y").date().isoformat()
    except ValueError:
        return None


def safe_int(value):
    text = str(value or "").strip()
    if not text or text.lower() == "nan":
        return 0
    try:
        return int(float(text))
    except ValueError:
        return 0


def add_months_iso(start_date_iso: str | None, months: int):
    if not start_date_iso or months <= 0:
        return None
    anchor = datetime.strptime(start_date_iso, "%Y-%m-%d").date()
    year = anchor.year + (anchor.month - 1 + months) // 12
    month = (anchor.month - 1 + months) % 12 + 1
    month_lengths = [
        31,
        29 if year % 4 == 0 and (year % 100 != 0 or year % 400 == 0) else 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ]
    day = min(anchor.day, month_lengths[month - 1])
    return anchor.replace(year=year, month=month, day=day).isoformat()


def normalize_weekday(raw_value: str | None):
    text = (raw_value or "").strip()
    normalized = VALID_WEEKDAYS.get(text.lower())
    return normalized


def estimate_bag_count(row: dict):
    # Demand rute = "setara M" (volume-weighted), bukan jumlah wadah mentah.
    # Lama: Σ jumlah wadah (M=L=XL dihitung 1). Baru: Σ (jumlah wadah × bobot ukuran).
    total = sum(
        max(safe_int(row.get(field)), 0) * weight
        for field, weight in CONTAINER_WEIGHT_MAP.items()
    )
    return total or 1


def load_csv_rows(path: str):
    with open(path, newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        return list(reader), reader.fieldnames or []


def build_node_maps():
    nodes = fetch_all_rows("pickup_nodes", "id,node_code,legacy_node_id")
    by_legacy = defaultdict(list)
    for node in nodes:
        legacy = str(node.get("legacy_node_id") or "").strip()
        if legacy:
            by_legacy[legacy].append(node)
    return nodes, by_legacy


def main():
    args = parse_args()
    master_rows, _ = load_csv_rows(args.master_csv)
    schedule_rows, _ = load_csv_rows(args.schedule_csv)
    _, nodes_by_legacy = build_node_maps()

    import_batch_id = None
    master_stage_rows = []
    schedule_stage_rows = []
    metadata_upserts = []
    report = Counter()

    for index, row in enumerate(master_rows, start=2):
        payload_json = json.loads(json.dumps(row))
        legacy_node_id = str(row.get("ID") or "").strip()
        source_file_name = Path(args.master_csv).name
        master_stage_rows.append(
            {
                "source_file_name": source_file_name,
                "source_row_number": index,
                "client_code": (row.get("Kode") or "").strip() or None,
                "legacy_node_id": legacy_node_id or None,
                "customer_name": (row.get("Nama") or "").strip() or None,
                "frequency_per_period": (row.get("Freq/Week") or "").strip() or None,
                "trayek_1": (row.get("Trayek ke-1") or "").strip() or None,
                "trayek_2": (row.get("Trayek ke-2") or "").strip() or None,
                "trayek_3": (row.get("Trayek ke-3") or "").strip() or None,
                "trayek_4": (row.get("Trayek ke-4") or "").strip() or None,
                "trayek_5": (row.get("Trayek ke-5") or "").strip() or None,
                "trayek_6": (row.get("Trayek ke-6") or "").strip() or None,
                "latitude": (row.get("Latitude") or "").strip() or None,
                "longitude": (row.get("Longitude") or "").strip() or None,
                "start_date_raw": (row.get("Start date") or "").strip() or None,
                "due_date_raw": (row.get("Due Date") or "").strip() or None,
                "subscription_package_months_raw": (row.get("Paket Langganan (Bulan)") or "").strip() or None,
                "merah_l_raw": (row.get("Merah L") or "").strip() or None,
                "hijau_l_raw": (row.get("Hijau L") or "").strip() or None,
                "merah_m_raw": (row.get("Merah M") or "").strip() or None,
                "hijau_m_raw": (row.get("Hijau M") or "").strip() or None,
                "hitam_xl_raw": (row.get("Hitam XL") or "").strip() or None,
                "bucket_20l_raw": (row.get("Bucket 20L") or "").strip() or None,
                "service_raw": (row.get("Service") or "").strip() or None,
                "raw_payload_json": payload_json,
            }
        )

        matches = nodes_by_legacy.get(legacy_node_id, [])
        if not legacy_node_id:
            report["master_missing_legacy_id"] += 1
            continue
        if not matches:
            report["master_missing_node_match"] += 1
            continue
        if len(matches) > 1:
            report["master_ambiguous_legacy_match"] += 1
            continue

        start_date = parse_client_date(row.get("Start date"))
        due_date = parse_client_date(row.get("Due Date"))
        package_months = safe_int(row.get("Paket Langganan (Bulan)"))
        derived_end_date = due_date or add_months_iso(start_date, package_months)

        metadata_upserts.append(
            {
                "pickup_node_id": matches[0]["id"],
                "legacy_node_id": legacy_node_id,
                "client_code": (row.get("Kode") or "").strip() or None,
                "subscription_frequency": (row.get("Freq/Week") or "").strip() or None,
                "subscription_start_date": start_date,
                "subscription_due_date": due_date,
                "derived_subscription_end_date": derived_end_date,
                "subscription_package_months": package_months or None,
                "trayek_1": (row.get("Trayek ke-1") or "").strip() or None,
                "trayek_2": (row.get("Trayek ke-2") or "").strip() or None,
                "trayek_3": (row.get("Trayek ke-3") or "").strip() or None,
                "trayek_4": (row.get("Trayek ke-4") or "").strip() or None,
                "trayek_5": (row.get("Trayek ke-5") or "").strip() or None,
                "trayek_6": (row.get("Trayek ke-6") or "").strip() or None,
                "merah_l": safe_int(row.get("Merah L")) or None,
                "hijau_l": safe_int(row.get("Hijau L")) or None,
                "merah_m": safe_int(row.get("Merah M")) or None,
                "hijau_m": safe_int(row.get("Hijau M")) or None,
                "hitam_xl": safe_int(row.get("Hitam XL")) or None,
                "bucket_20l": safe_int(row.get("Bucket 20L")) or None,
                "estimated_bag_count_default": estimate_bag_count(row),
                "service_type_source": (row.get("Service") or "").strip() or None,
                "source_file_name": source_file_name,
                "source_row_number": index,
                "raw_master_payload_json": payload_json,
                "source_last_synced_at": now_iso(),
                "updated_at": now_iso(),
            }
        )
        report["metadata_ready"] += 1

    for index, row in enumerate(schedule_rows, start=2):
        legacy_node_id = str(row.get("node_id") or "").strip()
        pickup_day_raw = (row.get("pickup_day") or "").strip()
        normalized_day = normalize_weekday(pickup_day_raw)
        if normalized_day:
            report["schedule_valid_rows"] += 1
        else:
            report["schedule_invalid_pickup_day"] += 1

        schedule_stage_rows.append(
            {
                "source_file_name": Path(args.schedule_csv).name,
                "source_row_number": index,
                "legacy_node_id": legacy_node_id or None,
                "node_code": (row.get("node_code") or "").strip() or None,
                "pickup_day_raw": pickup_day_raw or None,
                "pickup_day_normalized": normalized_day,
                "active_raw": (row.get("active") or "").strip() or None,
                "raw_payload_json": json.loads(json.dumps(row)),
            }
        )

    print("\n========================================")
    print("CLIENT REFERENCE IMPORT")
    print("========================================")
    print(f"Master CSV rows         : {len(master_rows)}")
    print(f"Schedule CSV rows       : {len(schedule_rows)}")
    print(f"Metadata upserts ready  : {len(metadata_upserts)}")
    print(f"Mode                    : {'WRITE' if args.write else 'DRY RUN'}")
    print("\nAudit Summary")
    for key, count in report.most_common():
        print(f" - {key}: {count}")

    if metadata_upserts:
        print("\nMetadata Sample")
        for row in metadata_upserts[:5]:
            print(
                f" - legacy={row['legacy_node_id']} -> pickup_node_id={row['pickup_node_id']} "
                f"| freq={row['subscription_frequency']} | start={row['subscription_start_date']} "
                f"| end={row['derived_subscription_end_date']}"
            )

    if not args.write:
        print("\nNo DB writes executed. Re-run with --write after applying migration 004.")
        return

    imported_master = insert_rows_in_chunks("stg_client_master_data", master_stage_rows)
    imported_schedule = insert_rows_in_chunks("stg_client_pickup_schedules", schedule_stage_rows)
    synced_metadata = upsert_rows_in_chunks("pickup_node_metadata", metadata_upserts, on_conflict="pickup_node_id")

    print("\nWrite Summary")
    print(f" - stg_client_master_data inserted     : {len(imported_master)}")
    print(f" - stg_client_pickup_schedules inserted: {len(imported_schedule)}")
    print(f" - pickup_node_metadata synced         : {len(synced_metadata)}")


if __name__ == "__main__":
    main()

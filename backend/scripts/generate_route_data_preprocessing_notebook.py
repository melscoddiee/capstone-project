from __future__ import annotations

from pathlib import Path

import nbformat as nbf


ROOT_DIR = Path(__file__).resolve().parents[2]
NOTEBOOK_DIR = ROOT_DIR / "notebooks"
NOTEBOOK_PATH = NOTEBOOK_DIR / "route_data_preprocessing.ipynb"


def markdown(text: str) -> nbf.NotebookNode:
    return nbf.v4.new_markdown_cell(text.strip())


def code(text: str) -> nbf.NotebookNode:
    return nbf.v4.new_code_cell(text.strip())


def build_notebook() -> nbf.NotebookNode:
    notebook = nbf.v4.new_notebook()
    notebook.metadata.update(
        {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3",
            },
            "language_info": {"name": "python", "version": "3.11"},
        }
    )

    notebook.cells = [
        markdown(
            """
# Preprocessing Existing Pickup Data ke Struktur Database

Notebook ini menunjukkan bahwa data existing **tidak langsung menjadi rute**. Data diproses melalui tahapan berikut:

`Excel mentah -> staging/audit -> cleaning & normalisasi -> pickup_nodes + metadata + schedules -> pickup_jobs harian -> optimasi route`

Tujuan notebook:

1. mempertahankan data mentah untuk audit di struktur `stg_client_master_data`
2. membersihkan ID, koordinat, tanggal, frekuensi, service, trayek, dan jumlah container
3. menghasilkan tabel dengan urutan kolom yang sama seperti tabel database
4. membuat contoh `pickup_jobs` untuk satu tanggal layanan sebagai input optimizer

Catatan: UUID di notebook dibuat deterministik agar relasi antartabel mudah dilihat. Saat import ke database produksi yang sudah memiliki `pickup_nodes`, gunakan `legacy_node_id` untuk mencari UUID database seperti pada `backend/scripts/import_client_reference_data.py`.
"""
        ),
        markdown(
            """
## 0. Konfigurasi

`SERVICE_DATE` dapat diganti untuk mendemonstrasikan bagaimana jadwal mingguan, dua mingguan, atau bulanan melahirkan pickup job pada tanggal tertentu.
"""
        ),
        code(
            """
from pathlib import Path
from datetime import datetime, timezone
from uuid import NAMESPACE_URL, uuid5
import json
import re
import sys

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
from IPython.display import display

sns.set_theme(style="whitegrid")
plt.rcParams["figure.figsize"] = (11, 4.5)

ROOT = Path.cwd().resolve()
while ROOT != ROOT.parent and not (ROOT / "backend").exists():
    ROOT = ROOT.parent

SOURCE_PATH = ROOT / "notebooks" / "data" / "master_data_existing.xlsx"
OUTPUT_DIR = ROOT / "notebooks" / "outputs" / "route_data_preprocessing"
SERVICE_DATE = pd.Timestamp("2026-01-05")
PIPELINE_TIMESTAMP = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

assert SOURCE_PATH.exists(), f"File sumber tidak ditemukan: {SOURCE_PATH}"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

print("Project root   :", ROOT)
print("Source workbook:", SOURCE_PATH)
print("Output folder  :", OUTPUT_DIR)
print("Service date   :", SERVICE_DATE.date(), SERVICE_DATE.day_name())
"""
        ),
        markdown(
            """
## 1. Load Data Mentah

Pada tahap ini nilai belum diperbaiki. Baris Excel disimpan dengan nomor baris sumber agar setiap hasil cleaning dapat ditelusuri kembali.
"""
        ),
        code(
            """
raw = pd.read_excel(SOURCE_PATH, sheet_name="Sheet1")
raw.insert(0, "_source_row_number", np.arange(2, len(raw) + 2))

expected_raw_columns = [
    "Kode", "ID", "Nama", "Freq/Week",
    "Trayek ke-1", "Trayek ke-2", "Trayek ke-3",
    "Trayek ke-4", "Trayek ke-5", "Trayek ke-6",
    "Latitude", "Longitude", "Start date", "Due Date",
    "Paket Langganan (Bulan)", "Merah L", "Hijau L",
    "Merah M", "Hijau M", "Hitam XL", "Bucket 20L", "Service",
]
missing_columns = sorted(set(expected_raw_columns) - set(raw.columns))
assert not missing_columns, f"Kolom raw tidak lengkap: {missing_columns}"

print(f"Jumlah baris data : {len(raw):,}")
print(f"Jumlah kolom raw  : {len(expected_raw_columns)}")
display(raw.head(5))
"""
        ),
        markdown(
            """
## 2. Profiling Sebelum Cleaning

Profiling dipakai untuk menjawab: *masalah apa yang ada pada existing data?* Fokusnya bukan menghapus baris sebanyak mungkin, tetapi menentukan aturan perbaikan yang dapat diaudit.
"""
        ),
        code(
            """
trayek_columns = [f"Trayek ke-{index}" for index in range(1, 7)]
container_columns = ["Merah L", "Hijau L", "Merah M", "Hijau M", "Hitam XL", "Bucket 20L"]

raw_profile = pd.DataFrame(
    {
        "metric": [
            "rows",
            "duplicate_ID",
            "missing_ID",
            "missing_coordinate",
            "blank_due_date",
            "blank_package_months",
            "rows_without_container",
        ],
        "count": [
            len(raw),
            int(raw["ID"].duplicated(keep=False).sum()),
            int(raw["ID"].isna().sum()),
            int(raw[["Latitude", "Longitude"]].isna().any(axis=1).sum()),
            int(raw["Due Date"].isna().sum()),
            int(raw["Paket Langganan (Bulan)"].isna().sum()),
            int((raw[container_columns].fillna(0) == 0).all(axis=1).sum()),
        ],
    }
)

display(raw_profile)
display(raw["Freq/Week"].value_counts(dropna=False).rename_axis("raw_frequency").reset_index(name="rows"))
display(raw["Service"].value_counts(dropna=False).rename_axis("raw_service").reset_index(name="rows"))
"""
        ),
        markdown(
            """
## 3. Aturan Cleaning dan Normalisasi

Aturan utama:

- ID disimpan sebagai teks (`legacy_node_id`) agar aman dipakai sebagai kunci pencocokan
- koordinat dipaksa numerik dan harus berada pada rentang latitude/longitude dunia
- tanggal Excel, tanggal teks `dd/mm/yyyy`, nilai kosong, dan teks invalid ditangani oleh satu parser
- typo `Thrusday` dinormalisasi menjadi `Thursday`
- trayek seperti `Wednesday Organic 1` diambil hari pickup-nya (`Wednesday`), sementara label sisanya tetap tersedia untuk audit
- demand optimizer memakai unit **setara M**: M=1 per bin, L=2 per bin, XL=12 per bin; bucket organik tidak masuk kapasitas rute
- data bermasalah diberi status `READY`, `REVIEW`, atau `REJECTED`, bukan diam-diam dibuang
"""
        ),
        code(
            """
WEEKDAY_MAP = {
    "monday": "Monday",
    "tuesday": "Tuesday",
    "wednesday": "Wednesday",
    "thursday": "Thursday",
    "thrusday": "Thursday",
    "friday": "Friday",
    "saturday": "Saturday",
    "sunday": "Sunday",
}

CONTAINER_DB_MAP = {
    "Merah L": "merah_l",
    "Hijau L": "hijau_l",
    "Merah M": "merah_m",
    "Hijau M": "hijau_m",
    "Hitam XL": "hitam_xl",
    "Bucket 20L": "bucket_20l",
}

CONTAINER_WEIGHT_MAP = {
    "merah_m": 1,
    "hijau_m": 1,
    "merah_l": 2,
    "hijau_l": 2,
    "hitam_xl": 12,
}


def text_or_none(value):
    if pd.isna(value):
        return None
    if isinstance(value, (int, np.integer)):
        return str(int(value))
    if isinstance(value, (float, np.floating)) and float(value).is_integer():
        return str(int(value))
    text = str(value).strip()
    return text or None


def safe_nonnegative_int(value):
    number = pd.to_numeric(value, errors="coerce")
    if pd.isna(number):
        return 0
    return max(int(number), 0)


def parse_mixed_date(value):
    if pd.isna(value):
        return pd.NaT
    if isinstance(value, (pd.Timestamp, datetime)):
        return pd.Timestamp(value).normalize()
    if isinstance(value, (int, float, np.integer, np.floating)):
        parsed = pd.to_datetime(value, unit="D", origin="1899-12-30", errors="coerce")
        return pd.NaT if pd.isna(parsed) else pd.Timestamp(parsed).normalize()
    text = str(value).strip()
    if not text or text.lower() in {"nan", "-", "00/00/0000"}:
        return pd.NaT
    parsed = pd.to_datetime(text, dayfirst=True, errors="coerce")
    return pd.NaT if pd.isna(parsed) else pd.Timestamp(parsed).normalize()


def raw_date_text(value):
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return pd.Timestamp(value).strftime("%d/%m/%Y")
    return text_or_none(value)


def normalize_frequency(value):
    text = text_or_none(value)
    if text is None:
        return None
    lowered = re.sub(r"\\s+", " ", text.lower()).strip()
    if re.fullmatch(r"\\d+(?:\\.0+)?", lowered):
        number = int(float(lowered))
        return str(number) if number > 0 else None
    aliases = {"2 weeks": "2 week", "2week": "2 week", "1month": "1 month"}
    return aliases.get(lowered, lowered)


def normalize_service(value):
    text = (text_or_none(value) or "").lower()
    return {"anorganic": "Anorganic", "non organic": "Anorganic", "organic": "Organic"}.get(text)


def parse_trayek(value):
    text = text_or_none(value)
    if text is None:
        return {"raw": None, "pickup_day": None, "route_label": None, "valid": False}
    parts = text.split()
    pickup_day = WEEKDAY_MAP.get(parts[0].lower())
    return {
        "raw": text,
        "pickup_day": pickup_day,
        "route_label": " ".join(parts[1:]) or None,
        "valid": pickup_day is not None,
    }


def add_months(start_date, months):
    if pd.isna(start_date) or not months or months <= 0:
        return pd.NaT
    return pd.Timestamp(start_date) + pd.DateOffset(months=int(months))


def stable_uuid(entity, key):
    return str(uuid5(NAMESPACE_URL, f"logistic-system:{entity}:{key}"))


def json_scalar(value):
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return pd.Timestamp(value).isoformat()
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return float(value)
    return value


def raw_payload_json(row):
    payload = {column: json_scalar(row[column]) for column in expected_raw_columns}
    return json.dumps(payload, ensure_ascii=False, sort_keys=True)


def iso_date(value):
    return None if pd.isna(value) else pd.Timestamp(value).date().isoformat()
"""
        ),
        markdown("## 4. Transformasi dan Quality Flags"),
        code(
            """
clean = pd.DataFrame(index=raw.index)
clean["source_row_number"] = raw["_source_row_number"].astype(int)
clean["legacy_node_id"] = raw["ID"].map(text_or_none)
clean["client_code"] = raw["Kode"].map(text_or_none).str.upper()
clean["customer_name"] = raw["Nama"].map(text_or_none)
clean["latitude"] = pd.to_numeric(raw["Latitude"], errors="coerce")
clean["longitude"] = pd.to_numeric(raw["Longitude"], errors="coerce")
clean["subscription_frequency"] = raw["Freq/Week"].map(normalize_frequency)
clean["subscription_start_date"] = raw["Start date"].map(parse_mixed_date)
clean["subscription_due_date"] = raw["Due Date"].map(parse_mixed_date)
clean["subscription_package_months"] = raw["Paket Langganan (Bulan)"].map(safe_nonnegative_int)
clean["service_type"] = raw["Service"].map(normalize_service)

for source_column, db_column in CONTAINER_DB_MAP.items():
    clean[db_column] = raw[source_column].map(safe_nonnegative_int)

clean["container_count"] = clean[list(CONTAINER_DB_MAP.values())].sum(axis=1)
clean["estimated_bag_count_default"] = sum(
    clean[column] * weight for column, weight in CONTAINER_WEIGHT_MAP.items()
).clip(lower=1)

clean["derived_subscription_end_date"] = clean.apply(
    lambda row: row["subscription_due_date"]
    if pd.notna(row["subscription_due_date"])
    else add_months(row["subscription_start_date"], row["subscription_package_months"]),
    axis=1,
)

parsed_trayek_rows = []
for row_index, source_row in raw.iterrows():
    for position, column in enumerate(trayek_columns, start=1):
        parsed = parse_trayek(source_row[column])
        if parsed["raw"] is None:
            continue
        parsed_trayek_rows.append(
            {
                "row_index": row_index,
                "source_row_number": int(source_row["_source_row_number"]),
                "legacy_node_id": clean.at[row_index, "legacy_node_id"],
                "trayek_column": column,
                "trayek_position": position,
                **parsed,
            }
        )

trayek_audit = pd.DataFrame(parsed_trayek_rows)
valid_trayek = trayek_audit[trayek_audit["valid"]].copy()
unparsed_trayek = trayek_audit[~trayek_audit["valid"]].copy()

valid_days_by_row = valid_trayek.groupby("row_index")["pickup_day"].nunique()
unparsed_by_row = unparsed_trayek.groupby("row_index").size()
clean["valid_pickup_day_count"] = clean.index.to_series().map(valid_days_by_row).fillna(0).astype(int)
clean["unparsed_trayek_count"] = clean.index.to_series().map(unparsed_by_row).fillna(0).astype(int)

duplicate_ids = clean["legacy_node_id"].duplicated(keep=False) & clean["legacy_node_id"].notna()
supported_frequency = clean["subscription_frequency"].map(
    lambda value: isinstance(value, str) and (value.isdigit() or value in {"2 week", "1 month"})
)
numeric_frequency = pd.to_numeric(clean["subscription_frequency"], errors="coerce")

quality_rows = []
for index, row in clean.iterrows():
    errors = []
    warnings = []

    if not row["legacy_node_id"]:
        errors.append("missing_legacy_node_id")
    if duplicate_ids.at[index]:
        errors.append("duplicate_legacy_node_id")
    if pd.isna(row["latitude"]) or not -90 <= row["latitude"] <= 90:
        errors.append("invalid_latitude")
    if pd.isna(row["longitude"]) or not -180 <= row["longitude"] <= 180:
        errors.append("invalid_longitude")
    if row["service_type"] is None:
        errors.append("unsupported_service_type")

    raw_start_present = text_or_none(raw.at[index, "Start date"]) is not None
    if raw_start_present and pd.isna(row["subscription_start_date"]):
        warnings.append("invalid_start_date")
    if row["subscription_package_months"] == 0:
        warnings.append("missing_or_zero_package_months")
    if row["container_count"] == 0:
        warnings.append("zero_container_fallback_to_1")
    if row["unparsed_trayek_count"] > 0:
        warnings.append("unparsed_trayek_value")
    if row["valid_pickup_day_count"] == 0:
        warnings.append("no_valid_pickup_day")
    if not supported_frequency.at[index]:
        warnings.append("unsupported_frequency")
    if (
        pd.notna(numeric_frequency.at[index])
        and numeric_frequency.at[index] > 0
        and int(numeric_frequency.at[index]) != row["valid_pickup_day_count"]
    ):
        warnings.append("frequency_schedule_mismatch")
    if (
        pd.notna(row["subscription_start_date"])
        and pd.notna(row["derived_subscription_end_date"])
        and row["derived_subscription_end_date"] < row["subscription_start_date"]
    ):
        warnings.append("end_date_before_start_date")

    status = "REJECTED" if errors else "REVIEW" if warnings else "READY"
    quality_rows.append(
        {
            "quality_status": status,
            "error_reasons": ";".join(errors) or None,
            "warning_reasons": ";".join(warnings) or None,
        }
    )

quality = pd.DataFrame(quality_rows, index=clean.index)
clean = pd.concat([clean, quality], axis=1)
clean["node_code"] = clean.apply(
    lambda row: f"{row['client_code'] or 'NODE'}-{row['legacy_node_id']}", axis=1
)
clean["pickup_node_id"] = clean["legacy_node_id"].map(lambda value: stable_uuid("pickup-node", value))

display(clean.head(5))
display(clean["quality_status"].value_counts().rename_axis("status").reset_index(name="rows"))
"""
        ),
        markdown(
            """
## 5. Ringkasan Hasil Cleaning

`REVIEW` berarti data tetap dapat dipertahankan, tetapi memiliki catatan yang perlu diketahui. `REJECTED` tidak boleh masuk tabel operasional sampai masalah kunci/koordinat diperbaiki. Semua baris tetap masuk staging untuk audit.
"""
        ),
        code(
            """
warning_counts = (
    clean["warning_reasons"]
    .dropna()
    .str.split(";")
    .explode()
    .value_counts()
    .rename_axis("cleaning_rule")
    .reset_index(name="affected_rows")
)
error_counts = (
    clean["error_reasons"]
    .dropna()
    .str.split(";")
    .explode()
    .value_counts()
    .rename_axis("cleaning_rule")
    .reset_index(name="affected_rows")
)

display(warning_counts)
display(error_counts if not error_counts.empty else pd.DataFrame({"message": ["Tidak ada error fatal"]}))

fig, axes = plt.subplots(1, 2, figsize=(12, 4))
sns.countplot(data=clean, x="quality_status", order=["READY", "REVIEW", "REJECTED"], ax=axes[0], color="#147D64")
axes[0].set_title("Status Setelah Cleaning")
axes[0].set_xlabel("")
axes[0].set_ylabel("Jumlah baris")

if not warning_counts.empty:
    sns.barplot(data=warning_counts.head(8), y="cleaning_rule", x="affected_rows", ax=axes[1], color="#D98E32")
axes[1].set_title("Warning Cleaning Terbanyak")
axes[1].set_xlabel("Jumlah baris")
axes[1].set_ylabel("")
plt.tight_layout()
plt.show()
"""
        ),
        markdown(
            """
## 6. Bentuk Tabel Sesuai Database

Kolom `id`, timestamp, dan foreign key disertakan agar relasi mudah diperiksa. Tabel staging memuat seluruh baris raw; tabel operasional hanya menerima baris yang tidak `REJECTED`.
"""
        ),
        code(
            """
DB_COLUMNS = {
    "stg_client_master_data": [
        "id", "import_batch_id", "source_file_name", "source_row_number",
        "client_code", "legacy_node_id", "customer_name", "frequency_per_period",
        "trayek_1", "trayek_2", "trayek_3", "trayek_4", "trayek_5", "trayek_6",
        "latitude", "longitude", "start_date_raw", "due_date_raw",
        "subscription_package_months_raw", "merah_l_raw", "hijau_l_raw",
        "merah_m_raw", "hijau_m_raw", "hitam_xl_raw", "bucket_20l_raw",
        "service_raw", "raw_payload_json", "imported_at",
    ],
    "pickup_nodes": [
        "id", "node_code", "legacy_node_id", "node_name", "address", "village",
        "district", "city_regency", "service_area", "latitude", "longitude",
        "container_count", "container_size_type", "capacity_equivalent_m",
        "service_type", "active", "created_at", "updated_at",
    ],
    "pickup_node_metadata": [
        "id", "pickup_node_id", "legacy_node_id", "client_code",
        "subscription_frequency", "subscription_start_date", "subscription_due_date",
        "derived_subscription_end_date", "subscription_package_months",
        "trayek_1", "trayek_2", "trayek_3", "trayek_4", "trayek_5", "trayek_6",
        "merah_l", "hijau_l", "merah_m", "hijau_m", "hitam_xl", "bucket_20l",
        "estimated_bag_count_default", "service_type_source", "source_file_name",
        "source_row_number", "raw_master_payload_json", "source_last_synced_at",
        "created_at", "updated_at",
    ],
    "pickup_node_schedules": [
        "id", "pickup_node_id", "pickup_day", "frequency_per_week",
        "effective_start_date", "effective_end_date", "active", "created_at", "updated_at",
    ],
    "pickup_jobs": [
        "id", "job_code", "pickup_node_id", "service_date", "source_type",
        "request_status", "optimization_status", "priority", "estimated_bag_count",
        "notes", "locked_by_run_id", "created_at", "updated_at",
    ],
}

SOURCE_FILE_NAME = SOURCE_PATH.name
IMPORT_BATCH_ID = stable_uuid("import-batch", SOURCE_FILE_NAME)
raw_json = raw.apply(raw_payload_json, axis=1)

staging_rows = []
for index, source_row in raw.iterrows():
    legacy_id = clean.at[index, "legacy_node_id"]
    staging_rows.append(
        {
            "id": stable_uuid("stg-client-master", f"{SOURCE_FILE_NAME}:{source_row['_source_row_number']}"),
            "import_batch_id": IMPORT_BATCH_ID,
            "source_file_name": SOURCE_FILE_NAME,
            "source_row_number": int(source_row["_source_row_number"]),
            "client_code": text_or_none(source_row["Kode"]),
            "legacy_node_id": legacy_id,
            "customer_name": text_or_none(source_row["Nama"]),
            "frequency_per_period": text_or_none(source_row["Freq/Week"]),
            **{f"trayek_{position}": text_or_none(source_row[f"Trayek ke-{position}"]) for position in range(1, 7)},
            "latitude": text_or_none(source_row["Latitude"]),
            "longitude": text_or_none(source_row["Longitude"]),
            "start_date_raw": raw_date_text(source_row["Start date"]),
            "due_date_raw": raw_date_text(source_row["Due Date"]),
            "subscription_package_months_raw": text_or_none(source_row["Paket Langganan (Bulan)"]),
            "merah_l_raw": text_or_none(source_row["Merah L"]),
            "hijau_l_raw": text_or_none(source_row["Hijau L"]),
            "merah_m_raw": text_or_none(source_row["Merah M"]),
            "hijau_m_raw": text_or_none(source_row["Hijau M"]),
            "hitam_xl_raw": text_or_none(source_row["Hitam XL"]),
            "bucket_20l_raw": text_or_none(source_row["Bucket 20L"]),
            "service_raw": text_or_none(source_row["Service"]),
            "raw_payload_json": raw_json.at[index],
            "imported_at": PIPELINE_TIMESTAMP,
        }
    )

stg_client_master_data = pd.DataFrame(staging_rows, columns=DB_COLUMNS["stg_client_master_data"])
eligible = clean[clean["quality_status"] != "REJECTED"].copy()


def container_size_label(row):
    labels = [column for column in CONTAINER_DB_MAP.values() if int(row[column]) > 0]
    return "+".join(labels) if labels else "unspecified"


pickup_nodes = pd.DataFrame(
    [
        {
            "id": row["pickup_node_id"],
            "node_code": row["node_code"],
            "legacy_node_id": row["legacy_node_id"],
            "node_name": f"Pickup Node {row['legacy_node_id']}",
            "address": f"Koordinat {row['latitude']:.6f}, {row['longitude']:.6f}",
            "village": None,
            "district": None,
            "city_regency": None,
            "service_area": row["client_code"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "container_count": int(row["container_count"]),
            "container_size_type": container_size_label(row),
            "capacity_equivalent_m": int(row["estimated_bag_count_default"]),
            "service_type": row["service_type"],
            "active": True,
            "created_at": PIPELINE_TIMESTAMP,
            "updated_at": PIPELINE_TIMESTAMP,
        }
        for _, row in eligible.iterrows()
    ],
    columns=DB_COLUMNS["pickup_nodes"],
)

metadata_rows = []
for index, row in eligible.iterrows():
    source_row = raw.loc[index]
    metadata_rows.append(
        {
            "id": stable_uuid("pickup-node-metadata", row["legacy_node_id"]),
            "pickup_node_id": row["pickup_node_id"],
            "legacy_node_id": row["legacy_node_id"],
            "client_code": row["client_code"],
            "subscription_frequency": row["subscription_frequency"],
            "subscription_start_date": iso_date(row["subscription_start_date"]),
            "subscription_due_date": iso_date(row["subscription_due_date"]),
            "derived_subscription_end_date": iso_date(row["derived_subscription_end_date"]),
            "subscription_package_months": int(row["subscription_package_months"]) or None,
            **{f"trayek_{position}": text_or_none(source_row[f"Trayek ke-{position}"]) for position in range(1, 7)},
            "merah_l": int(row["merah_l"]) or None,
            "hijau_l": int(row["hijau_l"]) or None,
            "merah_m": int(row["merah_m"]) or None,
            "hijau_m": int(row["hijau_m"]) or None,
            "hitam_xl": int(row["hitam_xl"]) or None,
            "bucket_20l": int(row["bucket_20l"]) or None,
            "estimated_bag_count_default": int(row["estimated_bag_count_default"]),
            "service_type_source": row["service_type"],
            "source_file_name": SOURCE_FILE_NAME,
            "source_row_number": int(row["source_row_number"]),
            "raw_master_payload_json": raw_json.at[index],
            "source_last_synced_at": PIPELINE_TIMESTAMP,
            "created_at": PIPELINE_TIMESTAMP,
            "updated_at": PIPELINE_TIMESTAMP,
        }
    )

pickup_node_metadata = pd.DataFrame(metadata_rows, columns=DB_COLUMNS["pickup_node_metadata"])

display(stg_client_master_data.head(3))
display(pickup_nodes.head(3))
display(pickup_node_metadata.head(3))
"""
        ),
        markdown(
            """
## 7. Pecah Kolom Trayek Menjadi `pickup_node_schedules`

Satu customer dapat memiliki lebih dari satu hari pickup. Karena itu kolom `Trayek ke-1` sampai `Trayek ke-6` diubah dari format lebar menjadi satu baris per node dan hari pickup.
"""
        ),
        code(
            """
eligible_index = set(eligible.index)
schedule_source = valid_trayek[valid_trayek["row_index"].isin(eligible_index)].copy()
schedule_source = schedule_source.sort_values(["row_index", "trayek_position"])
schedule_source = schedule_source.drop_duplicates(["row_index", "pickup_day"], keep="first")

schedule_rows = []
for _, parsed in schedule_source.iterrows():
    source = eligible.loc[parsed["row_index"]]
    frequency = source["subscription_frequency"]
    frequency_per_week = int(frequency) if isinstance(frequency, str) and frequency.isdigit() else 1
    schedule_rows.append(
        {
            "id": stable_uuid("pickup-node-schedule", f"{source['legacy_node_id']}:{parsed['pickup_day']}"),
            "pickup_node_id": source["pickup_node_id"],
            "pickup_day": parsed["pickup_day"],
            "frequency_per_week": max(frequency_per_week, 1),
            "effective_start_date": iso_date(source["subscription_start_date"]),
            "effective_end_date": iso_date(source["derived_subscription_end_date"]),
            "active": True,
            "created_at": PIPELINE_TIMESTAMP,
            "updated_at": PIPELINE_TIMESTAMP,
        }
    )

pickup_node_schedules = pd.DataFrame(schedule_rows, columns=DB_COLUMNS["pickup_node_schedules"])

print(f"Nilai trayek dengan hari valid : {len(valid_trayek):,}")
print(f"Nilai trayek perlu review      : {len(unparsed_trayek):,}")
print(f"Schedule DB yang dihasilkan    : {len(pickup_node_schedules):,}")
display(pickup_node_schedules.head(8))
display(unparsed_trayek.drop(columns=["row_index"]).head(10))
"""
        ),
        markdown(
            """
## 8. Contoh Generate `pickup_jobs` Harian

Bagian ini meniru aturan inti `pickup_generation_service.py`: hanya schedule dengan weekday yang sesuai, berada dalam periode layanan, dan memenuhi aturan frekuensi yang menjadi job. Job inilah yang kemudian dikirim ke clustering dan route optimization.
"""
        ),
        code(
            """
def weekday_occurrence_in_month(value):
    return ((pd.Timestamp(value).day - 1) // 7) + 1


def is_due_by_frequency(service_date, frequency, start_date):
    if not isinstance(frequency, str) or not frequency:
        return False, "unsupported_frequency"
    if frequency.isdigit():
        return True, "weekly_schedule"
    if frequency == "2 week":
        if pd.isna(start_date):
            return False, "missing_anchor_for_biweekly"
        delta_days = (pd.Timestamp(service_date) - pd.Timestamp(start_date)).days
        if delta_days < 0:
            return False, "before_start_date"
        return (delta_days // 7) % 2 == 0, "biweekly_rule"
    if frequency == "1 month":
        if pd.isna(start_date):
            return False, "missing_anchor_for_monthly"
        same_weekday = pd.Timestamp(service_date).weekday() == pd.Timestamp(start_date).weekday()
        same_occurrence = weekday_occurrence_in_month(service_date) == weekday_occurrence_in_month(start_date)
        return same_weekday and same_occurrence, "monthly_rule"
    return False, f"unsupported_frequency:{frequency}"


metadata_lookup = pickup_node_metadata.set_index("pickup_node_id")
target_weekday = SERVICE_DATE.day_name()
job_candidates = []

for _, schedule in pickup_node_schedules.iterrows():
    if schedule["pickup_day"] != target_weekday or not schedule["active"]:
        continue
    metadata = metadata_lookup.loc[schedule["pickup_node_id"]]
    start_date = pd.to_datetime(metadata["subscription_start_date"], errors="coerce")
    end_date = pd.to_datetime(metadata["derived_subscription_end_date"], errors="coerce")
    if pd.notna(start_date) and SERVICE_DATE < start_date:
        continue
    if pd.notna(end_date) and SERVICE_DATE > end_date:
        continue
    due, reason = is_due_by_frequency(SERVICE_DATE, metadata["subscription_frequency"], start_date)
    if not due:
        continue
    job_candidates.append(
        {
            "pickup_node_id": schedule["pickup_node_id"],
            "estimated_bag_count": int(metadata["estimated_bag_count_default"]),
            "frequency_reason": reason,
            "pickup_day": schedule["pickup_day"],
        }
    )

job_candidates = sorted(job_candidates, key=lambda row: row["pickup_node_id"])
pickup_job_rows = []
for sequence, candidate in enumerate(job_candidates, start=1):
    service_date_iso = SERVICE_DATE.date().isoformat()
    pickup_job_rows.append(
        {
            "id": stable_uuid("pickup-job", f"{candidate['pickup_node_id']}:{service_date_iso}"),
            "job_code": f"PJ-{service_date_iso}-{sequence:04d}",
            "pickup_node_id": candidate["pickup_node_id"],
            "service_date": service_date_iso,
            "source_type": "scheduled",
            "request_status": "validated",
            "optimization_status": "waiting",
            "priority": "normal",
            "estimated_bag_count": candidate["estimated_bag_count"],
            "notes": f"Generated from client schedule ({candidate['pickup_day']}); frequency_rule={candidate['frequency_reason']}",
            "locked_by_run_id": None,
            "created_at": PIPELINE_TIMESTAMP,
            "updated_at": PIPELINE_TIMESTAMP,
        }
    )

pickup_jobs = pd.DataFrame(pickup_job_rows, columns=DB_COLUMNS["pickup_jobs"])

print(f"Tanggal layanan : {SERVICE_DATE.date()} ({target_weekday})")
print(f"Pickup jobs     : {len(pickup_jobs):,}")
print(f"Total demand    : {pickup_jobs['estimated_bag_count'].sum():,.0f} setara M")
display(pickup_jobs.head(10))
"""
        ),
        markdown(
            """
## 9. Validasi Schema dan Relasi

Validasi ini memastikan bukan hanya nama file yang benar. Urutan kolom, unique key, dan foreign key antartabel juga diperiksa sebelum ekspor.
"""
        ),
        code(
            """
tables = {
    "stg_client_master_data": stg_client_master_data,
    "pickup_nodes": pickup_nodes,
    "pickup_node_metadata": pickup_node_metadata,
    "pickup_node_schedules": pickup_node_schedules,
    "pickup_jobs": pickup_jobs,
}

schema_checks = []
for table_name, table in tables.items():
    expected = DB_COLUMNS[table_name]
    schema_checks.append(
        {
            "table": table_name,
            "rows": len(table),
            "columns_match": list(table.columns) == expected,
            "duplicate_id": int(table["id"].duplicated().sum()),
        }
    )

schema_validation = pd.DataFrame(schema_checks)
node_ids = set(pickup_nodes["id"])
relationship_validation = pd.DataFrame(
    [
        {"relationship": "metadata -> pickup_nodes", "orphan_rows": len(set(pickup_node_metadata["pickup_node_id"]) - node_ids)},
        {"relationship": "schedules -> pickup_nodes", "orphan_rows": len(set(pickup_node_schedules["pickup_node_id"]) - node_ids)},
        {"relationship": "pickup_jobs -> pickup_nodes", "orphan_rows": len(set(pickup_jobs["pickup_node_id"]) - node_ids)},
    ]
)

assert schema_validation["columns_match"].all(), "Ada urutan kolom yang tidak cocok dengan kontrak DB"
assert (schema_validation["duplicate_id"] == 0).all(), "Ada duplicate UUID"
assert (relationship_validation["orphan_rows"] == 0).all(), "Ada foreign key tanpa parent pickup_node"
assert pickup_nodes["node_code"].is_unique, "node_code harus unique"
assert pickup_jobs["job_code"].is_unique, "job_code harus unique"

display(schema_validation)
display(relationship_validation)
print("Semua validasi schema dan relasi: PASS")
"""
        ),
        markdown("## 10. Ekspor CSV Siap Ditinjau"),
        code(
            """
for table_name, table in tables.items():
    table.to_csv(OUTPUT_DIR / f"{table_name}.csv", index=False)

cleaning_audit = pd.concat(
    [
        clean[[
            "source_row_number", "legacy_node_id", "node_code", "quality_status",
            "error_reasons", "warning_reasons", "valid_pickup_day_count",
            "unparsed_trayek_count", "estimated_bag_count_default",
        ]],
    ],
    axis=1,
)
cleaning_audit.to_csv(OUTPUT_DIR / "cleaning_audit.csv", index=False)
unparsed_trayek.drop(columns=["row_index"]).to_csv(OUTPUT_DIR / "trayek_unparsed.csv", index=False)
schema_validation.to_csv(OUTPUT_DIR / "schema_validation.csv", index=False)
relationship_validation.to_csv(OUTPUT_DIR / "relationship_validation.csv", index=False)

export_summary = pd.DataFrame(
    [
        {"file": path.name, "size_kb": round(path.stat().st_size / 1024, 1)}
        for path in sorted(OUTPUT_DIR.glob("*.csv"))
    ]
)
display(export_summary)
"""
        ),
        markdown(
            """
## 11. Cara Menjelaskan Saat Sidang

> Data existing dari Excel tidak langsung kami masukkan ke algoritma. Pertama, seluruh baris disimpan ke staging agar raw value dan nomor baris sumber tetap dapat diaudit. Kedua, kami membersihkan identifier, koordinat, tanggal, frekuensi, service, trayek, dan jumlah container. Trayek yang semula berbentuk beberapa kolom diubah menjadi satu baris jadwal per node dan hari. Jumlah container juga dikonversi menjadi demand setara M agar satuannya sama dengan kapasitas kendaraan. Hasil cleaning dipisahkan menjadi pickup nodes, metadata, dan schedules yang mengikuti struktur database. Baru pada tanggal layanan tertentu, scheduler membentuk pickup jobs berstatus validated dan waiting. Pickup jobs inilah yang menjadi input clustering dan route optimization.

Poin penting bila ditanya penguji:

- **Kenapa staging?** Supaya data mentah tidak hilang dan setiap perubahan dapat ditelusuri.
- **Kenapa tidak langsung route?** Karena route adalah output operasional harian, sedangkan Excel adalah master/reference data.
- **Bagaimana menangani data jelek?** Setiap baris diberi `READY`, `REVIEW`, atau `REJECTED` beserta alasan.
- **Bagaimana relasinya ke DB?** `legacy_node_id` menghubungkan record Excel ke UUID `pickup_nodes`; UUID itu dipakai oleh metadata, schedule, dan pickup job.
- **Apa input optimizer?** `pickup_jobs.estimated_bag_count`, lokasi dari `pickup_nodes`, vehicle capacity, depot, dan travel matrix.
"""
        ),
    ]

    return notebook


def main() -> None:
    NOTEBOOK_DIR.mkdir(parents=True, exist_ok=True)
    notebook = build_notebook()
    nbf.write(notebook, NOTEBOOK_PATH)
    print(f"Created {NOTEBOOK_PATH}")


if __name__ == "__main__":
    main()

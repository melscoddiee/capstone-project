"""
Extract the Tier 1 evidence subset (n~16 vendors with complete operational data)
from the source Excel file and compute a formal distribution summary.

Tier 1 = vendors from `Database Vendor Logistik.xlsx / Sheet1` that have full
capability fields (jenis kendaraan, lokasi, service type, izin DLH). This is
the **anchor distribution** used by the hybrid generator to enrich the larger
identity pool (Tier 2) with realistic operational characteristics.

Outputs (under backend/fixtures/vendor_real/):
  - tier1_evidence_vendors.csv      anonymized evidence subset (V_T1_001..)
  - tier1_evidence_map.csv          private mapping V_T1_xxx -> real name (gitignored)
  - tier1_distribution_summary.json formal distribution stats for generator
  - tier1_distribution_summary.md   human-readable summary for thesis appendix
"""

from __future__ import annotations

import csv
import json
import re
import sys
import unicodedata
import warnings
from collections import Counter
from pathlib import Path

warnings.filterwarnings("ignore", category=UserWarning, module="openpyxl")

import openpyxl


REPO_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = REPO_ROOT / "fixtures" / "vendor_real"
SOURCE_FILE = Path.home() / "Downloads" / "Copy of Database Vendor Logistik (1).xlsx"

VEHICLE_COLUMNS = [
    ("capability_pickup", 7),
    ("capability_cde", 8),
    ("capability_cdd", 9),
    ("capability_fuso", 10),
    ("capability_tronton", 11),
    ("capability_dumptruck", 12),
    ("capability_other_vehicle", 13),
]


def strip_accents(value: str) -> str:
    return unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")


def normalize_text(value) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).strip())


def is_checkmark(value) -> bool:
    text = normalize_text(value).lower()
    return text in {"✓", "v", "ya", "yes", "true", "1", "✔"}


def normalize_service_type(value: str) -> str:
    text = normalize_text(value).lower()
    if not text:
        return "Unknown"
    has_trading = "trading" in text
    has_rwm = "rwm" in text
    if has_trading and has_rwm:
        return "Trading & RWM"
    if has_trading:
        return "Trading"
    if has_rwm:
        return "RWM"
    return strip_accents(text).title()


def normalize_status(value: str) -> str:
    text = normalize_text(value).lower()
    if "mitra" in text:
        return "Mitra"
    if "potensial" in text:
        return "Potensial"
    return strip_accents(text).title() or "Unknown"


def normalize_location_area(value: str) -> str:
    """Bucket lokasi into broader area (Jakarta / Bekasi / Tangerang / etc)."""
    text = normalize_text(value).lower()
    if not text:
        return "Unknown"
    if "jakarta" in text:
        return "Jakarta"
    if "bekasi" in text:
        return "Bekasi"
    if "depok" in text:
        return "Depok"
    if "bogor" in text:
        return "Bogor"
    if "tang" in text:  # tangerang / tanggerang
        return "Tangerang"
    return strip_accents(text).title()


def extract_tier1(path: Path) -> list[dict]:
    """Pull every row from Sheet1 that has a vendor name; data starts at row 4."""
    if not path.exists():
        print(f"  ! source file not found: {path}", file=sys.stderr)
        return []

    workbook = openpyxl.load_workbook(path, data_only=True)
    sheet = workbook["Sheet1"]
    records: list[dict] = []

    for row in sheet.iter_rows(min_row=4, values_only=True):
        name = normalize_text(row[1] if len(row) > 1 else None)
        if not name:
            continue
        status = normalize_status(row[2] if len(row) > 2 else None)
        location = normalize_text(row[3] if len(row) > 3 else None)
        service_type = normalize_service_type(row[5] if len(row) > 5 else None)
        goods_type = normalize_text(row[6] if len(row) > 6 else None)
        permit_cell = normalize_text(row[14] if len(row) > 14 else None).lower()

        capabilities = {key: is_checkmark(row[idx] if len(row) > idx else None) for key, idx in VEHICLE_COLUMNS}
        capability_count = sum(capabilities.values())

        records.append(
            {
                "raw_name": name,
                "status": status,
                "location_raw": location,
                "location_area": normalize_location_area(location),
                "service_type": service_type,
                "goods_type": goods_type,
                "has_waste_permit": permit_cell == "ada",
                "waste_permit_field_present": bool(permit_cell),
                "capability_count": capability_count,
                **capabilities,
            }
        )

    workbook.close()
    return records


def anonymize(records: list[dict]) -> tuple[list[dict], list[dict]]:
    sorted_records = sorted(records, key=lambda r: r["raw_name"].lower())
    cleaned: list[dict] = []
    mapping: list[dict] = []
    for i, rec in enumerate(sorted_records, start=1):
        code = f"V_T1_{i:03d}"
        cleaned_row = {"vendor_code": code, **{k: v for k, v in rec.items() if k != "raw_name"}}
        # convert booleans to int for CSV friendliness
        for key, value in list(cleaned_row.items()):
            if isinstance(value, bool):
                cleaned_row[key] = int(value)
        cleaned.append(cleaned_row)
        mapping.append({"vendor_code": code, "real_name": rec["raw_name"]})
    return cleaned, mapping


def compute_distribution(records: list[dict]) -> dict:
    total = len(records) or 1

    def proportion(predicate) -> float:
        return round(sum(1 for r in records if predicate(r)) / total, 4)

    # capability proportions (P[vendor has this vehicle type])
    capability = {
        key: proportion(lambda r, key=key: bool(r[key])) for key, _ in VEHICLE_COLUMNS
    }

    # service type distribution
    service_counts = Counter(r["service_type"] for r in records)
    service_distribution = {st: round(c / total, 4) for st, c in service_counts.items()}

    # status distribution (Mitra vs Potensial)
    status_counts = Counter(r["status"] for r in records)
    status_distribution = {st: round(c / total, 4) for st, c in status_counts.items()}

    # area distribution
    area_counts = Counter(r["location_area"] for r in records)
    area_distribution = {area: round(c / total, 4) for area, c in area_counts.items()}

    # waste permit — only count vendors where the field was filled, since some
    # rows have blank cells which we should not treat as a "no".
    permit_universe = [r for r in records if r["waste_permit_field_present"]]
    permit_rate = (
        round(sum(1 for r in permit_universe if r["has_waste_permit"]) / len(permit_universe), 4)
        if permit_universe
        else None
    )

    # capability count distribution (how many vehicle types per vendor)
    cap_count_counts = Counter(r["capability_count"] for r in records)
    capability_count_distribution = {
        str(k): round(v / total, 4) for k, v in sorted(cap_count_counts.items())
    }

    # capability-per-service-type (conditional distribution used by the generator)
    capability_by_service: dict[str, dict[str, float]] = {}
    for service in service_counts:
        subset = [r for r in records if r["service_type"] == service]
        n = len(subset) or 1
        capability_by_service[service] = {
            key: round(sum(1 for r in subset if r[key]) / n, 4)
            for key, _ in VEHICLE_COLUMNS
        }

    return {
        "tier": "Tier 1 — Evidence Anchor",
        "source": "Copy of Database Vendor Logistik (1).xlsx / Sheet1",
        "n_vendors": total,
        "capability_marginal": capability,
        "capability_count_distribution": capability_count_distribution,
        "service_type_distribution": service_distribution,
        "status_distribution": status_distribution,
        "area_distribution": area_distribution,
        "waste_permit_rate": permit_rate,
        "waste_permit_universe_size": len(permit_universe),
        "capability_by_service_type": capability_by_service,
    }


def write_csv(path: Path, rows: list[dict]) -> None:
    if not rows:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def render_markdown_summary(distribution: dict) -> str:
    def percent(value) -> str:
        return f"{value * 100:.1f}%" if value is not None else "N/A"

    capability_lines = [
        f"- **{key.replace('capability_', '').upper()}**: {percent(value)}"
        for key, value in sorted(distribution["capability_marginal"].items(), key=lambda kv: -kv[1])
    ]
    service_lines = [
        f"- **{service}**: {percent(value)}"
        for service, value in sorted(distribution["service_type_distribution"].items(), key=lambda kv: -kv[1])
    ]
    status_lines = [
        f"- **{status}**: {percent(value)}"
        for status, value in distribution["status_distribution"].items()
    ]
    area_lines = [
        f"- **{area}**: {percent(value)}"
        for area, value in sorted(distribution["area_distribution"].items(), key=lambda kv: -kv[1])
    ]

    return "\n".join(
        [
            "# Tier 1 Evidence Anchor — Distribution Summary",
            "",
            f"**Source:** {distribution['source']}",
            f"**Sample size (n):** {distribution['n_vendors']} vendors",
            "",
            "> This subset has complete operational data (capability, service type, location, "
            "and waste permit status) and is used as the anchor distribution for hybrid dataset enrichment.",
            "",
            "## Capability (proportion of vendors with each vehicle type)",
            "",
            *capability_lines,
            "",
            "## Service Type",
            "",
            *service_lines,
            "",
            "## Vendor Status",
            "",
            *status_lines,
            "",
            "## Geographic Distribution",
            "",
            *area_lines,
            "",
            "## Compliance",
            "",
            f"- **Waste Permit (DLH)**: {percent(distribution['waste_permit_rate'])} "
            f"(based on {distribution['waste_permit_universe_size']} vendors with field filled)",
            "",
            "## How this is used",
            "",
            "These proportions seed the hybrid generator's probabilistic sampling. For every "
            "vendor in the larger identity pool (Tier 2, n~1,147), capability fields are sampled "
            "from this distribution **conditional on service type** so that the synthetic enrichment "
            "preserves the structure observed in evidence data.",
        ]
    )


def main() -> int:
    print("Reading source file...")
    records = extract_tier1(SOURCE_FILE)
    print(f"  evidence rows extracted: {len(records)}")

    if not records:
        print("  ! no records; aborting", file=sys.stderr)
        return 1

    print("Anonymizing...")
    cleaned, mapping = anonymize(records)

    print("Computing distribution...")
    distribution = compute_distribution(records)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    evidence_csv = OUTPUT_DIR / "tier1_evidence_vendors.csv"
    write_csv(evidence_csv, cleaned)
    print(f"  wrote: {evidence_csv}")

    map_csv = OUTPUT_DIR / "tier1_evidence_map.csv"
    write_csv(map_csv, mapping)
    print(f"  wrote: {map_csv}  (PRIVATE — do not commit)")

    json_path = OUTPUT_DIR / "tier1_distribution_summary.json"
    json_path.write_text(json.dumps(distribution, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"  wrote: {json_path}")

    md_path = OUTPUT_DIR / "tier1_distribution_summary.md"
    md_path.write_text(render_markdown_summary(distribution) + "\n", encoding="utf-8")
    print(f"  wrote: {md_path}")

    print()
    print(render_markdown_summary(distribution))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""
Clean and normalize real vendor data from 3 source Excel files into a structured CSV
suitable for use as the identity layer of the hybrid (real + synthetic) vendor dataset.

Source files (provided by industry contact, used with permission for capstone):
  1. Database Vendor Logistik (1).xlsx  -> logistics vendor list with vehicle capability
  2. Master Data Vendor.xlsx            -> vendor master with contact / tax / bank
  3. Master Vendor dan Customer.xlsx    -> consolidated vendor + customer master

Pipeline:
  raw rows  ->  parse per-source schema
            ->  unify into common record shape
            ->  deduplicate by normalized name + tax number
            ->  anonymize (real_name -> Vendor V001..VNNN)
            ->  emit vendors_real.csv + anonymization_map.csv + report

Outputs (under backend/fixtures/vendor_real/):
  - vendors_real.csv               anonymized, cleaned vendor identities
  - anonymization_map.csv          private mapping vendor_code -> real name (gitignored)
  - pengangkut_berizin_reference.csv  separate reference (public DLH DKI data)
  - cleaning_report.txt            row-count audit per stage
"""

from __future__ import annotations

import csv
import re
import sys
import unicodedata
import warnings
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Iterable

warnings.filterwarnings("ignore", category=UserWarning, module="openpyxl")

import openpyxl


REPO_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = REPO_ROOT / "fixtures" / "vendor_real"

# Source paths can be overridden via env if needed; default to user's Downloads.
DEFAULT_SOURCES = {
    "F1_logistik": Path.home() / "Downloads" / "Copy of Database Vendor Logistik (1).xlsx",
    "F2_master_data": Path.home() / "Downloads" / "Copy of Master Data Vendor.xlsx",
    "F3_master_vc": Path.home() / "Downloads" / "Copy of Master Vendor dan Customer.xlsx",
}


@dataclass
class VendorRecord:
    """Unified shape for a vendor row before anonymization."""

    source_file: str
    raw_name: str
    company_name: str = ""
    vendor_type: str = ""               # mitra / vendor / customer;vendor / etc
    tax_number: str = ""
    email: str = ""
    phone: str = ""
    mobile: str = ""
    address_line: str = ""
    city: str = ""
    province: str = ""
    location_label: str = ""            # from F1 "Lokasi"
    service_type: str = ""              # from F1 "Tujuan" (Trading/RWM/etc)
    goods_type: str = ""                # from F1 "Jenis Barang"
    capability_pickup: bool = False
    capability_cde: bool = False
    capability_cdd: bool = False
    capability_fuso: bool = False
    capability_tronton: bool = False
    capability_dumptruck: bool = False
    capability_other_vehicle: bool = False
    has_waste_permit: bool = False
    has_email: bool = False
    has_phone: bool = False
    has_tax_number: bool = False
    has_bank: bool = False

    def fingerprint(self) -> str:
        """Stable key for deduplication."""
        tax = normalize_tax(self.tax_number)
        if tax:
            return f"TAX:{tax}"
        return f"NAME:{normalize_name_for_match(self.raw_name)}"


# ---------------------------------------------------------------------------
# normalization helpers
# ---------------------------------------------------------------------------

def strip_to_ascii(value: str) -> str:
    return unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")


def normalize_text(value) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    # collapse internal whitespace and stray newlines
    return re.sub(r"\s+", " ", text)


def normalize_name_for_match(value: str) -> str:
    """Loose normalization: lowercased, alnum-only — for fuzzy dedup."""
    text = strip_to_ascii(normalize_text(value)).lower()
    text = re.sub(r"\b(pt|cv|ud|perseroan terbatas)\b", "", text)
    return re.sub(r"[^a-z0-9]", "", text)


def normalize_tax(value) -> str:
    text = normalize_text(value)
    digits = re.sub(r"\D", "", text)
    # NPWP in Indonesia is 15 digits; treat very short numbers as missing.
    return digits if len(digits) >= 9 else ""


def normalize_phone(value) -> str:
    text = normalize_text(value)
    if not text:
        return ""
    # Drop trailing ".0" introduced by Excel's float coercion
    text = re.sub(r"\.0$", "", text)
    digits = re.sub(r"\D", "", text)
    return digits


def is_checkmark(value) -> bool:
    text = normalize_text(value).lower()
    return text in {"✓", "v", "ya", "yes", "true", "1", "✔"}


def has_value(*values) -> bool:
    return any(normalize_text(v) for v in values)


def coerce_no(value) -> str:
    """Excel often stores `1.0` instead of `1` for the 'No' column."""
    text = normalize_text(value)
    return re.sub(r"\.0$", "", text)


# ---------------------------------------------------------------------------
# per-source extractors
# ---------------------------------------------------------------------------

def extract_from_f1_logistik(path: Path) -> tuple[list[VendorRecord], list[dict]]:
    """File 1 / Sheet1 has merged headers — header is at row 2, sub-header at row 3."""
    if not path.exists():
        print(f"  ! missing: {path}", file=sys.stderr)
        return [], []

    workbook = openpyxl.load_workbook(path, data_only=True)
    sheet = workbook["Sheet1"]

    records: list[VendorRecord] = []
    # Data starts at row 4 (1-indexed). iter_rows is 1-indexed via min_row.
    for row in sheet.iter_rows(min_row=4, values_only=True):
        no_value = coerce_no(row[0])
        name = normalize_text(row[1])
        if not name:
            continue

        status = normalize_text(row[2])
        location = normalize_text(row[3])
        service = normalize_text(row[5])
        goods = normalize_text(row[6])

        # Columns 7..13 are vehicle types: Pick Up, CDE, CDD, Fuso, Tronton, Dumptruck, Lainnya
        cap_pickup = is_checkmark(row[7] if len(row) > 7 else None)
        cap_cde = is_checkmark(row[8] if len(row) > 8 else None)
        cap_cdd = is_checkmark(row[9] if len(row) > 9 else None)
        cap_fuso = is_checkmark(row[10] if len(row) > 10 else None)
        cap_tronton = is_checkmark(row[11] if len(row) > 11 else None)
        cap_dump = is_checkmark(row[12] if len(row) > 12 else None)
        cap_other = is_checkmark(row[13] if len(row) > 13 else None)
        permit = normalize_text(row[14] if len(row) > 14 else None).lower() == "ada"

        records.append(
            VendorRecord(
                source_file="F1_logistik",
                raw_name=name,
                vendor_type=status,
                location_label=location,
                service_type=service,
                goods_type=goods,
                capability_pickup=cap_pickup,
                capability_cde=cap_cde,
                capability_cdd=cap_cdd,
                capability_fuso=cap_fuso,
                capability_tronton=cap_tronton,
                capability_dumptruck=cap_dump,
                capability_other_vehicle=cap_other,
                has_waste_permit=permit,
            )
        )

    # Pengangkut Berizin — public reference, kept separate (no anonymization).
    reference_rows: list[dict] = []
    if "Pengangkut Berizin" in workbook.sheetnames:
        ref_sheet = workbook["Pengangkut Berizin"]
        # Header at row 4 (1-indexed), data from row 5
        for row in ref_sheet.iter_rows(min_row=5, values_only=True):
            company = normalize_text(row[1] if len(row) > 1 else None)
            if not company:
                continue
            reference_rows.append(
                {
                    "company": company,
                    "address": normalize_text(row[2] if len(row) > 2 else None),
                    "kontrak": coerce_no(row[3] if len(row) > 3 else None),
                    "armada_berizin": coerce_no(row[4] if len(row) > 4 else None),
                    "potensi": normalize_text(row[5] if len(row) > 5 else None),
                }
            )

    workbook.close()
    return records, reference_rows


def _extract_from_quickbooks_sheet(path: Path, sheet_name: str, source_label: str) -> list[VendorRecord]:
    """File 2 'Raw' and File 3 'vendor' share the same wide QuickBooks-style schema."""
    if not path.exists():
        print(f"  ! missing: {path}", file=sys.stderr)
        return []

    workbook = openpyxl.load_workbook(path, data_only=True)
    if sheet_name not in workbook.sheetnames:
        workbook.close()
        return []
    sheet = workbook[sheet_name]

    rows_iter = sheet.iter_rows(values_only=True)
    headers = next(rows_iter, None)
    if headers is None:
        workbook.close()
        return []

    # Build a header -> column index map. First column may be "*Type" or "Type".
    idx = {str(h).strip().lstrip("*").strip().lower(): i for i, h in enumerate(headers) if h}

    def cell(row: tuple, key: str):
        i = idx.get(key.lower())
        return row[i] if i is not None and i < len(row) else None

    records: list[VendorRecord] = []
    for row in rows_iter:
        vendor_type = normalize_text(cell(row, "type"))
        # only keep rows that include 'vendor' as one of the types
        if "vendor" not in vendor_type.lower():
            continue
        display = normalize_text(cell(row, "displayname"))
        if not display:
            continue

        company = normalize_text(cell(row, "companyname"))
        tax = normalize_tax(cell(row, "taxnumber"))
        email = normalize_text(cell(row, "email"))
        phone = normalize_phone(cell(row, "phone"))
        mobile = normalize_phone(cell(row, "mobile"))
        address = normalize_text(cell(row, "billingaddress"))
        city = normalize_text(cell(row, "billingaddresscity"))
        province = normalize_text(cell(row, "billingaddressprovince"))
        bank_account = normalize_text(cell(row, "bankaccountnumber1"))

        records.append(
            VendorRecord(
                source_file=source_label,
                raw_name=display,
                company_name=company,
                vendor_type=vendor_type,
                tax_number=tax,
                email=email,
                phone=phone,
                mobile=mobile,
                address_line=address,
                city=city,
                province=province,
                has_email=bool(email),
                has_phone=bool(phone or mobile),
                has_tax_number=bool(tax),
                has_bank=bool(bank_account),
            )
        )

    workbook.close()
    return records


# ---------------------------------------------------------------------------
# merge & anonymize
# ---------------------------------------------------------------------------

def merge_records(records: Iterable[VendorRecord]) -> list[VendorRecord]:
    """Dedup by fingerprint. When duplicates exist, fields from the richer
    record win — capability flags merge with OR, contacts fill gaps."""

    merged: dict[str, VendorRecord] = {}
    for rec in records:
        fp = rec.fingerprint()
        existing = merged.get(fp)
        if existing is None:
            merged[fp] = rec
            continue

        # field-by-field merge (existing wins unless empty)
        def prefer(a: str, b: str) -> str:
            return a if a else b

        existing.company_name = prefer(existing.company_name, rec.company_name)
        existing.vendor_type = prefer(existing.vendor_type, rec.vendor_type)
        existing.tax_number = prefer(existing.tax_number, rec.tax_number)
        existing.email = prefer(existing.email, rec.email)
        existing.phone = prefer(existing.phone, rec.phone)
        existing.mobile = prefer(existing.mobile, rec.mobile)
        existing.address_line = prefer(existing.address_line, rec.address_line)
        existing.city = prefer(existing.city, rec.city)
        existing.province = prefer(existing.province, rec.province)
        existing.location_label = prefer(existing.location_label, rec.location_label)
        existing.service_type = prefer(existing.service_type, rec.service_type)
        existing.goods_type = prefer(existing.goods_type, rec.goods_type)

        # capability flags: OR
        existing.capability_pickup |= rec.capability_pickup
        existing.capability_cde |= rec.capability_cde
        existing.capability_cdd |= rec.capability_cdd
        existing.capability_fuso |= rec.capability_fuso
        existing.capability_tronton |= rec.capability_tronton
        existing.capability_dumptruck |= rec.capability_dumptruck
        existing.capability_other_vehicle |= rec.capability_other_vehicle
        existing.has_waste_permit |= rec.has_waste_permit

        # presence flags: recompute from final fields
        existing.has_email = bool(existing.email)
        existing.has_phone = bool(existing.phone or existing.mobile)
        existing.has_tax_number = bool(existing.tax_number)
        existing.has_bank = existing.has_bank or rec.has_bank

        # track multi-source origin
        if rec.source_file not in existing.source_file:
            existing.source_file = f"{existing.source_file}+{rec.source_file}"

    return list(merged.values())


def anonymize_and_emit(records: list[VendorRecord]) -> tuple[list[dict], list[dict]]:
    """Assign vendor_code V001..VNNN and return (cleaned_rows, mapping_rows)."""
    sorted_records = sorted(records, key=lambda r: normalize_name_for_match(r.raw_name))

    cleaned_rows: list[dict] = []
    mapping_rows: list[dict] = []
    for i, rec in enumerate(sorted_records, start=1):
        code = f"V{i:04d}"
        # Capability summary (count of vehicle types supported)
        capability_count = sum(
            [
                rec.capability_pickup,
                rec.capability_cde,
                rec.capability_cdd,
                rec.capability_fuso,
                rec.capability_tronton,
                rec.capability_dumptruck,
                rec.capability_other_vehicle,
            ]
        )

        cleaned_rows.append(
            {
                "vendor_code": code,
                "display_name": code,                          # anonymized public name
                "vendor_type": rec.vendor_type or "vendor",
                "location_label": rec.location_label,
                "city": rec.city,
                "province": rec.province,
                "service_type": rec.service_type,
                "goods_type": rec.goods_type,
                "has_tax_number": int(rec.has_tax_number),
                "has_email": int(rec.has_email),
                "has_phone": int(rec.has_phone),
                "has_bank": int(rec.has_bank),
                "has_waste_permit": int(rec.has_waste_permit),
                "capability_pickup": int(rec.capability_pickup),
                "capability_cde": int(rec.capability_cde),
                "capability_cdd": int(rec.capability_cdd),
                "capability_fuso": int(rec.capability_fuso),
                "capability_tronton": int(rec.capability_tronton),
                "capability_dumptruck": int(rec.capability_dumptruck),
                "capability_other_vehicle": int(rec.capability_other_vehicle),
                "capability_count": capability_count,
                "source_file": rec.source_file,
            }
        )
        mapping_rows.append(
            {
                "vendor_code": code,
                "real_name": rec.raw_name,
                "real_company": rec.company_name,
                "tax_number_present": int(rec.has_tax_number),
            }
        )
    return cleaned_rows, mapping_rows


# ---------------------------------------------------------------------------
# IO
# ---------------------------------------------------------------------------

def write_csv(path: Path, rows: list[dict], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow(row)


def main() -> int:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("Reading source files...")
    f1_records, reference_rows = extract_from_f1_logistik(DEFAULT_SOURCES["F1_logistik"])
    f2_records = _extract_from_quickbooks_sheet(DEFAULT_SOURCES["F2_master_data"], "Raw", "F2_master_data")
    f3_records = _extract_from_quickbooks_sheet(DEFAULT_SOURCES["F3_master_vc"], "vendor", "F3_master_vc")

    raw_counts = {
        "F1_logistik": len(f1_records),
        "F2_master_data": len(f2_records),
        "F3_master_vc": len(f3_records),
        "Pengangkut_Berizin_reference": len(reference_rows),
    }
    print(f"  raw rows: {raw_counts}")

    print("Merging & deduplicating...")
    all_records = [*f1_records, *f2_records, *f3_records]
    merged = merge_records(all_records)
    print(f"  unique vendors: {len(merged)} (from {len(all_records)} raw rows)")

    print("Anonymizing...")
    cleaned_rows, mapping_rows = anonymize_and_emit(merged)

    # ── Emit files ────────────────────────────────────────────────────────
    vendors_csv = OUTPUT_DIR / "vendors_real.csv"
    write_csv(
        vendors_csv,
        cleaned_rows,
        fieldnames=list(cleaned_rows[0].keys()) if cleaned_rows else [],
    )
    print(f"  wrote: {vendors_csv}")

    mapping_csv = OUTPUT_DIR / "anonymization_map.csv"
    write_csv(
        mapping_csv,
        mapping_rows,
        fieldnames=["vendor_code", "real_name", "real_company", "tax_number_present"],
    )
    print(f"  wrote: {mapping_csv}  (PRIVATE — do not commit)")

    if reference_rows:
        reference_csv = OUTPUT_DIR / "pengangkut_berizin_reference.csv"
        write_csv(
            reference_csv,
            reference_rows,
            fieldnames=["company", "address", "kontrak", "armada_berizin", "potensi"],
        )
        print(f"  wrote: {reference_csv}")

    # ── Report ────────────────────────────────────────────────────────────
    sources_with_email = sum(1 for r in cleaned_rows if r["has_email"])
    sources_with_phone = sum(1 for r in cleaned_rows if r["has_phone"])
    sources_with_tax = sum(1 for r in cleaned_rows if r["has_tax_number"])
    sources_with_capability = sum(1 for r in cleaned_rows if r["capability_count"] > 0)
    sources_with_permit = sum(1 for r in cleaned_rows if r["has_waste_permit"])

    report = [
        "=== Vendor Real Data Cleaning Report ===",
        "",
        "Source row counts:",
        *[f"  {k}: {v}" for k, v in raw_counts.items()],
        "",
        f"Total raw vendor rows merged: {len(all_records)}",
        f"Unique vendors after dedup:   {len(merged)}",
        f"Reduction:                    {len(all_records) - len(merged)} rows merged/duplicated",
        "",
        "Field coverage (out of unique vendors):",
        f"  has_tax_number: {sources_with_tax} ({100 * sources_with_tax / max(len(cleaned_rows), 1):.1f}%)",
        f"  has_email:      {sources_with_email} ({100 * sources_with_email / max(len(cleaned_rows), 1):.1f}%)",
        f"  has_phone:      {sources_with_phone} ({100 * sources_with_phone / max(len(cleaned_rows), 1):.1f}%)",
        f"  has_capability: {sources_with_capability} ({100 * sources_with_capability / max(len(cleaned_rows), 1):.1f}%)",
        f"  has_permit:     {sources_with_permit} ({100 * sources_with_permit / max(len(cleaned_rows), 1):.1f}%)",
        "",
        f"Reference (public): Pengangkut Berizin rows: {len(reference_rows)}",
    ]
    report_path = OUTPUT_DIR / "cleaning_report.txt"
    report_path.write_text("\n".join(report) + "\n", encoding="utf-8")
    print(f"  wrote: {report_path}")
    print("")
    print("\n".join(report))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

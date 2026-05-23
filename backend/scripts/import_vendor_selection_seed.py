from __future__ import annotations

import os
import sys
import csv
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker


SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SCRIPT_DIR.parent
ROOT_DIR = BACKEND_DIR.parent

sys.path.append(str(BACKEND_DIR))


def _load_env_file(path: Path) -> None:
    if not path.exists():
        return

    for line in path.read_text().splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


_load_env_file(ROOT_DIR / ".env")
_load_env_file(ROOT_DIR / ".env.docker")

from app.models.vendor import Vendor, VendorCapability, VendorDocument  # noqa: E402


FIXTURE_DIR = BACKEND_DIR / "fixtures" / "vendor_module_roadmap_dummy"
MASTER_PATH = FIXTURE_DIR / "vendor_selection_master_raw.csv"
ASSESSMENT_PATH = FIXTURE_DIR / "vendor_selection_assessment.csv"

DOCUMENT_COLUMN_MAP = {
    "NIB_OSS": "nib_oss_status",
    "NPWP": "npwp_status",
    "COMPANY_PROFILE": "company_profile_status",
    "LOGISTICS_CAPABILITY": "logistics_capability_status",
    "OPERATIONAL_TRANSPORT_DOCS": "operational_transport_docs_status",
    "PROJECT_REFERENCE": "project_reference_status",
    "CERTIFICATION": "certification_status",
}


def _document_status(raw_status: str) -> tuple[str, str] | None:
    normalized = str(raw_status or "").strip().lower()
    if normalized in {"", "missing", "not_available", "not available", "n/a"}:
        return None
    if normalized in {"verified", "approved"}:
        return "verified", "accepted"
    return "pending", "uploaded"


def _selection_status(recommendation: str, qualification_status: str) -> str:
    text = str(recommendation or "").strip().lower()
    if qualification_status == "not_qualified":
        return "not_recommended"
    if "preferred" in text:
        return "preferred"
    if "caution" in text or "conditional" in text:
        return "consider_with_caution"
    if "not" in text and "recommend" in text:
        return "not_recommended"
    return "consider_with_caution"


def _vendor_status(qualification_status: str) -> str:
    if qualification_status == "qualified":
        return "approved"
    if qualification_status == "qualified_with_note":
        return "on_hold"
    return "rejected"


def _operational_status(selection_status: str, qualification_status: str) -> str:
    if qualification_status == "not_qualified":
        return "inactive"
    if selection_status == "preferred":
        return "selected"
    if selection_status == "consider_with_caution":
        return "inactive"
    return "on_hold"


def _placeholder_url(vendor_code: str, document_type: str) -> str:
    return f"https://example.com/vendor-selection/{vendor_code}/{document_type.lower()}.pdf"


def _read_csv_rows(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def _safe_int(value: str | None) -> int | None:
    if value in {None, ""}:
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _safe_float(value: str | None) -> float | None:
    if value in {None, ""}:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _safe_bool(value: str | bool | None) -> bool | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return value
    normalized = str(value).strip().lower()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no"}:
        return False
    return None


def _safe_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(normalized)
    except ValueError:
        return None


def main() -> None:
    if not MASTER_PATH.exists() or not ASSESSMENT_PATH.exists():
        raise SystemExit("Selection fixture files are missing. Generate dummy data first.")

    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise SystemExit("DATABASE_URL is not set. Import script cannot connect to the vendor database.")

    engine = create_engine(
        database_url,
        connect_args={"sslmode": "require"} if "postgresql" in database_url else {},
    )
    Vendor.__table__.create(bind=engine, checkfirst=True)
    VendorCapability.__table__.create(bind=engine, checkfirst=True)
    VendorDocument.__table__.create(bind=engine, checkfirst=True)

    if engine.dialect.name == "postgresql":
        with engine.begin() as connection:
            for statement in [
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS service_coverage TEXT",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS price_range_min INTEGER",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS price_range_max INTEGER",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS pricing_model VARCHAR(100)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS payment_term VARCHAR(100)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS lead_time_commitment VARCHAR(255)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS backup_unit_available BOOLEAN",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS years_in_operation INTEGER",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS project_reference_count INTEGER",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS qualification_status VARCHAR(40)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS selection_status VARCHAR(40)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS selection_score DOUBLE PRECISION",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS selection_recommendation VARCHAR(80)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_risk_probability DOUBLE PRECISION",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_risk_label VARCHAR(40)",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS operational_status VARCHAR(40) DEFAULT 'inactive'",
                "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS external_vendor_code VARCHAR(64)",
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_vendors_external_vendor_code ON vendors (external_vendor_code)",
                "ALTER TABLE vendor_capability ADD COLUMN IF NOT EXISTS fleet_count INTEGER",
            ]:
                connection.execute(text(statement))

    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    master_rows = _read_csv_rows(MASTER_PATH)
    assessment_rows = {row["vendor_id"]: row for row in _read_csv_rows(ASSESSMENT_PATH)}

    created = 0
    updated = 0

    with SessionLocal() as db:
        for master in master_rows:
            row = {**master, **assessment_rows.get(master["vendor_id"], {})}
            qualification_status = row.get("qualification_status") or "not_qualified"
            selection_status = _selection_status(row.get("final_recommendation"), qualification_status)
            vendor_status = _vendor_status(qualification_status)

            vendor = (
                db.query(Vendor)
                .filter(
                    (Vendor.external_vendor_code == row["vendor_id"]) | (Vendor.email == str(row["email"]).lower())
                )
                .first()
            )

            if vendor is None:
                vendor = Vendor(
                    external_vendor_code=row["vendor_id"],
                    name=row["company_name"],
                    email=str(row["email"]).lower(),
                    phone=str(row["phone"]),
                    password_hash="seeded-vendor-no-login",
                    is_active=False,
                )
                db.add(vendor)
                db.flush()
                created += 1
            else:
                updated += 1

            vendor.external_vendor_code = row["vendor_id"]
            vendor.name = row["company_name"]
            vendor.company_name = row["company_name"]
            vendor.contact_person = row.get("contact_person")
            vendor.email = str(row["email"]).lower()
            vendor.phone = str(row["phone"])
            vendor.address = row.get("city")
            vendor.business_type = row.get("business_type")
            vendor.tax_number = f"NPWP-{row['vendor_id']}"
            vendor.service_coverage = row.get("service_area_summary")
            vendor.price_range_min = _safe_int(row.get("price_range_min_idr"))
            vendor.price_range_max = _safe_int(row.get("price_range_max_idr"))
            vendor.pricing_model = row.get("pricing_model")
            payment_term_days = _safe_int(row.get("payment_term_days"))
            vendor.payment_term = f"{payment_term_days} days" if payment_term_days is not None else None
            vendor.lead_time_commitment = (
                f"Respond within {_safe_float(row.get('response_sla_hours')):.1f} hours"
                if _safe_float(row.get("response_sla_hours")) is not None
                else None
            )
            vendor.backup_unit_available = _safe_bool(row.get("backup_unit_available"))
            vendor.years_in_operation = _safe_int(row.get("years_in_operation"))
            vendor.project_reference_count = _safe_int(row.get("reference_project_count"))
            vendor.certification_details = str(row.get("certification_status") or "").replace("_", " ").title() or None
            vendor.project_history = (
                f"{vendor.project_reference_count} reference project(s)"
                if vendor.project_reference_count is not None
                else None
            )
            vendor.status = vendor_status
            vendor.review_note = row.get("reviewer_note")
            vendor.qualification_status = qualification_status
            vendor.selection_status = selection_status
            vendor.selection_score = _safe_float(row.get("ahp_selection_score"))
            vendor.selection_recommendation = row.get("final_recommendation")
            vendor.onboarding_risk_probability = _safe_float(row.get("ml_onboarding_risk_probability"))
            vendor.onboarding_risk_label = row.get("ml_onboarding_risk_label")
            vendor.operational_status = _operational_status(selection_status, qualification_status)
            vendor.reviewed_at = _safe_datetime(row.get("assessment_date"))
            vendor.created_at = _safe_datetime(row.get("created_at")) or vendor.created_at

            capability = vendor.capability
            if capability is None:
                capability = VendorCapability(vendor_id=vendor.id)
                db.add(capability)

            capability.vehicle_type = row.get("vehicle_type") or "General"
            capability.service_type = row.get("service_type") or "General"
            capability.capacity_unit = row.get("capacity_unit")
            capability.fleet_count = _safe_int(row.get("fleet_count"))

            existing_documents = {document.document_type: document for document in vendor.documents}
            for document_type, source_column in DOCUMENT_COLUMN_MAP.items():
                mapped = _document_status(row.get(source_column))
                if mapped is None:
                    continue
                doc_status, evidence_status = mapped
                document = existing_documents.get(document_type)
                if document is None:
                    document = VendorDocument(
                        vendor_id=vendor.id,
                        document_type=document_type,
                        file_url=_placeholder_url(row["vendor_id"], document_type),
                    )
                    db.add(document)

                document.status = doc_status
                document.evidence_status = evidence_status
                document.reject_reason = None

        db.commit()

    print(
        f"Imported vendor selection seed into DB. Created {created} vendor rows and updated {updated} existing rows."
    )


if __name__ == "__main__":
    main()

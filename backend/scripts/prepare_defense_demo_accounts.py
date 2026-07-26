"""Prepare isolated accounts and onboarding state for the capstone defense.

Run inside the backend container so the script uses the same Supabase and SQL
configuration as the application:

    docker compose exec -T backend \
      python -m scripts.prepare_defense_demo_accounts

The script is intentionally idempotent. Running it again restores the driver
and vendor to their pre-approval states without deleting unrelated records.
The shared password must be provided through DEMO_ACCOUNT_PASSWORD or through
backend/.env.demo.local (which is ignored by git).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import sessionmaker
from supabase_auth.errors import AuthApiError

from app.core.supabase_client import supabase_admin
from app.dependencies.auth import get_engine
from app.models.vendor import Company, Vendor, VendorCapability, VendorDocument


BACKEND_ROOT = Path(__file__).resolve().parents[1]
LOCAL_ENV_FILE = BACKEND_ROOT / ".env.demo.local"


def _load_local_demo_env() -> None:
    if not LOCAL_ENV_FILE.exists():
        return

    for raw_line in LOCAL_ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


@dataclass(frozen=True)
class DemoAccount:
    username: str
    full_name: str
    email: str
    phone: str
    requested_role: str
    assigned_role: str | None
    status: str
    site: str | None
    extra_profile: dict | None = None


DRIVER_PROFILE = {
    "date_of_birth": "1994-06-15",
    "address": "Jl. Bypass Ngurah Rai, Sanur, Denpasar Selatan, Bali",
    "address_province": "Bali",
    "address_city_regency": "Denpasar",
    "address_district": "Denpasar Selatan",
    "address_detail": "Jl. Bypass Ngurah Rai, Sanur",
    "emergency_contact_name": "Demo Emergency Contact",
    "emergency_contact_phone": "+6281234002099",
    "ktp_url": "https://example.com/sm4ils-demo/driver-ktp.pdf",
    "sim_url": "https://example.com/sm4ils-demo/driver-sim.pdf",
    "photo_url": "https://example.com/sm4ils-demo/driver-photo.jpg",
}


ACCOUNTS = (
    DemoAccount(
        username="DEMOCUSTOMER2",
        full_name="Demo Customer EcoBali",
        email="democustomer2@gmail.com",
        phone="+6281234002001",
        requested_role="customer",
        assigned_role="customer",
        status="approved",
        site="ecobali",
    ),
    DemoAccount(
        username="DEMOADMIN2",
        full_name="Demo System Administrator",
        email="demoadmin2@example.com",
        phone="+6281234002002",
        requested_role="super_admin",
        assigned_role="super_admin",
        status="approved",
        site="all",
    ),
    DemoAccount(
        username="DEMOOPS2",
        full_name="Demo Operational Admin",
        email="demoops2@example.com",
        phone="+6281234002003",
        requested_role="admin_operational",
        assigned_role="admin_operational",
        status="approved",
        site="ecobali",
    ),
    DemoAccount(
        username="DEMODRIVER2",
        full_name="Demo Driver EcoBali",
        email="demodriver2@example.com",
        phone="+6281234002004",
        requested_role="driver",
        assigned_role=None,
        status="submitted",
        site="ecobali",
        extra_profile=DRIVER_PROFILE,
    ),
    DemoAccount(
        username="DEMOVENDOR2",
        full_name="Demo Logistics Vendor",
        email="demovendor2@example.com",
        phone="+6281234002005",
        requested_role="vendor",
        assigned_role=None,
        status="submitted",
        site=None,
        extra_profile={
            "company_name": "PT Demo Angkut Lestari",
            "nib": "DEMO-NIB-2026-002",
            "fleet_size": "8",
            "capacity": "Medium and large collection fleet",
            "license_url": "https://example.com/sm4ils-demo/vendor-license.pdf",
            "env_url": "https://example.com/sm4ils-demo/vendor-environmental-permit.pdf",
            "safety_url": "https://example.com/sm4ils-demo/vendor-safety-certificate.pdf",
        },
    ),
    DemoAccount(
        username="DEMOPROCUREMENT2",
        full_name="Demo Procurement Staff",
        email="demoprocurement2@example.com",
        phone="+6281234002006",
        requested_role="procurement_staff",
        assigned_role="procurement_staff",
        status="approved",
        site="all",
        extra_profile={
            "employee_card_url": "https://example.com/sm4ils-demo/procurement-assignment.pdf",
        },
    ),
)


def _find_profile(account: DemoAccount) -> dict | None:
    by_username = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("username", account.username)
        .limit(1)
        .execute()
    )
    if by_username.data:
        return by_username.data[0]

    by_email = (
        supabase_admin.table("profiles")
        .select("*")
        .ilike("email", account.email)
        .limit(1)
        .execute()
    )
    return by_email.data[0] if by_email.data else None


def _create_auth_user(account: DemoAccount, password: str) -> str:
    try:
        response = supabase_admin.auth.admin.create_user(
            {
                "email": account.email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {
                    "defense_demo": True,
                    "requested_role": account.requested_role,
                },
            }
        )
    except AuthApiError as exc:
        raise RuntimeError(
            f"Could not create {account.username}. An auth user may already exist "
            "without a matching profile; reconcile that account before retrying."
        ) from exc

    user = getattr(response, "user", None)
    if not user:
        raise RuntimeError(f"Supabase did not return an auth user for {account.username}")
    return str(user.id)


def _prepare_account(account: DemoAccount, password: str) -> dict:
    existing = _find_profile(account)
    user_id = str(existing["id"]) if existing else _create_auth_user(account, password)

    # Rehearsals use a shared temporary password. The account IDs stay stable,
    # so any legitimate demo-only relationships remain attached.
    supabase_admin.auth.admin.update_user_by_id(
        user_id,
        {
            "password": password,
            "email_confirm": True,
        },
    )

    # Preserve the existing auth/profile email when reusing DEMOCUSTOMER2; this
    # avoids case-only drift from an account that already existed before this
    # script was introduced.
    profile_email = existing.get("email") if existing else account.email
    payload = {
        "id": user_id,
        "username": account.username,
        "full_name": account.full_name,
        "email": profile_email,
        "phone": account.phone,
        "role": account.assigned_role,
        "requested_role": account.requested_role,
        "site": account.site,
        "status": account.status,
        "review_note": None,
        "reviewed_at": None,
        "reviewed_by": None,
        **(account.extra_profile or {}),
    }

    if existing:
        response = (
            supabase_admin.table("profiles")
            .update(payload)
            .eq("id", user_id)
            .execute()
        )
    else:
        response = supabase_admin.table("profiles").insert(payload).execute()

    if not response.data:
        raise RuntimeError(f"Profile write failed for {account.username}")
    return response.data[0]


def _stage_driver_pending(driver_profile: dict) -> None:
    # If a previous rehearsal approved the driver, leave the master row in place
    # but make it inactive. The live approval flow will activate it again.
    (
        supabase_admin.table("drivers")
        .update({"status": "inactive"})
        .eq("profile_id", driver_profile["id"])
        .execute()
    )


def _stage_vendor_review(vendor_profile: dict) -> str:
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=get_engine())
    db = SessionLocal()
    try:
        vendor = (
            db.query(Vendor)
            .filter(Vendor.user_id == str(vendor_profile["id"]))
            .one_or_none()
        )
        if vendor is None:
            vendor = Vendor(
                user_id=str(vendor_profile["id"]),
                email=vendor_profile["email"].lower(),
                password_hash="managed-by-supabase-auth",
                name=vendor_profile["full_name"],
                phone=vendor_profile["phone"],
            )
            db.add(vendor)
            db.flush()

        vendor.name = vendor_profile["full_name"]
        vendor.phone = vendor_profile["phone"]
        vendor.company_name = "PT Demo Angkut Lestari"
        vendor.contact_person = "Demo Vendor Contact"
        vendor.address = "Jl. Cargo Permai No. 2, Denpasar, Bali"
        vendor.business_type = "Waste Logistics Partner"
        vendor.tax_number = "DEMO-NPWP-2026-002"
        vendor.service_coverage = "EcoBali service area"
        vendor.price_range_min = 850_000
        vendor.price_range_max = 1_250_000
        vendor.pricing_model = "Per route"
        vendor.payment_term = "30 days"
        vendor.lead_time_commitment = "Respond within 12 hours"
        vendor.backup_unit_available = True
        vendor.years_in_operation = 6
        vendor.project_reference_count = 8
        vendor.certification_details = "Fleet safety and waste-hauling compliance records available"
        vendor.project_history = "EcoBali pilot logistics support references"
        vendor.status = "pending"
        vendor.is_active = False
        vendor.qualification_status = None
        vendor.selection_status = None
        vendor.selection_score = None
        vendor.selection_recommendation = None
        vendor.operational_status = "inactive"
        vendor.review_note = None
        vendor.reviewed_by = None
        vendor.reviewed_at = None
        vendor.submitted_for_review_at = datetime.utcnow()

        if vendor.company is None:
            vendor.company = Company(
                company_name=vendor.company_name,
                address=vendor.address,
                city="Denpasar",
            )
        else:
            vendor.company.company_name = vendor.company_name
            vendor.company.address = vendor.address
            vendor.company.city = "Denpasar"

        if vendor.capability is None:
            vendor.capability = VendorCapability(
                vehicle_type="Box truck and light truck",
                service_type="Non-organic waste hauling",
                capacity_unit="2-8 ton per vehicle",
                fleet_count=8,
            )
        else:
            vendor.capability.vehicle_type = "Box truck and light truck"
            vendor.capability.service_type = "Non-organic waste hauling"
            vendor.capability.capacity_unit = "2-8 ton per vehicle"
            vendor.capability.fleet_count = 8

        required_documents = {
            "NIB_OSS": "vendor-nib.pdf",
            "NPWP": "vendor-npwp.pdf",
            "COMPANY_PROFILE": "vendor-company-profile.pdf",
            "LOGISTICS_CAPABILITY": "vendor-logistics-capability.pdf",
            "IZIN_ANGKUT_SAMPAH_DLH": "vendor-dlh-permit.pdf",
        }
        documents_by_type = {document.document_type: document for document in vendor.documents}
        for document_type, filename in required_documents.items():
            document = documents_by_type.get(document_type)
            if document is None:
                document = VendorDocument(document_type=document_type, file_url="")
                vendor.documents.append(document)
            document.file_url = f"https://example.com/sm4ils-demo/{filename}"
            document.status = "verified"
            document.evidence_status = "accepted"
            document.reject_reason = None
            document.reviewed_by = "defense-demo-precheck"
            document.reviewed_at = datetime.utcnow()

        db.commit()
        db.refresh(vendor)
        return str(vendor.id)
    finally:
        db.close()


def main() -> None:
    _load_local_demo_env()
    password = os.getenv("DEMO_ACCOUNT_PASSWORD", "").strip()
    if len(password) < 12:
        raise RuntimeError(
            "Set DEMO_ACCOUNT_PASSWORD to a temporary password of at least 12 characters "
            "in backend/.env.demo.local before running this script."
        )

    prepared = {}
    for account in ACCOUNTS:
        prepared[account.username] = _prepare_account(account, password)

    _stage_driver_pending(prepared["DEMODRIVER2"])
    vendor_id = _stage_vendor_review(prepared["DEMOVENDOR2"])

    print("Defense demo accounts are ready:")
    for account in ACCOUNTS:
        profile = prepared[account.username]
        print(
            f"- {account.username}: role={profile.get('role') or '-'}, "
            f"requested={profile.get('requested_role')}, status={profile.get('status')}"
        )
    print(f"- DEMOVENDOR2 vendor record: {vendor_id}")
    print("Password loaded from DEMO_ACCOUNT_PASSWORD; it was not printed.")


if __name__ == "__main__":
    main()

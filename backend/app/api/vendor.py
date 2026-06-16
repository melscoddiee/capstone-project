from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.auth import get_current_user as get_profile_user
from app.core.rbac import has_effective_role
from app.dependencies.auth import get_current_vendor, get_db, get_engine
from app.models.vendor import Company, Vendor, VendorCapability, VendorDocument
from app.schemas.procurement import (
    VendorDocumentLinkRequest,
    VendorFeedbackResponse,
    VendorPerformanceInput,
)
from app.schemas.vendor import (
    CompanyCreate,
    CompanyResponse,
    VendorCreate,
    VendorLogin,
    VendorLoginResponse,
    VendorResponse,
)
from app.services.procurement_service import (
    get_vendor_feedback,
    link_vendor_document,
    submit_vendor_performance,
)
from app.services.auth_service import require_legacy_vendor_auth_enabled
from app.services.vendor_service import (
    create_company,
    get_company_by_vendor,
    login_vendor,
    register_vendor,
)


router = APIRouter()


def _require_vendor_profile(current_user: dict) -> dict:
    if not has_effective_role(current_user, "vendor"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return current_user


def init_vendor_tables() -> None:
    engine = get_engine()
    Vendor.__table__.create(bind=engine, checkfirst=True)
    Company.__table__.create(bind=engine, checkfirst=True)
    VendorCapability.__table__.create(bind=engine, checkfirst=True)
    VendorDocument.__table__.create(bind=engine, checkfirst=True)

    if engine.dialect.name == "postgresql":
        statements = [
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS user_id VARCHAR(36)",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending'",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS company_name VARCHAR(255)",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS contact_person VARCHAR(255)",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS address TEXT",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS business_type VARCHAR(100)",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS tax_number VARCHAR(100)",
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
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS certification_details TEXT",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS project_history TEXT",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS review_note TEXT",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(36)",
            "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITHOUT TIME ZONE",
            "UPDATE vendors SET status = COALESCE(status, 'pending')",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_vendors_user_id ON vendors (user_id)",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_vendors_external_vendor_code ON vendors (external_vendor_code)",
            "ALTER TABLE vendor_capability ADD COLUMN IF NOT EXISTS capacity_unit VARCHAR(100)",
            "ALTER TABLE vendor_capability ADD COLUMN IF NOT EXISTS fleet_count INTEGER",
            "ALTER TABLE vendor_capability ALTER COLUMN vehicle_type TYPE TEXT",
            "ALTER TABLE vendor_capability ALTER COLUMN service_type TYPE TEXT",
            "ALTER TABLE vendor_documents ALTER COLUMN document_type TYPE VARCHAR(50)",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending'",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS evidence_status VARCHAR(30)",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS reject_reason TEXT",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS expiry_date TIMESTAMP WITHOUT TIME ZONE",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS resubmission_count INTEGER DEFAULT 0",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(36)",
            "ALTER TABLE vendor_documents ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITHOUT TIME ZONE",
            "UPDATE vendor_documents SET status = 'verified' WHERE status = 'approved'",
        ]

        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))


@router.post("/register", response_model=VendorResponse, status_code=status.HTTP_201_CREATED)
def register_vendor_route(data: VendorCreate, db: Session = Depends(get_db)):
    require_legacy_vendor_auth_enabled()
    return register_vendor(db, data)


@router.post("/login", response_model=VendorLoginResponse)
def login_vendor_route(data: VendorLogin, db: Session = Depends(get_db)):
    require_legacy_vendor_auth_enabled()
    token = login_vendor(db, data)
    return VendorLoginResponse(access_token=token)


@router.get("/me", response_model=VendorResponse)
def get_vendor_profile(current_vendor: Vendor = Depends(get_current_vendor)):
    return current_vendor


@router.post("/company", response_model=CompanyResponse, status_code=status.HTTP_201_CREATED)
def create_company_route(
    data: CompanyCreate,
    db: Session = Depends(get_db),
    current_vendor: Vendor = Depends(get_current_vendor),
):
    return create_company(db, str(current_vendor.id), data)


@router.get("/company", response_model=CompanyResponse | None)
def get_company_route(
    db: Session = Depends(get_db),
    current_vendor: Vendor = Depends(get_current_vendor),
):
    return get_company_by_vendor(db, str(current_vendor.id))


@router.post("/performance")
def submit_vendor_performance_route(
    payload: VendorPerformanceInput,
    current_user=Depends(get_profile_user),
):
    current_user = _require_vendor_profile(current_user)
    normalized_payload = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()

    return {"data": submit_vendor_performance(current_user["id"], normalized_payload)}


@router.post("/documents/link")
def link_vendor_document_route(
    payload: VendorDocumentLinkRequest,
    current_user=Depends(get_profile_user),
):
    current_user = _require_vendor_profile(current_user)

    return {
        "data": link_vendor_document(
            current_user["id"],
            payload.document_type,
            payload.file_url,
        )
    }


@router.get("/feedback", response_model=VendorFeedbackResponse)
def get_vendor_feedback_route(current_user=Depends(get_profile_user)):
    current_user = _require_vendor_profile(current_user)

    return get_vendor_feedback(current_user["id"])

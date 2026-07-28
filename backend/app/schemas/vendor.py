from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class VendorCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    phone: str = Field(..., min_length=6, max_length=50)


class VendorLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)


class VendorResponse(BaseModel):
    id: UUID
    name: str
    email: EmailStr
    phone: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True
        orm_mode = True


class CompanyCreate(BaseModel):
    company_name: str = Field(..., min_length=2, max_length=255)
    address: str = Field(..., min_length=5)
    city: str = Field(..., min_length=2, max_length=100)


class CompanyResponse(BaseModel):
    id: UUID
    company_name: str
    address: str
    city: str
    created_at: datetime

    class Config:
        from_attributes = True
        orm_mode = True


class VendorLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


VendorStatus = Literal["pending", "approved", "rejected", "on_hold", "revision_requested"]
VendorQualificationStatus = Literal["not_qualified", "compliance_review", "qualified_with_note", "qualified"]
VendorSelectionStatus = Literal["not_recommended", "consider_with_caution", "preferred"]
VendorDocumentType = Literal[
    "NIB_OSS",
    "NPWP",
    "COMPANY_PROFILE",
    "LOGISTICS_CAPABILITY",
    "OPERATIONAL_TRANSPORT_DOCS",
    "IZIN_ANGKUT_SAMPAH_DLH",
    "SERTIFIKASI_PENGELOLAAN_LIMBAH",
    "PROJECT_REFERENCE",
    "CERTIFICATION",
    "SUPPORTING",
]
VendorDocumentStatus = Literal["pending", "verified", "approved", "rejected"]


class VendorProfileCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)


class VendorCapabilityPayload(BaseModel):
    vehicle_type: str = Field(..., min_length=2, max_length=1000)
    service_type: str = Field(..., min_length=2, max_length=1000)
    capacity_unit: str | None = Field(default=None, max_length=100)
    fleet_count: int | None = Field(default=None, ge=0, le=100000)


class VendorProfileUpdate(BaseModel):
    # All fields optional so vendors can save sections independently as drafts.
    # The final "Submit for Review" endpoint enforces full completeness before
    # the vendor enters procurement's qualification queue.
    company_name: str | None = Field(default=None, min_length=2, max_length=255)
    contact_person: str | None = Field(default=None, min_length=2, max_length=255)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=6, max_length=50)
    address: str | None = Field(default=None, min_length=5)
    business_type: str | None = Field(default=None, min_length=2, max_length=100)
    tax_number: str | None = Field(default=None, min_length=5, max_length=100)
    service_coverage: str | None = Field(default=None, min_length=2, max_length=2000)
    price_range_min: int | None = Field(default=None, ge=0)
    price_range_max: int | None = Field(default=None, ge=0)
    pricing_model: str | None = Field(default=None, min_length=2, max_length=100)
    payment_term: str | None = Field(default=None, min_length=2, max_length=100)
    lead_time_commitment: str | None = Field(default=None, max_length=255)
    backup_unit_available: bool | None = None
    years_in_operation: int | None = Field(default=None, ge=0, le=1000)
    project_reference_count: int | None = Field(default=None, ge=0, le=100000)
    certification_details: str | None = Field(default=None, max_length=2000)
    project_history: str | None = Field(default=None, max_length=2000)
    vehicle_type: str | None = Field(default=None, min_length=2, max_length=1000)
    service_type: str | None = Field(default=None, min_length=2, max_length=1000)
    capacity_unit: str | None = Field(default=None, max_length=100)
    fleet_count: int | None = Field(default=None, ge=0, le=100000)

    model_config = {"extra": "ignore"}


class VendorCapabilityResponse(BaseModel):
    vehicle_type: str
    service_type: str
    capacity_unit: str | None = None
    fleet_count: int | None = None


class VendorDocumentCreate(BaseModel):
    document_type: VendorDocumentType
    file_url: str = Field(..., min_length=10)


class VendorDocumentReviewRequest(BaseModel):
    reason: str = Field(..., min_length=2, max_length=2000)
    action: Literal["send_back", "reject"] = "send_back"


class VendorDocumentResponse(BaseModel):
    id: UUID
    document_type: VendorDocumentType
    file_url: str
    status: VendorDocumentStatus
    evidence_status: str | None = None
    reject_reason: str | None = None
    expiry_date: datetime | None = None
    resubmission_count: int = 0
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
        orm_mode = True


class VendorEvaluationSummaryResponse(BaseModel):
    performance_id: UUID
    evaluation_period: str | None = None
    assessment_type: str | None = None
    criteria_version: str | None = None
    scoring_version: str | None = None
    ahp_score: float | None = None
    total_score: float
    weighted_total_score: float
    status: Literal["Good", "Average", "Poor"]
    risk_level: str
    recommendation: str
    ml_prediction: str | None = None
    ml_target: str | None = None
    ml_probability: float | None = None
    ml_model_version: str | None = None
    ml_explanation: str | None = None
    decision_note: str | None = None
    created_at: datetime


class VendorReviewLogResponse(BaseModel):
    review_id: UUID
    entity_type: str
    entity_id: str
    action: str
    from_status: str | None = None
    to_status: str | None = None
    reviewer_id: str | None = None
    actor_role: str | None = None
    review_note: str | None = None
    reject_reason: str | None = None
    evidence_status: str | None = None
    created_at: datetime


class VendorProfileResponse(BaseModel):
    id: UUID
    user_id: str | None = None
    name: str
    status: VendorStatus
    created_at: datetime
    email: EmailStr | None = None
    phone: str | None = None
    username: str | None = None
    company_name: str | None = None
    contact_person: str | None = None
    address: str | None = None
    business_type: str | None = None
    tax_number: str | None = None
    service_coverage: str | None = None
    price_range_min: int | None = None
    price_range_max: int | None = None
    pricing_model: str | None = None
    payment_term: str | None = None
    lead_time_commitment: str | None = None
    backup_unit_available: bool | None = None
    years_in_operation: int | None = None
    project_reference_count: int | None = None
    certification_details: str | None = None
    project_history: str | None = None
    qualification_status: VendorQualificationStatus = "not_qualified"
    selection_status: VendorSelectionStatus | None = None
    selection_score: float | None = None
    selection_recommendation: str | None = None
    onboarding_risk_probability: float | None = None
    onboarding_risk_label: str | None = None
    operational_status: str = "inactive"
    external_vendor_code: str | None = None
    review_note: str | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    capability: VendorCapabilityResponse | None = None
    documents: list[VendorDocumentResponse] = Field(default_factory=list)
    profile_complete: bool = False
    required_documents_uploaded: bool = False
    documents_approved: bool = False
    is_vendor_valid: bool = False
    ready_for_evaluation: bool = False
    in_evaluation_stage: bool = False
    ready_for_selection: bool = False
    document_status: str = "missing"
    validation_issues: list[str] = Field(default_factory=list)
    current_journey_step: str = "profile"
    review_history: list[VendorReviewLogResponse] = Field(default_factory=list)
    latest_evaluation: VendorEvaluationSummaryResponse | None = None
    evaluation_history: list[VendorEvaluationSummaryResponse] = Field(default_factory=list)
    qualification_score: dict | None = None
    revision_count: int = 0
    last_send_back_reason: str | None = None
    last_send_back_at: datetime | None = None
    submitted_for_review_at: datetime | None = None
    revision_updated_at: datetime | None = None
    workflow_version: int = 1

    class Config:
        from_attributes = True
        orm_mode = True


class VendorProfileSummaryResponse(BaseModel):
    id: UUID
    user_id: str | None = None
    name: str
    status: VendorStatus
    created_at: datetime
    email: EmailStr | None = None
    phone: str | None = None
    username: str | None = None
    company_name: str | None = None
    contact_person: str | None = None
    address: str | None = None
    business_type: str | None = None
    tax_number: str | None = None
    service_coverage: str | None = None
    price_range_min: int | None = None
    price_range_max: int | None = None
    pricing_model: str | None = None
    payment_term: str | None = None
    lead_time_commitment: str | None = None
    backup_unit_available: bool | None = None
    years_in_operation: int | None = None
    project_reference_count: int | None = None
    qualification_status: VendorQualificationStatus = "not_qualified"
    selection_status: VendorSelectionStatus | None = None
    selection_score: float | None = None
    selection_recommendation: str | None = None
    onboarding_risk_probability: float | None = None
    onboarding_risk_label: str | None = None
    operational_status: str = "inactive"
    external_vendor_code: str | None = None
    review_note: str | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    capability: VendorCapabilityResponse | None = None
    profile_complete: bool = False
    required_documents_uploaded: bool = False
    documents_approved: bool = False
    is_vendor_valid: bool = False
    ready_for_evaluation: bool = False
    in_evaluation_stage: bool = False
    ready_for_selection: bool = False
    document_status: str = "missing"
    validation_issues: list[str] = Field(default_factory=list)
    current_journey_step: str = "profile"
    latest_evaluation: VendorEvaluationSummaryResponse | None = None
    uploaded_required_count: int = 0
    verified_required_count: int = 0
    required_document_count: int = 0
    workflow_version: int = 1

    class Config:
        from_attributes = True
        orm_mode = True


class VendorProfileListResponse(BaseModel):
    items: list[VendorProfileSummaryResponse] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 0
    has_next: bool = False
    has_previous: bool = False


class VendorProfileDecisionResponse(BaseModel):
    id: UUID
    user_id: str | None = None
    name: str
    status: VendorStatus
    created_at: datetime
    ready_for_evaluation: bool = False
    in_evaluation_stage: bool = False
    document_status: str = "missing"
    profile_complete: bool = False
    documents_approved: bool = False


class VendorProfileDecisionRequest(BaseModel):
    action: Literal["accept", "accept_with_note", "hold", "reject", "send_back", "resume", "reopen"]
    reason: str | None = Field(default=None, max_length=2000)


class VendorSelectionDecisionRequest(BaseModel):
    selection_status: VendorSelectionStatus
    reason: str | None = Field(default=None, max_length=2000)

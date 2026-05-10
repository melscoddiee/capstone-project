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


VendorStatus = Literal["pending", "approved", "rejected", "on_hold"]
VendorDocumentType = Literal[
    "SIUP",
    "NPWP",
    "CERTIFICATION",
    "PROJECT_HISTORY",
    "SUPPORTING",
    "KTP",
    "KIR",
    "STNK",
    "SOP",
]
VendorDocumentStatus = Literal["pending", "verified", "approved", "rejected"]


class VendorProfileCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)


class VendorCapabilityPayload(BaseModel):
    vehicle_type: str = Field(..., min_length=2, max_length=1000)
    service_type: str = Field(..., min_length=2, max_length=1000)
    capacity_unit: str | None = Field(default=None, max_length=100)


class VendorProfileUpdate(BaseModel):
    company_name: str = Field(..., min_length=2, max_length=255)
    contact_person: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    phone: str = Field(..., min_length=6, max_length=50)
    address: str = Field(..., min_length=5)
    business_type: str = Field(..., min_length=2, max_length=100)
    tax_number: str = Field(..., min_length=5, max_length=100)
    certification_details: str = Field(..., min_length=5, max_length=2000)
    project_history: str = Field(..., min_length=5, max_length=2000)
    vehicle_type: str | None = Field(default=None, min_length=2, max_length=1000)
    service_type: str | None = Field(default=None, min_length=2, max_length=1000)
    capacity_unit: str | None = Field(default=None, max_length=100)


class VendorCapabilityResponse(BaseModel):
    vehicle_type: str
    service_type: str
    capacity_unit: str | None = None


class VendorDocumentCreate(BaseModel):
    document_type: VendorDocumentType
    file_url: str = Field(..., min_length=10)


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
    certification_details: str | None = None
    project_history: str | None = None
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
    document_status: str = "missing"
    validation_issues: list[str] = Field(default_factory=list)
    current_journey_step: str = "profile"
    review_history: list[VendorReviewLogResponse] = Field(default_factory=list)
    latest_evaluation: VendorEvaluationSummaryResponse | None = None
    evaluation_history: list[VendorEvaluationSummaryResponse] = Field(default_factory=list)

    class Config:
        from_attributes = True
        orm_mode = True


class VendorProfileDecisionResponse(BaseModel):
    id: UUID
    user_id: str | None = None
    name: str
    status: VendorStatus
    created_at: datetime
    ready_for_evaluation: bool = False
    document_status: str = "missing"
    profile_complete: bool = False
    documents_approved: bool = False


class VendorProfileDecisionRequest(BaseModel):
    action: Literal["accept", "hold", "reject"]
    reason: str | None = Field(default=None, max_length=2000)

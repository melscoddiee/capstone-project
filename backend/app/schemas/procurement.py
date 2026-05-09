from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


DocumentType = Literal["license", "environment", "safety"]


class VendorDocumentLinkRequest(BaseModel):
    document_type: DocumentType
    file_url: str = Field(..., min_length=10)


class VendorPerformanceInput(BaseModel):
    punctuality_score: float = Field(..., ge=0, le=100)
    reliability_score: float = Field(..., ge=0, le=100)
    compliance_score: float = Field(..., ge=0, le=100)


class EvaluationCriteriaResponse(BaseModel):
    criteria_name: str
    weight: float


class VendorFeedbackResponse(BaseModel):
    status: str
    feedback: str
    recommendation: str
    updated_at: datetime | None = None


class VendorDirectoryResponse(BaseModel):
    id: str
    username: str | None = None
    full_name: str | None = None
    company_name: str | None = None
    email: str | None = None
    phone: str | None = None
    site: str | None = None
    status: str | None = None
    license_url: str | None = None
    env_url: str | None = None
    safety_url: str | None = None


class EvaluationBreakdownResponse(BaseModel):
    criteria_name: str
    weight: float
    score: float
    weighted_score: float


class VendorEvaluationResponse(BaseModel):
    vendor_id: str
    vendor_name: str
    ranking: int
    total_score: float
    risk_level: str
    recommendation: str
    feedback: str
    breakdown: list[EvaluationBreakdownResponse]
    created_at: datetime | None = None

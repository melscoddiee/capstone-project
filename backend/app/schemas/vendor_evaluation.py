from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


AssessmentType = Literal["monthly"]
ScoreCategory = Literal["strong", "acceptable", "follow_up"]
VendorEvaluationStatus = Literal["Good", "Average", "Poor"]


class EvaluationCriteriaResponse(BaseModel):
    criteria_id: UUID
    criteria_code: str
    criteria_name: str
    criteria_version: str | None = None
    criteria_domain: str | None = None
    ahp_weight: float
    description: str | None = None
    scoring_guidance: str | None = None


class VendorEvaluationItemCreate(BaseModel):
    criteria_id: UUID
    score_category: ScoreCategory
    poin: float = Field(..., ge=0, le=100)
    tindak_lanjut: str | None = Field(default=None, max_length=500)


class VendorEvaluationCreate(BaseModel):
    evaluation_period: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    assessment_type: AssessmentType
    documentation_basis: str = Field(default="documented_records", max_length=40)
    incident_flag: bool = False
    incident_summary: str | None = Field(default=None, max_length=1000)
    items: list[VendorEvaluationItemCreate] = Field(..., min_length=1)


class VendorEvaluationItemResponse(BaseModel):
    criteria_id: UUID
    criteria_name: str
    criteria_code: str | None = None
    criteria_domain: str | None = None
    ahp_weight: float
    score_category: ScoreCategory | None = None
    scoring_version: str | None = None
    poin: float
    ada_bukti: bool
    evidence_status: str | None = None
    tindak_lanjut: str | None = None
    normalized_score: float
    weighted_score: float


class VendorEvaluationResponse(BaseModel):
    performance_id: UUID
    vendor_id: str
    vendor_name: str
    evaluated_by: str | None = None
    evaluation_period: str | None = None
    assessment_type: str | None = None
    criteria_version: str | None = None
    scoring_version: str | None = None
    documentation_basis: str | None = None
    incident_flag: bool = False
    incident_summary: str | None = None
    ahp_score: float | None = None
    total_score: float
    weighted_total_score: float
    status: VendorEvaluationStatus
    risk_level: str
    ml_prediction: Literal["Good", "Average", "Poor"] | None = None
    ml_target: str | None = None
    ml_probability: float | None = None
    ml_model_version: str | None = None
    ml_explanation: str | None = None
    feedback: str
    recommendation: str
    decision_guidance: str
    decision_note: str | None = None
    created_at: datetime
    items: list[VendorEvaluationItemResponse] = Field(default_factory=list)


class VendorPublicEvaluationItemResponse(BaseModel):
    criteria_code: str | None = None
    criteria_name: str
    criteria_domain: str | None = None
    score_category: ScoreCategory | None = None
    feedback_status: str
    feedback_note: str
    follow_up_note: str | None = None


class VendorPublicEvaluationResponse(BaseModel):
    vendor_name: str | None = None
    evaluation_status: str
    performance_category: VendorEvaluationStatus | None = None
    ml_prediction_category: VendorEvaluationStatus | None = None
    insight: str
    recommendation: str
    decision_note: str
    evaluation_period: str | None = None
    assessment_type: str | None = None
    scoring_version: str | None = None
    updated_at: datetime | None = None
    items: list[VendorPublicEvaluationItemResponse] = Field(default_factory=list)


class VendorEvaluationRankingResponse(BaseModel):
    ranking: int
    performance_id: UUID
    vendor_id: str
    vendor_name: str
    evaluation_period: str | None = None
    criteria_version: str | None = None
    scoring_version: str | None = None
    ahp_score: float | None = None
    total_score: float
    weighted_total_score: float
    status: VendorEvaluationStatus
    risk_level: str
    recommendation: str
    ml_prediction: Literal["Good", "Average", "Poor"] | None = None
    ml_target: str | None = None
    ml_probability: float | None = None
    ml_model_version: str | None = None
    created_at: datetime

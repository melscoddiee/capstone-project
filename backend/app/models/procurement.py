from datetime import datetime
import uuid

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, JSON, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base, relationship


Base = declarative_base()


class EvaluationCriteria(Base):
    __tablename__ = "evaluation_criteria"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    criteria_name = Column(String(100), nullable=False, unique=True, index=True)
    criteria_code = Column(String(20), nullable=True, index=True)
    criteria_version = Column(String(40), nullable=True, index=True)
    criteria_domain = Column(String(50), nullable=True, index=True)
    weight = Column(Float, nullable=False)
    ahp_weight = Column(Float, nullable=True)
    description = Column(Text, nullable=True)
    scoring_guidance = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")

    assessment_items = relationship("VPEAssessmentItem", back_populates="criteria")


class VendorPerformance(Base):
    __tablename__ = "vendor_performance"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendor_id = Column(String(36), nullable=False, index=True)
    evaluated_by = Column(String(36), nullable=True, index=True)
    evaluation_period = Column(String(20), nullable=True, index=True)
    assessment_type = Column(String(20), nullable=True)
    criteria_version = Column(String(40), nullable=True, index=True)
    scoring_version = Column(String(40), nullable=True)
    documentation_basis = Column(String(40), nullable=True)
    incident_flag = Column(Boolean, nullable=False, default=False, server_default="false")
    incident_summary = Column(Text, nullable=True)
    weighted_total_score = Column(Float, nullable=True)
    ahp_score = Column(Float, nullable=True)
    ahp_status = Column(String(20), nullable=True)
    punctuality_score = Column(Float, nullable=False)
    reliability_score = Column(Float, nullable=False)
    compliance_score = Column(Float, nullable=False)
    total_score = Column(Float, nullable=False)
    risk_level = Column(String(20), nullable=False)
    ml_prediction = Column(String(20), nullable=True)
    ml_target = Column(String(50), nullable=True)
    ml_probability = Column(Float, nullable=True)
    ml_model_version = Column(String(100), nullable=True)
    ml_explanation = Column(Text, nullable=True)
    feedback = Column(Text, nullable=False)
    recommendation = Column(Text, nullable=False)
    decision_note = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    assessment_items = relationship(
        "VPEAssessmentItem",
        back_populates="performance",
        cascade="all, delete-orphan",
    )


class VPEAssessmentItem(Base):
    __tablename__ = "vpe_assessment_item"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    performance_id = Column(
        UUID(as_uuid=True),
        ForeignKey("vendor_performance.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    criteria_id = Column(
        UUID(as_uuid=True),
        ForeignKey("evaluation_criteria.id"),
        nullable=False,
        index=True,
    )
    assessment_type = Column(String(20), nullable=False)
    score_category = Column(String(20), nullable=True)
    scoring_version = Column(String(40), nullable=True)
    poin = Column(Float, nullable=False)
    ada_bukti = Column(Boolean, nullable=False, default=False)
    evidence_status = Column(String(30), nullable=True)
    tindak_lanjut = Column(Text, nullable=True)
    normalized_score = Column(Float, nullable=False)
    weighted_score = Column(Float, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    performance = relationship("VendorPerformance", back_populates="assessment_items")
    criteria = relationship("EvaluationCriteria", back_populates="assessment_items")


class EvaluationCriteriaVersion(Base):
    __tablename__ = "evaluation_criteria_versions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    version_code = Column(String(40), nullable=False, unique=True, index=True)
    effective_from = Column(String(20), nullable=False)
    effective_to = Column(String(20), nullable=True)
    consistency_ratio = Column(Float, nullable=False)
    is_active = Column(Boolean, nullable=False, default=False, server_default="false")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class AHPPairwiseComparison(Base):
    __tablename__ = "ahp_pairwise_comparisons"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    criteria_version = Column(String(40), nullable=False, index=True)
    left_dimension = Column(String(50), nullable=False)
    right_dimension = Column(String(50), nullable=False)
    left_to_right_value = Column(Float, nullable=False)
    right_to_left_value = Column(Float, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class VendorReviewLog(Base):
    __tablename__ = "vendor_review_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendor_id = Column(String(36), nullable=False, index=True)
    entity_type = Column(String(30), nullable=False)
    entity_id = Column(String(64), nullable=False, index=True)
    action = Column(String(30), nullable=False, index=True)
    from_status = Column(String(30), nullable=True)
    to_status = Column(String(30), nullable=True)
    reviewer_id = Column(String(36), nullable=True, index=True)
    actor_role = Column(String(40), nullable=True)
    review_note = Column(Text, nullable=True)
    reject_reason = Column(Text, nullable=True)
    evidence_status = Column(String(30), nullable=True)
    snapshot_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)

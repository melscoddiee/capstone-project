from datetime import datetime
import uuid

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base, relationship


Base = declarative_base()


class EvaluationCriteria(Base):
    __tablename__ = "evaluation_criteria"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    criteria_name = Column(String(100), nullable=False, unique=True, index=True)
    criteria_code = Column(String(20), nullable=True, index=True)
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
    weighted_total_score = Column(Float, nullable=True)
    punctuality_score = Column(Float, nullable=False)
    reliability_score = Column(Float, nullable=False)
    compliance_score = Column(Float, nullable=False)
    total_score = Column(Float, nullable=False)
    risk_level = Column(String(20), nullable=False)
    ml_prediction = Column(String(20), nullable=True)
    feedback = Column(Text, nullable=False)
    recommendation = Column(Text, nullable=False)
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
    poin = Column(Float, nullable=False)
    ada_bukti = Column(Boolean, nullable=False, default=False)
    tindak_lanjut = Column(Text, nullable=True)
    normalized_score = Column(Float, nullable=False)
    weighted_score = Column(Float, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    performance = relationship("VendorPerformance", back_populates="assessment_items")
    criteria = relationship("EvaluationCriteria", back_populates="assessment_items")

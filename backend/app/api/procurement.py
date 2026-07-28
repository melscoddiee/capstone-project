from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.dependencies.auth import get_engine
from app.models.procurement import (
    AHPPairwiseComparison,
    EvaluationCriteria,
    EvaluationCriteriaVersion,
    VPEAssessmentItem,
    VendorPerformance,
    VendorReviewLog,
)
from app.services.procurement_service import (
    get_vendor_evaluations,
    list_procurement_vendors,
    run_vendor_evaluation,
)


router = APIRouter()


def procurement_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "procurement_staff", "super_admin"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/vendors")
def get_vendor_accounts(user=Depends(procurement_only)):
    return {"data": list_procurement_vendors()}


def init_procurement_tables() -> None:
    engine = get_engine()
    EvaluationCriteria.__table__.create(bind=engine, checkfirst=True)
    EvaluationCriteriaVersion.__table__.create(bind=engine, checkfirst=True)
    AHPPairwiseComparison.__table__.create(bind=engine, checkfirst=True)
    VendorPerformance.__table__.create(bind=engine, checkfirst=True)
    VPEAssessmentItem.__table__.create(bind=engine, checkfirst=True)
    VendorReviewLog.__table__.create(bind=engine, checkfirst=True)

    if engine.dialect.name == "postgresql":
        statements = [
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS ahp_weight DOUBLE PRECISION",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS description TEXT",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS criteria_code VARCHAR(20)",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS criteria_version VARCHAR(40)",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS criteria_domain VARCHAR(50)",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS scoring_guidance TEXT",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE",
            "UPDATE evaluation_criteria SET ahp_weight = COALESCE(ahp_weight, weight)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS evaluated_by VARCHAR(36)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS evaluation_period VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS assessment_type VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS criteria_version VARCHAR(40)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS scoring_version VARCHAR(40)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS documentation_basis VARCHAR(40)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS incident_flag BOOLEAN DEFAULT FALSE",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS incident_summary TEXT",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS weighted_total_score DOUBLE PRECISION",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ahp_score DOUBLE PRECISION",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ahp_status VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_prediction VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_target VARCHAR(50)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_probability DOUBLE PRECISION",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_model_version VARCHAR(100)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_explanation TEXT",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS decision_note TEXT",
            "UPDATE vendor_performance SET weighted_total_score = COALESCE(weighted_total_score, total_score / 100.0)",
            "UPDATE vendor_performance SET ahp_score = COALESCE(ahp_score, total_score)",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS normalized_score DOUBLE PRECISION DEFAULT 0",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS weighted_score DOUBLE PRECISION DEFAULT 0",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS score_category VARCHAR(20)",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS scoring_version VARCHAR(40)",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS evidence_status VARCHAR(30)",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()",
            "ALTER TABLE vendor_review_logs ADD COLUMN IF NOT EXISTS actor_role VARCHAR(40)",
            "ALTER TABLE vendor_review_logs ADD COLUMN IF NOT EXISTS snapshot_json JSONB",
        ]

        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))


@router.post("/vendor-evaluation/run")
def run_vendor_scoring(user=Depends(procurement_only)):
    return {"data": run_vendor_evaluation()}


@router.get("/vendor-evaluation")
def get_vendor_scoring(user=Depends(procurement_only)):
    return {"data": get_vendor_evaluations()}

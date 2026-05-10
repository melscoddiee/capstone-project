from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.dependencies.auth import get_engine
from app.models.procurement import EvaluationCriteria, VPEAssessmentItem, VendorPerformance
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
    VendorPerformance.__table__.create(bind=engine, checkfirst=True)
    VPEAssessmentItem.__table__.create(bind=engine, checkfirst=True)

    if engine.dialect.name == "postgresql":
        statements = [
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS ahp_weight DOUBLE PRECISION",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS description TEXT",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS criteria_code VARCHAR(20)",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS scoring_guidance TEXT",
            "ALTER TABLE evaluation_criteria ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE",
            "UPDATE evaluation_criteria SET ahp_weight = COALESCE(ahp_weight, weight)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS evaluated_by VARCHAR(36)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS evaluation_period VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS assessment_type VARCHAR(20)",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS weighted_total_score DOUBLE PRECISION",
            "ALTER TABLE vendor_performance ADD COLUMN IF NOT EXISTS ml_prediction VARCHAR(20)",
            "UPDATE vendor_performance SET weighted_total_score = COALESCE(weighted_total_score, total_score / 100.0)",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS normalized_score DOUBLE PRECISION DEFAULT 0",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS weighted_score DOUBLE PRECISION DEFAULT 0",
            "ALTER TABLE vpe_assessment_item ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()",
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

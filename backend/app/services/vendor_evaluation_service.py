from __future__ import annotations

from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.ml.feature_builder import build_feature_payload
from app.ml.predict import predict_vendor
from app.models.procurement import (
    AHPPairwiseComparison,
    EvaluationCriteria,
    EvaluationCriteriaVersion,
    VPEAssessmentItem,
    VendorPerformance,
    VendorReviewLog,
)
from app.models.vendor import Vendor
from app.services.vendor_service import is_ready_for_evaluation


CURRENT_CRITERIA_VERSION = "2026-Q1"
ARCHIVED_CRITERIA_VERSION = "2025-H2"


def _build_default_criteria() -> list[dict]:
    return [
        {
            "criteria_code": "CL01",
            "criteria_name": "Delivery Performance - On-Time Arrival",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether deliveries arrive on the committed schedule.",
            "scoring_guidance": "30 = always on-time, 20 = occasional delay with notice, 10 = frequent delay or missed commitment.",
        },
        {
            "criteria_code": "CL02",
            "criteria_name": "Delivery Performance - Lead Time Accuracy",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures how closely actual lead time follows the confirmed plan.",
            "scoring_guidance": "30 = actual lead time matches the plan, 20 = minor variance, 10 = frequent or major variance.",
        },
        {
            "criteria_code": "CL03",
            "criteria_name": "Delivery Performance - Urgent Request Handling",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures vendor responsiveness for urgent or exceptional delivery requests.",
            "scoring_guidance": "30 = urgent requests handled quickly, 20 = response is acceptable but not fast, 10 = urgent requests are often delayed or declined.",
        },
        {
            "criteria_code": "CL04",
            "criteria_name": "Delivery Performance - Shipment Completeness",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether the delivered shipment matches the requested quantity and scope.",
            "scoring_guidance": "30 = shipments are always complete, 20 = minor shortages occur occasionally, 10 = shortages are frequent.",
        },
        {
            "criteria_code": "CL05",
            "criteria_name": "Delivery Performance - Delivery Condition",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether goods arrive in good condition and are handled properly.",
            "scoring_guidance": "30 = goods arrive in excellent condition, 20 = minor handling issues occur, 10 = damage or poor handling is frequent.",
        },
        {
            "criteria_code": "CL06",
            "criteria_name": "Product Quality - Specification Conformity",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether delivered goods match the required specifications.",
            "scoring_guidance": "30 = always matches specifications, 20 = minor deviations occur, 10 = frequent non-conformity.",
        },
        {
            "criteria_code": "CL07",
            "criteria_name": "Product Quality - Defect Rate Control",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures defect frequency in delivered goods or services.",
            "scoring_guidance": "30 = defects are rare or absent, 20 = minor defects appear occasionally, 10 = defects are frequent.",
        },
        {
            "criteria_code": "CL08",
            "criteria_name": "Product Quality - Packaging Standard",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures packaging quality, safety, and readiness for transport.",
            "scoring_guidance": "30 = packaging is always proper and safe, 20 = minor packaging issues occur, 10 = packaging quality is often poor.",
        },
        {
            "criteria_code": "CL09",
            "criteria_name": "Product Quality - Quality Consistency",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures consistency of quality across repeated orders.",
            "scoring_guidance": "30 = quality is consistently high, 20 = quality varies slightly, 10 = quality varies significantly.",
        },
        {
            "criteria_code": "CL10",
            "criteria_name": "Product Quality - Corrective Action Quality",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures how effectively the vendor corrects quality issues.",
            "scoring_guidance": "30 = corrective action is fast and effective, 20 = issue is resolved with some follow-up, 10 = corrective action is weak or delayed.",
        },
        {
            "criteria_code": "CL11",
            "criteria_name": "Responsiveness - Inquiry Response Time",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures response speed for procurement questions and requests.",
            "scoring_guidance": "30 = responds very quickly, 20 = response time is acceptable, 10 = responses are often slow.",
        },
        {
            "criteria_code": "CL12",
            "criteria_name": "Responsiveness - Complaint Handling Speed",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures how quickly the vendor reacts to issues and complaints.",
            "scoring_guidance": "30 = complaints are handled immediately, 20 = complaints are handled within a reasonable time, 10 = complaint handling is slow.",
        },
        {
            "criteria_code": "CL13",
            "criteria_name": "Responsiveness - Resolution Effectiveness",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures whether vendor actions truly solve the reported issue.",
            "scoring_guidance": "30 = issues are resolved completely, 20 = partial resolution or extra follow-up needed, 10 = issues remain unresolved.",
        },
        {
            "criteria_code": "CL14",
            "criteria_name": "Responsiveness - Flexibility to Requirement Changes",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures adaptability when procurement changes quantity, timing, or scope.",
            "scoring_guidance": "30 = adapts smoothly to changes, 20 = can adapt with minor disruption, 10 = struggles to adapt.",
        },
        {
            "criteria_code": "CL15",
            "criteria_name": "Compliance - Contract Adherence",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with the commercial and operational contract.",
            "scoring_guidance": "30 = always follows contract terms, 20 = small deviations occur, 10 = repeated or major non-compliance.",
        },
        {
            "criteria_code": "CL16",
            "criteria_name": "Compliance - Safety Requirement Compliance",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with safety procedures and required controls.",
            "scoring_guidance": "30 = always compliant with safety requirements, 20 = minor gaps occur, 10 = major or repeated safety gaps.",
        },
        {
            "criteria_code": "CL17",
            "criteria_name": "Compliance - Permit and Legal Validity",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether permits and legal documents remain valid and current.",
            "scoring_guidance": "30 = permits are complete and always valid, 20 = minor update delays occur, 10 = permits are incomplete or expired.",
        },
        {
            "criteria_code": "CL18",
            "criteria_name": "Compliance - Policy and Sustainability Alignment",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with internal policy, ethics, and sustainability expectations.",
            "scoring_guidance": "30 = fully aligned with policy requirements, 20 = minor gaps exist, 10 = alignment is poor or unproven.",
        },
        {
            "criteria_code": "CL19",
            "criteria_name": "Documentation - Invoice Accuracy",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures invoice accuracy and readiness for finance processing.",
            "scoring_guidance": "30 = invoices are always accurate, 20 = minor corrections are occasionally needed, 10 = invoice errors are frequent.",
        },
        {
            "criteria_code": "CL20",
            "criteria_name": "Documentation - Purchase Order Alignment",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures consistency between purchase orders and supporting records.",
            "scoring_guidance": "30 = documents fully match the PO, 20 = small mismatches occur, 10 = mismatches are frequent.",
        },
        {
            "criteria_code": "CL21",
            "criteria_name": "Documentation - Delivery Note Completeness",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures completeness and traceability of delivery documents.",
            "scoring_guidance": "30 = delivery records are always complete, 20 = minor missing details occur, 10 = documentation is frequently incomplete.",
        },
        {
            "criteria_code": "CL22",
            "criteria_name": "Documentation - Supporting Certification Availability",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures availability of required supporting certifications and attachments.",
            "scoring_guidance": "30 = supporting certificates are complete and accessible, 20 = minor supporting gaps occur, 10 = key supporting records are missing.",
        },
        {
            "criteria_code": "CL23",
            "criteria_name": "Communication - Clarity",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures how clear, precise, and understandable vendor communication is.",
            "scoring_guidance": "30 = communication is consistently clear, 20 = occasional clarification is needed, 10 = communication is often unclear.",
        },
        {
            "criteria_code": "CL24",
            "criteria_name": "Communication - Proactive Status Updates",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether the vendor provides proactive updates before issues escalate.",
            "scoring_guidance": "30 = status updates are proactive and timely, 20 = updates are given after request, 10 = updates are often missing.",
        },
        {
            "criteria_code": "CL25",
            "criteria_name": "Communication - Follow-Through on Actions",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures consistency in completing promised actions and commitments.",
            "scoring_guidance": "30 = commitments are always followed through, 20 = minor follow-up is needed, 10 = commitments are frequently missed.",
        },
        {
            "criteria_code": "CL26",
            "criteria_name": "Communication - Stakeholder Coordination",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures coordination with internal stakeholders during procurement execution.",
            "scoring_guidance": "30 = coordination is smooth across stakeholders, 20 = coordination works with occasional friction, 10 = coordination is often difficult.",
        },
        {
            "criteria_code": "CL27",
            "criteria_name": "Reliability - Service Continuity",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures ability to maintain service without repeated interruption.",
            "scoring_guidance": "30 = service is consistently stable, 20 = minor interruptions occur, 10 = interruptions are frequent.",
        },
        {
            "criteria_code": "CL28",
            "criteria_name": "Reliability - Capacity Readiness",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether the vendor has the operational capacity to support demand.",
            "scoring_guidance": "30 = capacity is always ready, 20 = capacity is adequate with occasional strain, 10 = capacity is often insufficient.",
        },
        {
            "criteria_code": "CL29",
            "criteria_name": "Reliability - Price Consistency",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether pricing remains stable and aligned with agreement.",
            "scoring_guidance": "30 = pricing is stable and predictable, 20 = minor deviation occurs, 10 = price inconsistency is frequent.",
        },
        {
            "criteria_code": "CL30",
            "criteria_name": "Reliability - Overall Partnership Reliability",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures procurement confidence in the vendor as a dependable business partner.",
            "scoring_guidance": "30 = highly dependable partner, 20 = acceptable with some caution, 10 = low confidence in reliability.",
        },
    ]


DEFAULT_CRITERIA = _build_default_criteria()
DEFAULT_CRITERIA_CODES = {item["criteria_code"] for item in DEFAULT_CRITERIA}
DOMAIN_WEIGHTS_BY_VERSION = {
    ARCHIVED_CRITERIA_VERSION: {
        "Delivery Performance": 0.24,
        "Product Quality": 0.20,
        "Responsiveness": 0.12,
        "Compliance": 0.16,
        "Documentation": 0.10,
        "Communication": 0.08,
        "Reliability": 0.10,
    },
    CURRENT_CRITERIA_VERSION: {
        "Delivery Performance": 0.22,
        "Product Quality": 0.18,
        "Responsiveness": 0.12,
        "Compliance": 0.20,
        "Documentation": 0.10,
        "Communication": 0.08,
        "Reliability": 0.10,
    },
}
PUNCTUALITY_CODES = {f"CL{index:02d}" for index in range(1, 6)}
RELIABILITY_CODES = {f"CL{index:02d}" for index in range(6, 15)} | {f"CL{index:02d}" for index in range(23, 31)}
COMPLIANCE_CODES = {f"CL{index:02d}" for index in range(15, 23)}


def _criteria_domain_from_name(criteria_name: str) -> str:
    if " - " in criteria_name:
        return criteria_name.split(" - ", 1)[0].strip()
    return "General"


def _default_criteria_versions() -> list[dict]:
    return [
        {
            "version_code": ARCHIVED_CRITERIA_VERSION,
            "effective_from": "2025-07-01",
            "effective_to": "2025-12-31",
            "consistency_ratio": 0.072,
            "is_active": False,
        },
        {
            "version_code": CURRENT_CRITERIA_VERSION,
            "effective_from": "2026-01-01",
            "effective_to": None,
            "consistency_ratio": 0.058,
            "is_active": True,
        },
    ]


def _pairwise_scale(left_weight: float, right_weight: float) -> tuple[float, float]:
    ratio = max(left_weight, right_weight) / min(left_weight, right_weight)
    if ratio < 1.15:
        score = 1
    elif ratio < 1.4:
        score = 2
    elif ratio < 1.8:
        score = 3
    elif ratio < 2.4:
        score = 4
    elif ratio < 3.0:
        score = 5
    elif ratio < 4.0:
        score = 6
    elif ratio < 5.0:
        score = 7
    elif ratio < 7.0:
        score = 8
    else:
        score = 9

    if left_weight >= right_weight:
        return float(score), round(1.0 / score, 4)
    return round(1.0 / score, 4), float(score)


def _ensure_default_versions_and_pairwise(db: Session) -> None:
    existing_versions = {
        version.version_code: version
        for version in db.query(EvaluationCriteriaVersion).all()
    }
    dirty = False

    for item in _default_criteria_versions():
        existing = existing_versions.get(item["version_code"])
        if existing is None:
            db.add(EvaluationCriteriaVersion(**item))
            dirty = True
            continue
        for key, value in item.items():
            if getattr(existing, key) != value:
                setattr(existing, key, value)
                dirty = True

    existing_pairwise = {
        (
            row.criteria_version,
            row.left_dimension,
            row.right_dimension,
        ): row
        for row in db.query(AHPPairwiseComparison).all()
    }
    for version_code, domain_weights in DOMAIN_WEIGHTS_BY_VERSION.items():
        domains = list(domain_weights.keys())
        for left_index, left_domain in enumerate(domains):
            for right_domain in domains[left_index + 1 :]:
                left_to_right_value, right_to_left_value = _pairwise_scale(
                    domain_weights[left_domain],
                    domain_weights[right_domain],
                )
                key = (version_code, left_domain, right_domain)
                existing = existing_pairwise.get(key)
                if existing is None:
                    db.add(
                        AHPPairwiseComparison(
                            criteria_version=version_code,
                            left_dimension=left_domain,
                            right_dimension=right_domain,
                            left_to_right_value=left_to_right_value,
                            right_to_left_value=right_to_left_value,
                        )
                    )
                    dirty = True
                    continue
                if (
                    existing.left_to_right_value != left_to_right_value
                    or existing.right_to_left_value != right_to_left_value
                ):
                    existing.left_to_right_value = left_to_right_value
                    existing.right_to_left_value = right_to_left_value
                    dirty = True

    if dirty:
        db.commit()


def _get_vendor_or_404(db: Session, vendor_id: str) -> Vendor:
    try:
        vendor_uuid = UUID(vendor_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor profile not found.",
        ) from exc

    vendor = db.query(Vendor).filter(Vendor.id == vendor_uuid).first()
    if not vendor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor profile not found.",
        )
    return vendor


def _get_vendor_by_user_or_404(db: Session, user_id: str) -> Vendor:
    vendor = db.query(Vendor).filter(Vendor.user_id == user_id).first()
    if not vendor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor profile not found.",
        )
    return vendor


def _get_vendor_by_user(db: Session, user_id: str) -> Vendor | None:
    return db.query(Vendor).filter(Vendor.user_id == user_id).first()


def _criterion_weight(criteria: EvaluationCriteria) -> float:
    return float(criteria.ahp_weight if criteria.ahp_weight is not None else criteria.weight)


def _normalize_percentage(value: float) -> float:
    return round(max(0.0, min(value, 100.0)), 2)


def _derive_category_score(criteria_rows: list[EvaluationCriteria], item_map: dict[UUID, dict], criteria_codes: set[str]) -> float:
    scores: list[float] = []
    for criteria in criteria_rows:
        if criteria.criteria_code not in criteria_codes:
            continue

        item = item_map.get(criteria.id)
        if item:
            scores.append((float(item["poin"]) / 30.0) * 100.0)

    if not scores:
        return 0.0

    return round(sum(scores) / len(scores), 2)


def _classify_status(total_score: float) -> tuple[str, str, str]:
    if total_score >= 80:
        return "Good", "low", "Proceed with standard procurement review and final commercial checks."
    if total_score >= 60:
        return "Average", "medium", "Proceed with caution and review weaker KPI areas before making the final decision."
    return "Poor", "high", "Hold the vendor for corrective action review before future procurement consideration."


def _build_decision_guidance(kpi_status: str, ml_prediction: str | None) -> str:
    if ml_prediction:
        return (
            f"KPI result is {kpi_status} and ML risk category is {ml_prediction}. "
            "Use both as decision support; procurement remains the final decision maker."
        )

    return (
        f"KPI result is {kpi_status}. Use this evaluation as decision support; "
        "procurement remains the final decision maker."
    )


def _normalize_prediction_category(value: str | None) -> str | None:
    normalized = (value or "").strip()
    return normalized if normalized in {"Good", "Average", "Poor"} else None


def _build_vendor_insight(category: str | None) -> str:
    insights = {
        "Good": "Your delivery performance is strong and procurement sees consistent operational reliability.",
        "Average": "Your performance is acceptable, with room to improve responsiveness and operational consistency.",
        "Poor": "Your evaluation indicates important gaps in delivery reliability, compliance, or follow-through.",
    }
    return insights.get(category, "Procurement has not published a performance summary yet.")


def _build_vendor_recommendation(category: str | None) -> str:
    recommendations = {
        "Good": "Maintain current performance consistency.",
        "Average": "Improve responsiveness and operational consistency.",
        "Poor": "Significant improvement is required in delivery and compliance.",
    }
    return recommendations.get(category, "Awaiting procurement evaluation.")


def _serialize_vendor_public_result(performance: VendorPerformance | None) -> dict:
    if not performance:
        return {
            "evaluation_status": "Under Review",
            "performance_category": None,
            "ml_prediction_category": None,
            "insight": _build_vendor_insight(None),
            "recommendation": _build_vendor_recommendation(None),
            "decision_note": "Your delivery consistency, communication responsiveness, and compliance readiness are currently being evaluated.",
            "evaluation_period": None,
            "assessment_type": None,
            "updated_at": None,
        }

    weighted_total_score = float(
        performance.weighted_total_score
        if performance.weighted_total_score is not None
        else (performance.total_score or 0) / 100.0
    )
    total_score = _normalize_percentage(float(performance.total_score or weighted_total_score * 100))
    status_label, _, _ = _classify_status(total_score)
    ml_prediction = _normalize_prediction_category(performance.ml_prediction)
    performance_category = ml_prediction or status_label

    return {
        "evaluation_status": "Evaluated",
        "performance_category": performance_category,
        "ml_prediction_category": ml_prediction,
        "insight": _build_vendor_insight(performance_category),
        "recommendation": _build_vendor_recommendation(performance_category),
        "decision_note": (
            "Procurement remains the final evaluator. This summary is provided as performance feedback "
            "and does not include internal scoring details."
        ),
        "evaluation_period": performance.evaluation_period,
        "assessment_type": performance.assessment_type,
        "updated_at": performance.created_at,
    }


def _generate_feedback(criteria_rows: list[EvaluationCriteria], item_map: dict[UUID, dict]) -> str:
    weakest_criteria: EvaluationCriteria | None = None
    weakest_score = 1.1

    for criteria in criteria_rows:
        item = item_map.get(criteria.id)
        if not item:
            continue

        normalized_score = float(item["poin"]) / 30.0
        if normalized_score < weakest_score:
            weakest_score = normalized_score
            weakest_criteria = criteria

    if weakest_criteria is None:
        return "Evaluation completed successfully."

    if weakest_score >= 0.8:
        return "Performance is consistent across the KPI checklist. Maintain the current service standard."

    guidance = weakest_criteria.scoring_guidance or weakest_criteria.description or "Review this KPI area in detail."
    return f"Priority improvement area: {weakest_criteria.criteria_name}. {guidance}"


def _serialize_criteria(criteria: EvaluationCriteria) -> dict:
    return {
        "criteria_id": criteria.id,
        "criteria_code": criteria.criteria_code,
        "criteria_name": criteria.criteria_name,
        "criteria_version": criteria.criteria_version,
        "criteria_domain": criteria.criteria_domain,
        "ahp_weight": round(_criterion_weight(criteria), 4),
        "description": criteria.description,
        "scoring_guidance": criteria.scoring_guidance,
    }


def _serialize_assessment_item(item: VPEAssessmentItem) -> dict:
    return {
        "criteria_id": item.criteria_id,
        "criteria_name": item.criteria.criteria_name if item.criteria else "Criteria",
        "criteria_code": item.criteria.criteria_code if item.criteria else None,
        "criteria_domain": item.criteria.criteria_domain if item.criteria else None,
        "ahp_weight": round(_criterion_weight(item.criteria), 4) if item.criteria else 0.0,
        "poin": round(float(item.poin), 2),
        "ada_bukti": bool(item.ada_bukti),
        "evidence_status": item.evidence_status,
        "tindak_lanjut": item.tindak_lanjut,
        "normalized_score": round(float(item.normalized_score), 4),
        "weighted_score": round(float(item.weighted_score), 4),
    }


def _serialize_performance(performance: VendorPerformance, vendor_name: str) -> dict:
    weighted_total_score = float(
        performance.weighted_total_score
        if performance.weighted_total_score is not None
        else (performance.total_score or 0) / 100.0
    )
    total_score = _normalize_percentage(float(performance.total_score or weighted_total_score * 100))
    status_label, risk_level, recommendation = _classify_status(total_score)
    ml_prediction = performance.ml_prediction or None

    return {
        "performance_id": performance.id,
        "vendor_id": performance.vendor_id,
        "vendor_name": vendor_name,
        "evaluated_by": performance.evaluated_by,
        "evaluation_period": performance.evaluation_period,
        "assessment_type": performance.assessment_type,
        "criteria_version": performance.criteria_version,
        "ahp_score": round(float(performance.ahp_score or total_score), 2),
        "total_score": total_score,
        "weighted_total_score": round(weighted_total_score, 4),
        "status": status_label,
        "risk_level": performance.risk_level or risk_level,
        "ml_prediction": ml_prediction,
        "ml_target": performance.ml_target,
        "ml_probability": None if performance.ml_probability is None else round(float(performance.ml_probability), 4),
        "ml_model_version": performance.ml_model_version,
        "ml_explanation": performance.ml_explanation,
        "feedback": performance.feedback,
        "recommendation": performance.recommendation or recommendation,
        "decision_guidance": _build_decision_guidance(status_label, ml_prediction),
        "decision_note": performance.decision_note,
        "created_at": performance.created_at,
        "items": [
            _serialize_assessment_item(item)
            for item in sorted(
                performance.assessment_items,
                key=lambda assessment: str(assessment.criteria_id),
            )
        ],
    }


def ensure_default_criteria(db: Session) -> list[EvaluationCriteria]:
    _ensure_default_versions_and_pairwise(db)
    existing_rows = db.query(EvaluationCriteria).all()
    rows_by_code = {
        row.criteria_code: row
        for row in existing_rows
        if row.criteria_code
    }
    dirty = False

    for row in existing_rows:
        should_be_active = row.criteria_code in DEFAULT_CRITERIA_CODES
        if row.is_active != should_be_active:
            row.is_active = should_be_active
            dirty = True

    for item in DEFAULT_CRITERIA:
        domain = _criteria_domain_from_name(item["criteria_name"])
        existing_row = rows_by_code.get(item["criteria_code"])
        if existing_row is None:
            db.add(
                EvaluationCriteria(
                    **item,
                    criteria_version=CURRENT_CRITERIA_VERSION,
                    criteria_domain=domain,
                    is_active=True,
                )
            )
            dirty = True
            continue

        for key, value in item.items():
            if getattr(existing_row, key) != value:
                setattr(existing_row, key, value)
                dirty = True

        if existing_row.criteria_version != CURRENT_CRITERIA_VERSION:
            existing_row.criteria_version = CURRENT_CRITERIA_VERSION
            dirty = True
        if existing_row.criteria_domain != domain:
            existing_row.criteria_domain = domain
            dirty = True

        if not existing_row.is_active:
            existing_row.is_active = True
            dirty = True

    if dirty:
        db.commit()

    return (
        db.query(EvaluationCriteria)
        .filter(EvaluationCriteria.is_active.is_(True))
        .filter(EvaluationCriteria.criteria_code.in_(sorted(DEFAULT_CRITERIA_CODES)))
        .order_by(EvaluationCriteria.criteria_code.asc())
        .all()
    )


def list_evaluation_criteria(db: Session) -> list[dict]:
    return [_serialize_criteria(criteria) for criteria in ensure_default_criteria(db)]


def _build_ml_payload(
    db: Session,
    vendor: Vendor,
    criteria_rows: list[EvaluationCriteria],
    item_map: dict[UUID, dict],
    total_score: float,
) -> dict[str, float]:
    previous_performances = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id == str(vendor.id))
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .limit(2)
        .all()
    )
    current_item_points = {
        criteria.criteria_code: float(item_map[criteria.id]["poin"])
        for criteria in criteria_rows
        if criteria.id in item_map and criteria.criteria_code
    }
    current_evidence_flags = {
        criteria.criteria_code: bool(item_map[criteria.id].get("ada_bukti"))
        for criteria in criteria_rows
        if criteria.id in item_map and criteria.criteria_code
    }
    return build_feature_payload(
        vendor=vendor,
        previous_performances=previous_performances,
        criteria_rows=criteria_rows,
        current_total_score=total_score,
        current_item_points=current_item_points,
        current_evidence_flags=current_evidence_flags,
    )


def _predict_ml_result(ml_payload: dict[str, float]) -> dict[str, str | float | list[dict]]:
    try:
        result = predict_vendor(ml_payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate ML prediction.",
        ) from exc

    label = str(result.get("prediction", "")).strip()
    if label not in {"Good", "Average", "Poor"}:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ML prediction returned an invalid label.",
        )

    return result


def create_vendor_evaluation(db: Session, vendor_id: str, evaluator_user_id: str, payload: dict) -> dict:
    vendor = _get_vendor_or_404(db, vendor_id)
    if not is_ready_for_evaluation(vendor):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vendor is not ready for evaluation.",
        )

    criteria_rows = ensure_default_criteria(db)
    criteria_map = {criteria.id: criteria for criteria in criteria_rows}
    received_items = payload["items"]
    received_ids = [item["criteria_id"] for item in received_items]

    if len(received_ids) != len(set(received_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate criteria are not allowed in a single evaluation.",
        )

    missing_ids = sorted(str(criteria.id) for criteria in criteria_rows if criteria.id not in set(received_ids))
    unknown_ids = sorted(str(criteria_id) for criteria_id in set(received_ids) if criteria_id not in criteria_map)
    if missing_ids or unknown_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evaluation items must match the active criteria set.",
        )

    if not any(bool(item.get("ada_bukti")) for item in received_items):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one evaluation item must include supporting evidence.",
        )

    total_weight = sum(_criterion_weight(criteria) for criteria in criteria_rows)
    if total_weight <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evaluation criteria weights are not configured correctly.",
        )

    item_map = {item["criteria_id"]: item for item in received_items}
    weighted_total_score = 0.0
    created_items: list[VPEAssessmentItem] = []

    for criteria in criteria_rows:
        item = item_map[criteria.id]
        normalized_score = float(item["poin"]) / 30.0
        normalized_weight = _criterion_weight(criteria) / total_weight
        weighted_score = normalized_score * normalized_weight
        weighted_total_score += weighted_score

        created_items.append(
            VPEAssessmentItem(
                criteria_id=criteria.id,
                assessment_type=payload["assessment_type"],
                poin=float(item["poin"]),
                ada_bukti=bool(item.get("ada_bukti", False)),
                evidence_status="accepted" if bool(item.get("ada_bukti", False)) else "missing",
                tindak_lanjut=(item.get("tindak_lanjut") or "").strip() or None,
                normalized_score=round(normalized_score, 4),
                weighted_score=round(weighted_score, 4),
            )
        )

    total_score = _normalize_percentage(weighted_total_score * 100.0)
    status_label, risk_level, recommendation = _classify_status(total_score)
    feedback = _generate_feedback(criteria_rows, item_map)
    ml_result = _predict_ml_result(_build_ml_payload(db, vendor, criteria_rows, item_map, total_score))
    ml_prediction = str(ml_result["prediction"])
    ml_probability = float(ml_result["probability"])
    ml_model_version = str(ml_result.get("model_version") or "")
    ml_target = str(ml_result.get("target_name") or "hold_next_period")
    ml_explanation_rows = ml_result.get("explanation") or []
    ml_explanation = ", ".join(
        f"{row['feature']}={row['value']}" for row in ml_explanation_rows if isinstance(row, dict)
    )
    ml_risk_level = str(ml_result.get("risk_level") or risk_level)
    decision_note = (
        f"AHP score is {total_score:.2f}. ML predicts {ml_target} with probability {ml_probability:.2%}. "
        "Treat ML as forward-looking decision support while procurement keeps final approval authority."
    )
    if ml_risk_level == "high":
        recommendation = "Hold the vendor for corrective action review before future procurement consideration."
    elif ml_risk_level == "medium" and status_label == "Good":
        recommendation = "Proceed with caution and review weaker KPI areas before making the final decision."

    performance = VendorPerformance(
        vendor_id=str(vendor.id),
        evaluated_by=evaluator_user_id,
        evaluation_period=payload["evaluation_period"],
        assessment_type=payload["assessment_type"],
        criteria_version=CURRENT_CRITERIA_VERSION,
        weighted_total_score=round(weighted_total_score, 4),
        ahp_score=total_score,
        ahp_status=status_label,
        punctuality_score=_derive_category_score(criteria_rows, item_map, PUNCTUALITY_CODES),
        reliability_score=_derive_category_score(criteria_rows, item_map, RELIABILITY_CODES),
        compliance_score=_derive_category_score(criteria_rows, item_map, COMPLIANCE_CODES),
        total_score=total_score,
        risk_level=ml_risk_level,
        ml_prediction=ml_prediction,
        ml_target=ml_target,
        ml_probability=ml_probability,
        ml_model_version=ml_model_version,
        ml_explanation=ml_explanation or None,
        feedback=feedback,
        recommendation=recommendation,
        decision_note=decision_note,
    )
    db.add(performance)
    db.flush()

    for item in created_items:
        item.performance_id = performance.id
        db.add(item)

    db.add(
        VendorReviewLog(
            vendor_id=str(vendor.id),
            entity_type="evaluation",
            entity_id=str(performance.id),
            action="published",
            from_status="draft",
            to_status="published",
            reviewer_id=evaluator_user_id,
            review_note="Evaluation completed with AHP and ML decision support.",
            evidence_status="complete" if any(item.ada_bukti for item in created_items) else "partial",
            created_at=datetime.utcnow(),
        )
    )

    db.commit()
    db.refresh(performance)

    return _serialize_performance(performance, vendor.company_name or vendor.name)


def get_latest_vendor_evaluation_for_user(db: Session, user_id: str) -> dict | None:
    vendor = _get_vendor_by_user_or_404(db, user_id)
    performance = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id == str(vendor.id))
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .first()
    )

    if not performance:
        return None

    return _serialize_performance(performance, vendor.company_name or vendor.name)


def get_vendor_public_evaluation_for_user(db: Session, user_id: str) -> dict:
    vendor = _get_vendor_by_user(db, user_id)
    if not vendor:
        return _serialize_vendor_public_result(None)

    performance = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id == str(vendor.id))
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .first()
    )

    return _serialize_vendor_public_result(performance)


def get_vendor_evaluation_rankings(db: Session) -> list[dict]:
    vendors = {
        str(vendor.id): vendor
        for vendor in db.query(Vendor)
        .filter(Vendor.status == "approved")
        .all()
    }
    if not vendors:
        return []

    performances = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id.in_(list(vendors.keys())))
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .all()
    )

    latest_by_vendor: dict[str, VendorPerformance] = {}
    for performance in performances:
        if performance.vendor_id not in latest_by_vendor:
            latest_by_vendor[performance.vendor_id] = performance

    ranked = [
        _serialize_performance(
            performance,
            vendors[performance.vendor_id].company_name or vendors[performance.vendor_id].name,
        )
        for performance in latest_by_vendor.values()
        if performance.vendor_id in vendors
    ]
    ranked.sort(key=lambda item: item["total_score"], reverse=True)

    return [
        {
            "ranking": index,
            "performance_id": row["performance_id"],
            "vendor_id": row["vendor_id"],
            "vendor_name": row["vendor_name"],
            "evaluation_period": row["evaluation_period"],
            "criteria_version": row["criteria_version"],
            "ahp_score": row["ahp_score"],
            "total_score": row["total_score"],
            "weighted_total_score": row["weighted_total_score"],
            "status": row["status"],
            "risk_level": row["risk_level"],
            "recommendation": row["recommendation"],
            "ml_prediction": row["ml_prediction"],
            "ml_target": row["ml_target"],
            "ml_probability": row["ml_probability"],
            "ml_model_version": row["ml_model_version"],
            "created_at": row["created_at"],
        }
        for index, row in enumerate(ranked, start=1)
    ]

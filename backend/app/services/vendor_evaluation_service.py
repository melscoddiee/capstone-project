from __future__ import annotations

from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func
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
from app.services.vendor_service import (
    EVALUATION_STAGE_QUALIFICATION_STATUSES,
    EVALUATION_STAGE_SELECTION_STATUSES,
    is_vendor_in_evaluation_stage,
)


CURRENT_CRITERIA_VERSION = "2026-Q1"
ARCHIVED_CRITERIA_VERSION = "2025-H2"
CURRENT_SCORING_VERSION = "category_range_v1"
MONTHLY_CORE_CODES = {"KPI01", "KPI02", "KPI03", "KPI04", "KPI05"}
SCORE_CATEGORY_RANGES = {
    "strong": (85.0, 100.0),
    "acceptable": (70.0, 84.0),
    "follow_up": (0.0, 69.0),
}


def _build_default_criteria() -> list[dict]:
    return [
        {
            "criteria_code": "CL01",
            "criteria_name": "Delivery Execution - On-Time Delivery",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether pickups or deliveries are completed on the agreed operational schedule.",
            "scoring_guidance": "30 = pickup or delivery is consistently on time, 20 = minor delay occurs with notice, 10 = delay is frequent or misses the service commitment.",
        },
        {
            "criteria_code": "CL02",
            "criteria_name": "Delivery Execution - Route Lead Time Accuracy",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures how closely actual route execution time follows the confirmed lead time plan.",
            "scoring_guidance": "30 = actual route lead time matches the plan, 20 = minor variance occurs, 10 = route lead time often misses the plan.",
        },
        {
            "criteria_code": "CL03",
            "criteria_name": "Delivery Execution - Urgent Dispatch Handling",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures vendor readiness to handle urgent pickup, dispatch, or rerouting requests.",
            "scoring_guidance": "30 = urgent dispatch is handled quickly and safely, 20 = urgent request is handled with moderate delay, 10 = urgent dispatch is often delayed or rejected.",
        },
        {
            "criteria_code": "CL04",
            "criteria_name": "Delivery Execution - Shipment Completeness",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether each shipment is picked up and delivered with the correct quantity, unit, and scope.",
            "scoring_guidance": "30 = shipment quantity and scope are consistently complete, 20 = small shortages or mismatches occur occasionally, 10 = shipment mismatch is frequent.",
        },
        {
            "criteria_code": "CL05",
            "criteria_name": "Delivery Execution - Shipment Condition on Arrival",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether the shipment arrives in proper condition after transport and handling.",
            "scoring_guidance": "30 = shipment arrives in good condition, 20 = minor handling issues occur occasionally, 10 = damage or poor handling is frequent.",
        },
        {
            "criteria_code": "CL06",
            "criteria_name": "Service Handling Quality - Load Handling Accuracy",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether the vendor handles the right load, route requirement, and service scope as assigned.",
            "scoring_guidance": "30 = load handling follows the assigned service scope accurately, 20 = small deviations occur occasionally, 10 = handling mismatch is frequent.",
        },
        {
            "criteria_code": "CL07",
            "criteria_name": "Service Handling Quality - Damage and Defect Control",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures how well the vendor prevents damage, defects, or service failures during logistics execution.",
            "scoring_guidance": "30 = damage and service defects are rare or absent, 20 = minor defects occur occasionally, 10 = service defects or damage are frequent.",
        },
        {
            "criteria_code": "CL08",
            "criteria_name": "Service Handling Quality - Packaging and Securing Standard",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether packaging, securing, and load preparation are safe for route execution.",
            "scoring_guidance": "30 = packaging and securing are consistently safe, 20 = minor packing issues occur, 10 = poor packaging or securing is frequent.",
        },
        {
            "criteria_code": "CL09",
            "criteria_name": "Service Handling Quality - Service Consistency",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether service quality stays stable across repeated pickups, routes, or delivery jobs.",
            "scoring_guidance": "30 = service quality is consistently stable, 20 = quality varies slightly, 10 = service quality varies significantly.",
        },
        {
            "criteria_code": "CL10",
            "criteria_name": "Service Handling Quality - Corrective Action Quality",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures how effectively the vendor closes logistics issues after an incident or service failure.",
            "scoring_guidance": "30 = corrective action is fast and effective, 20 = issue is resolved with some follow-up, 10 = corrective action is weak or delayed.",
        },
        {
            "criteria_code": "CL11",
            "criteria_name": "Operations Response - Dispatch Response Time",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures how quickly the vendor responds to dispatch, route, and operational coordination requests.",
            "scoring_guidance": "30 = dispatch response is very fast, 20 = response time is still acceptable, 10 = operational response is often slow.",
        },
        {
            "criteria_code": "CL12",
            "criteria_name": "Operations Response - Incident Handling Speed",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures how quickly the vendor reacts to route incidents, complaints, or field disruptions.",
            "scoring_guidance": "30 = incident is handled immediately, 20 = incident is handled within a reasonable time, 10 = incident handling is slow.",
        },
        {
            "criteria_code": "CL13",
            "criteria_name": "Operations Response - Resolution Effectiveness",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures whether vendor actions truly resolve delivery, route, or fleet issues in the field.",
            "scoring_guidance": "30 = issue is resolved completely, 20 = issue is partially resolved or needs extra follow-up, 10 = issue remains unresolved.",
        },
        {
            "criteria_code": "CL14",
            "criteria_name": "Operations Response - Flexibility to Route Changes",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures adaptability when dispatch timing, route sequence, or pickup volume changes.",
            "scoring_guidance": "30 = adapts smoothly to route changes, 20 = adapts with minor disruption, 10 = struggles to adapt to changes.",
        },
        {
            "criteria_code": "CL15",
            "criteria_name": "Safety and Transport Compliance - SLA and Contract Adherence",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with service-level agreements and logistics operating commitments.",
            "scoring_guidance": "30 = SLA and contract terms are consistently met, 20 = minor deviations occur, 10 = repeated or major non-compliance occurs.",
        },
        {
            "criteria_code": "CL16",
            "criteria_name": "Safety and Transport Compliance - Safety Procedure Compliance",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with transport safety procedures, PPE, and field control requirements.",
            "scoring_guidance": "30 = transport safety procedures are consistently followed, 20 = minor gaps occur, 10 = major or repeated safety gaps occur.",
        },
        {
            "criteria_code": "CL17",
            "criteria_name": "Safety and Transport Compliance - Fleet Permit and Legal Validity",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures whether vehicle, driver, and operating permits remain valid and current.",
            "scoring_guidance": "30 = permits are complete and valid, 20 = minor update delays occur, 10 = permits are incomplete, expired, or unclear.",
        },
        {
            "criteria_code": "CL18",
            "criteria_name": "Safety and Transport Compliance - Policy and Site Rule Alignment",
            "weight": 0.04,
            "ahp_weight": 0.04,
            "description": "Measures compliance with internal logistics policy, customer site rules, and sustainability expectations.",
            "scoring_guidance": "30 = fully aligned with policy and site rules, 20 = minor gaps exist, 10 = alignment is poor or unproven.",
        },
        {
            "criteria_code": "CL19",
            "criteria_name": "Shipping Document Readiness - Billing Document Accuracy",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures invoice and billing document accuracy for completed logistics services.",
            "scoring_guidance": "30 = billing documents are consistently accurate, 20 = minor corrections are occasionally needed, 10 = billing errors are frequent.",
        },
        {
            "criteria_code": "CL20",
            "criteria_name": "Shipping Document Readiness - Service Order Alignment",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures consistency between service orders, dispatch instructions, and supporting records.",
            "scoring_guidance": "30 = service order records are fully aligned, 20 = small mismatches occur, 10 = mismatches are frequent.",
        },
        {
            "criteria_code": "CL21",
            "criteria_name": "Shipping Document Readiness - Delivery Document Completeness",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures completeness and traceability of POD, delivery note, manifest, or shipment handover records.",
            "scoring_guidance": "30 = delivery documents are complete and traceable, 20 = minor missing details occur, 10 = documentation is frequently incomplete.",
        },
        {
            "criteria_code": "CL22",
            "criteria_name": "Shipping Document Readiness - Supporting Record Availability",
            "weight": 0.03,
            "ahp_weight": 0.03,
            "description": "Measures availability of route sheets, manifests, permits, and required supporting transport records.",
            "scoring_guidance": "30 = supporting records are complete and accessible, 20 = minor supporting gaps occur, 10 = key supporting records are missing.",
        },
        {
            "criteria_code": "CL23",
            "criteria_name": "Operational Coordination - Communication Clarity",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures how clear and precise the vendor communicates route, delivery, and field updates.",
            "scoring_guidance": "30 = operational communication is consistently clear, 20 = occasional clarification is needed, 10 = communication is often unclear.",
        },
        {
            "criteria_code": "CL24",
            "criteria_name": "Operational Coordination - Proactive Status Updates",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether the vendor provides proactive updates before issues escalate.",
            "scoring_guidance": "30 = status updates are proactive and timely, 20 = updates are given after request, 10 = updates are often missing.",
        },
        {
            "criteria_code": "CL25",
            "criteria_name": "Operational Coordination - Follow-Through on Actions",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures consistency in completing route, dispatch, and incident actions already promised by the vendor.",
            "scoring_guidance": "30 = promised actions are consistently completed, 20 = minor follow-up is needed, 10 = commitments are frequently missed.",
        },
        {
            "criteria_code": "CL26",
            "criteria_name": "Operational Coordination - Dispatcher and Site Coordination",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures coordination quality with dispatcher, warehouse, route control, and customer site teams.",
            "scoring_guidance": "30 = coordination is smooth across logistics stakeholders, 20 = coordination works with occasional friction, 10 = coordination is often difficult.",
        },
        {
            "criteria_code": "CL27",
            "criteria_name": "Fleet and Capacity Reliability - Service Continuity",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures the vendor's ability to keep logistics service running without repeated disruption.",
            "scoring_guidance": "30 = service continuity is consistently stable, 20 = minor interruptions occur, 10 = service interruption is frequent.",
        },
        {
            "criteria_code": "CL28",
            "criteria_name": "Fleet and Capacity Reliability - Fleet Capacity Readiness",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether the vendor has enough vehicles, drivers, and operational capacity to support demand.",
            "scoring_guidance": "30 = fleet capacity is consistently ready, 20 = capacity is adequate with occasional strain, 10 = capacity is often insufficient.",
        },
        {
            "criteria_code": "CL29",
            "criteria_name": "Fleet and Capacity Reliability - Rate Consistency",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures whether logistics service rates remain stable and aligned with the agreed commercial terms.",
            "scoring_guidance": "30 = service rates are stable and predictable, 20 = minor deviation occurs, 10 = rate inconsistency is frequent.",
        },
        {
            "criteria_code": "CL30",
            "criteria_name": "Fleet and Capacity Reliability - Overall Logistics Reliability",
            "weight": 0.025,
            "ahp_weight": 0.025,
            "description": "Measures overall confidence that the vendor can be relied on as a stable logistics operating partner.",
            "scoring_guidance": "30 = highly dependable logistics partner, 20 = acceptable with some caution, 10 = low confidence in operational reliability.",
        },
    ]


DEFAULT_CRITERIA = [
    {
        "criteria_code": "KPI01",
        "criteria_name": "On-Time Performance",
        "weight": 0.25,
        "ahp_weight": 0.25,
        "description": "Measures whether the vendor completes pickups, deliveries, or assigned logistics services on the agreed schedule.",
        "scoring_guidance": "Strong (85-100) = service is consistently on time, Acceptable (70-84) = minor delays occur but remain manageable, Follow-up (0-69) = delays are frequent or disrupt operations.",
    },
    {
        "criteria_code": "KPI02",
        "criteria_name": "Operational Reliability",
        "weight": 0.20,
        "ahp_weight": 0.20,
        "description": "Measures service consistency, fleet or resource readiness, and the vendor's ability to fulfill assigned logistics work.",
        "scoring_guidance": "Strong (85-100) = service is stable and resources are ready, Acceptable (70-84) = occasional operational gaps occur, Follow-up (0-69) = reliability gaps frequently affect service execution.",
    },
    {
        "criteria_code": "KPI03",
        "criteria_name": "Service Execution Quality",
        "weight": 0.20,
        "ahp_weight": 0.20,
        "description": "Measures execution quality, handling accuracy, shipment or service condition, and field work quality.",
        "scoring_guidance": "Strong (85-100) = execution quality is consistently good, Acceptable (70-84) = minor quality issues occur, Follow-up (0-69) = repeated handling, accuracy, or service quality issues need action.",
    },
    {
        "criteria_code": "KPI04",
        "criteria_name": "Compliance & Documentation Accuracy",
        "weight": 0.20,
        "ahp_weight": 0.20,
        "description": "Measures SLA compliance, operational document accuracy, proof of delivery, invoice support, and required logistics records.",
        "scoring_guidance": "Strong (85-100) = documents and SLA compliance are complete and accurate, Acceptable (70-84) = minor documentation gaps occur, Follow-up (0-69) = repeated missing or inaccurate records affect accountability.",
    },
    {
        "criteria_code": "KPI05",
        "criteria_name": "Incident & Complaint Control",
        "weight": 0.15,
        "ahp_weight": 0.15,
        "description": "Measures incident frequency, complaint control, issue response, and corrective action quality during the review period.",
        "scoring_guidance": "Strong (85-100) = incidents are rare and handled quickly, Acceptable (70-84) = issues occur but are controlled, Follow-up (0-69) = repeated incidents or weak issue handling require corrective action.",
    },
]
DEFAULT_CRITERIA_CODES = {item["criteria_code"] for item in DEFAULT_CRITERIA}
DOMAIN_WEIGHTS_BY_VERSION = {
    ARCHIVED_CRITERIA_VERSION: {
        "Delivery Execution": 0.24,
        "Service Handling Quality": 0.20,
        "Operations Response": 0.12,
        "Safety and Transport Compliance": 0.16,
        "Shipping Document Readiness": 0.10,
        "Operational Coordination": 0.08,
        "Fleet and Capacity Reliability": 0.10,
    },
    CURRENT_CRITERIA_VERSION: {
        "Delivery Execution": 0.22,
        "Service Handling Quality": 0.18,
        "Operations Response": 0.12,
        "Safety and Transport Compliance": 0.20,
        "Shipping Document Readiness": 0.10,
        "Operational Coordination": 0.08,
        "Fleet and Capacity Reliability": 0.10,
    },
}
PUNCTUALITY_CODES = {"KPI01"}
RELIABILITY_CODES = {"KPI02", "KPI03", "KPI05"}
COMPLIANCE_CODES = {"KPI04"}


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


def _normalize_assessment_type(value: str | None) -> str:
    return "monthly"


def _active_monthly_criteria_codes() -> set[str]:
    return MONTHLY_CORE_CODES


def _score_category_label(value: str | None) -> str:
    labels = {
        "strong": "Strong",
        "acceptable": "Acceptable",
        "follow_up": "Follow-up",
    }
    return labels.get((value or "").strip().lower(), "Follow-up")


def _modernize_scoring_guidance(text: str | None) -> str | None:
    if not text:
        return text
    return (
        text.replace("30 =", "Strong (85-100) =")
        .replace(", 20 =", ", Acceptable (70-84) =")
        .replace(", 10 =", ", Follow-up (0-69) =")
    )


def _infer_score_category(score_value: float) -> str:
    if score_value >= SCORE_CATEGORY_RANGES["strong"][0]:
        return "strong"
    if score_value >= SCORE_CATEGORY_RANGES["acceptable"][0]:
        return "acceptable"
    return "follow_up"


def _is_score_valid_for_category(score_category: str, score_value: float) -> bool:
    minimum, maximum = SCORE_CATEGORY_RANGES[score_category]
    return minimum <= score_value <= maximum


def _derive_category_score(criteria_rows: list[EvaluationCriteria], item_map: dict[UUID, dict], criteria_codes: set[str]) -> float:
    scores: list[float] = []
    for criteria in criteria_rows:
        if criteria.criteria_code not in criteria_codes:
            continue

        item = item_map.get(criteria.id)
        if item:
            scores.append(float(item["poin"]))

    if not scores:
        return 0.0

    return round(sum(scores) / len(scores), 2)


def _classify_status(total_score: float) -> tuple[str, str, str]:
    if total_score >= 80:
        return "Good", "low", "Vendor can continue standard logistics operations while routine route monitoring remains active."
    if total_score >= 60:
        return "Average", "medium", "Vendor may continue operations with caution while weaker logistics KPIs are reviewed."
    return "Poor", "high", "Hold the vendor for corrective logistics action before assigning future route workload."


def _build_decision_guidance(kpi_status: str, ml_prediction: str | None) -> str:
    if ml_prediction:
        return (
            f"KPI result is {kpi_status} and ML risk category is {ml_prediction}. "
            "Use both as route and vendor control support; operations and procurement remain the final decision makers."
        )

    return (
        f"KPI result is {kpi_status}. Use this evaluation as decision support; "
        "operations and procurement remain the final decision makers."
    )


def _normalize_prediction_category(value: str | None) -> str | None:
    normalized = (value or "").strip()
    return normalized if normalized in {"Good", "Average", "Poor"} else None


def _build_vendor_insight(category: str | None) -> str:
    insights = {
        "Good": "Your route execution and logistics reliability are strong across the current review period.",
        "Average": "Your logistics service is acceptable, with room to improve operational response and execution consistency.",
        "Poor": "Your evaluation indicates important gaps in route execution, fleet readiness, or transport compliance.",
    }
    return insights.get(category, "The logistics review team has not published a performance summary yet.")


def _build_vendor_recommendation(category: str | None) -> str:
    recommendations = {
        "Good": "Maintain current route execution and service reliability.",
        "Average": "Improve operational response and route consistency.",
        "Poor": "Significant improvement is required in route execution and transport compliance.",
    }
    return recommendations.get(category, "Awaiting logistics vendor evaluation.")


def _build_vendor_public_note() -> str:
    return (
        "This report contains vendor-facing operational feedback. "
        "Internal scoring and prediction details remain confidential to procurement."
    )


def _serialize_vendor_public_item(item: VPEAssessmentItem) -> dict:
    score_category = item.score_category or _infer_score_category(float(item.poin))
    status_labels = {
        "strong": "Strong",
        "acceptable": "Needs monitoring",
        "follow_up": "Follow-up required",
    }
    default_notes = {
        "strong": "This area met the expected service standard during the latest review.",
        "acceptable": "This area is acceptable, but procurement will continue monitoring it.",
        "follow_up": "This area needs corrective attention before the next review period.",
    }

    return {
        "criteria_code": item.criteria.criteria_code if item.criteria else None,
        "criteria_name": item.criteria.criteria_name if item.criteria else "Evaluation area",
        "criteria_domain": item.criteria.criteria_domain if item.criteria else None,
        "score_category": score_category,
        "feedback_status": status_labels.get(score_category, "Reviewed"),
        "feedback_note": default_notes.get(score_category, "This area was reviewed by procurement."),
        "follow_up_note": item.tindak_lanjut,
    }


def _serialize_vendor_public_result(
    performance: VendorPerformance | None,
    vendor: Vendor | None = None,
) -> dict:
    vendor_name = None
    if vendor is not None:
        vendor_name = vendor.company_name or vendor.name

    if not performance:
        return {
            "vendor_name": vendor_name,
            "evaluation_status": "Under Review",
            "performance_category": None,
            "ml_prediction_category": None,
            "insight": _build_vendor_insight(None),
            "recommendation": _build_vendor_recommendation(None),
            "decision_note": "Your route execution, operational response, and transport compliance readiness are currently being evaluated.",
            "evaluation_period": None,
            "assessment_type": None,
            "scoring_version": None,
            "updated_at": None,
            "items": [],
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

    # Prefer the real text written by the procurement team; fall back to a templated
    # narrative only when procurement has not filled the corresponding field.
    real_feedback = (performance.feedback or "").strip()
    real_recommendation = (performance.recommendation or "").strip()
    return {
        "vendor_name": vendor_name,
        "evaluation_status": "Evaluated",
        "performance_category": performance_category,
        "ml_prediction_category": ml_prediction,
        "insight": real_feedback or _build_vendor_insight(performance_category),
        "recommendation": real_recommendation or _build_vendor_recommendation(performance_category),
        "decision_note": _build_vendor_public_note(),
        "evaluation_period": performance.evaluation_period,
        "assessment_type": performance.assessment_type,
        "scoring_version": performance.scoring_version or CURRENT_SCORING_VERSION,
        "updated_at": performance.created_at,
        "items": [
            _serialize_vendor_public_item(item)
            for item in sorted(
                performance.assessment_items,
                key=lambda assessment: (
                    0 if (assessment.score_category or _infer_score_category(float(assessment.poin))) == "follow_up" else 1,
                    str(assessment.criteria_id),
                ),
            )
        ],
    }


def _generate_feedback(criteria_rows: list[EvaluationCriteria], item_map: dict[UUID, dict]) -> str:
    weakest_criteria: EvaluationCriteria | None = None
    weakest_score = 1.1

    for criteria in criteria_rows:
        item = item_map.get(criteria.id)
        if not item:
            continue

        normalized_score = float(item["poin"]) / 100.0
        if normalized_score < weakest_score:
            weakest_score = normalized_score
            weakest_criteria = criteria

    if weakest_criteria is None:
        return "Evaluation completed successfully."

    if weakest_score >= 0.8:
        return "Performance is consistent across the KPI checklist. Maintain the current service standard."

    guidance = weakest_criteria.scoring_guidance or weakest_criteria.description or "Review this KPI area in detail."
    return f"Priority improvement area: {weakest_criteria.criteria_name}. {_modernize_scoring_guidance(guidance)}"


def _serialize_criteria(criteria: EvaluationCriteria) -> dict:
    return {
        "criteria_id": criteria.id,
        "criteria_code": criteria.criteria_code,
        "criteria_name": criteria.criteria_name,
        "criteria_version": criteria.criteria_version,
        "criteria_domain": criteria.criteria_domain,
        "ahp_weight": round(_criterion_weight(criteria), 4),
        "description": criteria.description,
        "scoring_guidance": _modernize_scoring_guidance(criteria.scoring_guidance),
    }


def _serialize_assessment_item(item: VPEAssessmentItem) -> dict:
    score_category = item.score_category or _infer_score_category(float(item.poin))
    return {
        "criteria_id": item.criteria_id,
        "criteria_name": item.criteria.criteria_name if item.criteria else "Criteria",
        "criteria_code": item.criteria.criteria_code if item.criteria else None,
        "criteria_domain": item.criteria.criteria_domain if item.criteria else None,
        "ahp_weight": round(_criterion_weight(item.criteria), 4) if item.criteria else 0.0,
        "score_category": score_category,
        "scoring_version": item.scoring_version or CURRENT_SCORING_VERSION,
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
        "scoring_version": performance.scoring_version or CURRENT_SCORING_VERSION,
        "documentation_basis": performance.documentation_basis,
        "incident_flag": bool(performance.incident_flag),
        "incident_summary": performance.incident_summary,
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
    documentation_basis: str,
) -> dict[str, float]:
    previous_performances = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id == str(vendor.id))
        .filter(VendorPerformance.assessment_type == "monthly")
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
        criteria.criteria_code: documentation_basis in {"documented_records", "vendor_documents"} or bool(item_map[criteria.id].get("ada_bukti"))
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
    if not is_vendor_in_evaluation_stage(vendor):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vendor has not reached the evaluation stage.",
        )

    assessment_type = _normalize_assessment_type(payload.get("assessment_type"))
    documentation_basis = str(payload.get("documentation_basis") or "documented_records").strip() or "documented_records"
    incident_flag = bool(payload.get("incident_flag", False))
    incident_summary = (payload.get("incident_summary") or "").strip() or None
    if incident_flag and not incident_summary:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incident summary is required when monthly review includes an incident.",
        )

    criteria_rows = [
        criteria
        for criteria in ensure_default_criteria(db)
        if criteria.criteria_code in _active_monthly_criteria_codes()
    ]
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
        score_category = str(item.get("score_category") or "").strip().lower()
        if score_category not in SCORE_CATEGORY_RANGES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Score category is required for {criteria.criteria_name}.",
            )

        score_value = float(item["poin"])
        if not _is_score_valid_for_category(score_category, score_value):
            minimum, maximum = SCORE_CATEGORY_RANGES[score_category]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"{criteria.criteria_name} must be scored between {int(minimum)} and {int(maximum)} "
                    f"for {_score_category_label(score_category)}."
                ),
            )

        follow_up_note = (item.get("tindak_lanjut") or "").strip() or None
        if score_category == "follow_up" and not follow_up_note:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Follow-up note is required for {criteria.criteria_name}.",
            )

        normalized_score = score_value / 100.0
        normalized_weight = _criterion_weight(criteria) / total_weight
        weighted_score = normalized_score * normalized_weight
        weighted_total_score += weighted_score

        created_items.append(
            VPEAssessmentItem(
                criteria_id=criteria.id,
                assessment_type=assessment_type,
                score_category=score_category,
                scoring_version=CURRENT_SCORING_VERSION,
                poin=score_value,
                ada_bukti=documentation_basis in {"documented_records", "vendor_documents"},
                evidence_status=documentation_basis,
                tindak_lanjut=follow_up_note,
                normalized_score=round(normalized_score, 4),
                weighted_score=round(weighted_score, 4),
            )
        )

    total_score = _normalize_percentage(weighted_total_score * 100.0)
    status_label, risk_level, recommendation = _classify_status(total_score)
    feedback = _generate_feedback(criteria_rows, item_map)
    ml_result = _predict_ml_result(
        _build_ml_payload(
            db,
            vendor,
            criteria_rows,
            item_map,
            total_score,
            documentation_basis,
        )
    )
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
        "Treat ML as forward-looking logistics risk support while operations and procurement keep final approval authority."
    )
    if ml_risk_level == "high":
        recommendation = "Hold the vendor for corrective logistics action review before assigning future route workload."
    elif ml_risk_level == "medium" and status_label == "Good":
        recommendation = "Proceed with caution and review weaker logistics KPI areas before the next route assignment decision."

    performance = VendorPerformance(
        vendor_id=str(vendor.id),
        evaluated_by=evaluator_user_id,
        evaluation_period=payload["evaluation_period"],
        assessment_type=assessment_type,
        criteria_version=CURRENT_CRITERIA_VERSION,
        scoring_version=CURRENT_SCORING_VERSION,
        documentation_basis=documentation_basis,
        incident_flag=incident_flag,
        incident_summary=incident_summary,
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
            review_note="Evaluation completed with simplified logistics KPI scoring and ML decision support.",
            evidence_status=documentation_basis,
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
        .filter(VendorPerformance.assessment_type == "monthly")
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
        .filter(VendorPerformance.assessment_type == "monthly")
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .first()
    )

    return _serialize_vendor_public_result(performance, vendor)


def get_vendor_evaluation_rankings(db: Session) -> list[dict]:
    vendors = {
        str(vendor.id): vendor
        for vendor in db.query(Vendor)
        .filter(
            Vendor.status == "approved",
            Vendor.qualification_status.in_(EVALUATION_STAGE_QUALIFICATION_STATUSES),
            Vendor.selection_status.in_(EVALUATION_STAGE_SELECTION_STATUSES),
        )
        .all()
        if is_vendor_in_evaluation_stage(vendor)
    }
    if not vendors:
        return []

    latest_ids = (
        db.query(
            VendorPerformance.id.label("performance_id"),
            func.row_number()
            .over(
                partition_by=VendorPerformance.vendor_id,
                order_by=[VendorPerformance.created_at.desc(), VendorPerformance.id.desc()],
            )
            .label("row_number"),
        )
        .filter(VendorPerformance.vendor_id.in_(list(vendors.keys())))
        .filter(VendorPerformance.assessment_type == "monthly")
        .subquery()
    )
    performances = (
        db.query(VendorPerformance)
        .join(latest_ids, VendorPerformance.id == latest_ids.c.performance_id)
        .filter(latest_ids.c.row_number == 1)
        .all()
    )

    ranked = [
        _serialize_performance(
            performance,
            vendors[performance.vendor_id].company_name or vendors[performance.vendor_id].name,
        )
        for performance in performances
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
            "scoring_version": row["scoring_version"],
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

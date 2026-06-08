from __future__ import annotations

from collections.abc import Sequence

from app.models.procurement import EvaluationCriteria, VendorPerformance
from app.models.vendor import Vendor


PRODUCTION_FEATURE_COLUMNS = (
    "avg_score_3m",
    "score_trend_3m",
    "doc_rejection_count_3m",
    "doc_missing_days",
    "approval_cycle_days",
    "complaint_count_3m",
    "issue_recurrence_rate",
    "late_response_rate",
    "compliance_gap_count",
    "site_count_served",
    "evaluation_volatility",
    "evidence_completeness_ratio",
)


def _safe_mean(values: Sequence[float]) -> float:
    filtered = [float(value) for value in values]
    return sum(filtered) / len(filtered) if filtered else 0.0


def _safe_std(values: Sequence[float]) -> float:
    if not values:
        return 0.0
    mean_value = _safe_mean(values)
    variance = sum((float(value) - mean_value) ** 2 for value in values) / len(values)
    return variance ** 0.5


def build_feature_payload(
    *,
    vendor: Vendor,
    previous_performances: Sequence[VendorPerformance],
    criteria_rows: Sequence[EvaluationCriteria],
    current_total_score: float,
    current_item_points: dict[str, float],
    current_evidence_flags: dict[str, bool],
) -> dict[str, float]:
    recent_scores = [float(performance.total_score or 0.0) for performance in previous_performances[:2]]
    score_window = recent_scores + [float(current_total_score)]

    rejected_docs = sum(1 for document in vendor.documents if document.status == "rejected")
    missing_required_docs = 0
    for doc_type in ("NIB_OSS", "NPWP", "COMPANY_PROFILE", "LOGISTICS_CAPABILITY"):
        if not any(document.document_type == doc_type for document in vendor.documents):
            missing_required_docs += 1

    item_count = max(len(current_item_points), 1)
    follow_up_count = sum(1 for score in current_item_points.values() if score < 70.0)
    acceptable_count = sum(1 for score in current_item_points.values() if 70.0 <= score < 85.0)
    follow_up_ratio = float(follow_up_count) / item_count
    acceptable_ratio = float(acceptable_count) / item_count
    complaint_proxy = round((follow_up_ratio * 6.0) + (acceptable_ratio * 2.0), 4)
    recurrence_proxy = min(1.0, round(follow_up_ratio + (acceptable_ratio * 0.35), 4))
    late_response_proxy = min(1.0, round(float(follow_up_count + acceptable_count) / item_count, 4))
    compliance_codes = {
        row.criteria_code
        for row in criteria_rows
        if "compliance" in (row.criteria_domain or row.criteria_name or "").lower()
    }
    compliance_gap_count = sum(
        1 for code, score in current_item_points.items()
        if code in compliance_codes and score < 70.0
    )
    evidence_ratio = (
        sum(1 for value in current_evidence_flags.values() if value) / len(current_evidence_flags)
        if current_evidence_flags
        else 0.0
    )

    site_signal = 1
    capability = vendor.capability
    if capability and capability.service_type:
        site_signal += capability.service_type.count(",")

    latest_reviewed_at = max(
        (document.reviewed_at for document in vendor.documents if document.reviewed_at is not None),
        default=vendor.reviewed_at,
    )
    approval_cycle_days = 7.0
    if latest_reviewed_at and vendor.created_at:
        approval_cycle_days = max(1.0, min(30.0, float((latest_reviewed_at - vendor.created_at).days or 1)))

    return {
        "avg_score_3m": round(_safe_mean(score_window), 4),
        "score_trend_3m": round(float(current_total_score) - (score_window[0] if score_window else float(current_total_score)), 4),
        "doc_rejection_count_3m": float(rejected_docs),
        "doc_missing_days": float((missing_required_docs * 14) + (rejected_docs * 7)),
        "approval_cycle_days": round(approval_cycle_days, 4),
        "complaint_count_3m": round(complaint_proxy + max(0, len(previous_performances) - 1), 4),
        "issue_recurrence_rate": round(recurrence_proxy, 4),
        "late_response_rate": round(late_response_proxy, 4),
        "compliance_gap_count": float(compliance_gap_count),
        "site_count_served": float(site_signal),
        "evaluation_volatility": round(_safe_std(score_window), 4),
        "evidence_completeness_ratio": round(evidence_ratio, 4),
    }

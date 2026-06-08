from datetime import datetime, timezone
import uuid

from fastapi import HTTPException, status

from app.core.supabase_client import supabase_admin


DEFAULT_CRITERIA = [
    {"id": str(uuid.uuid4()), "criteria_name": "On-Time Performance", "weight": 0.25, "ahp_weight": 0.25},
    {"id": str(uuid.uuid4()), "criteria_name": "Operational Reliability", "weight": 0.20, "ahp_weight": 0.20},
    {"id": str(uuid.uuid4()), "criteria_name": "Service Execution Quality", "weight": 0.20, "ahp_weight": 0.20},
    {"id": str(uuid.uuid4()), "criteria_name": "Compliance & Documentation Accuracy", "weight": 0.20, "ahp_weight": 0.20},
    {"id": str(uuid.uuid4()), "criteria_name": "Incident & Complaint Control", "weight": 0.15, "ahp_weight": 0.15},
]

PROFILE_DOCUMENT_COLUMNS = {
    "license": "license_url",
    "environment": "env_url",
    "safety": "safety_url",
}


def _fetch_vendor_profiles() -> list[dict]:
    result = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("requested_role", "vendor")
        .execute()
    )
    return result.data or []


def _fetch_vendor_profile_by_id(vendor_id: str) -> dict:
    result = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("id", vendor_id)
        .single()
        .execute()
    )

    if not result.data:
        raise HTTPException(status_code=404, detail="Vendor profile not found")

    return result.data


def _fetch_latest_vendor_performance(vendor_id: str) -> dict | None:
    result = (
        supabase_admin.table("vendor_performance")
        .select("*")
        .eq("vendor_id", vendor_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    data = result.data or []
    return data[0] if data else None


def _fetch_all_latest_performance() -> dict[str, dict]:
    result = (
        supabase_admin.table("vendor_performance")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    )

    latest_by_vendor: dict[str, dict] = {}
    for row in result.data or []:
        if row["vendor_id"] not in latest_by_vendor:
            latest_by_vendor[row["vendor_id"]] = row

    return latest_by_vendor


def ensure_default_criteria() -> list[dict]:
    existing = (
        supabase_admin.table("evaluation_criteria")
        .select("*")
        .order("criteria_name")
        .execute()
    )

    if existing.data:
        return existing.data

    inserted = (
        supabase_admin.table("evaluation_criteria")
        .insert(DEFAULT_CRITERIA)
        .execute()
    )
    return inserted.data or DEFAULT_CRITERIA


def _legacy_metric_scores(metrics: dict) -> dict[str, float]:
    on_time_score = float(metrics["punctuality_score"])
    reliability_score = float(metrics["reliability_score"])
    compliance_score = float(metrics["compliance_score"])
    service_quality_score = round((on_time_score + reliability_score) / 2, 2)
    incident_control_score = round((reliability_score + compliance_score) / 2, 2)

    return {
        "On-Time Performance": on_time_score,
        "Operational Reliability": reliability_score,
        "Service Execution Quality": service_quality_score,
        "Compliance & Documentation Accuracy": compliance_score,
        "Incident & Complaint Control": incident_control_score,
    }


def calculate_vendor_score(criteria: list[dict], metrics: dict) -> tuple[float, list[dict]]:
    criteria_map = {item["criteria_name"]: float(item["weight"]) for item in criteria}
    default_criteria_map = {item["criteria_name"]: float(item["weight"]) for item in DEFAULT_CRITERIA}
    normalized_metrics = _legacy_metric_scores(metrics)

    breakdown = []
    total_score = 0.0

    for name, score in normalized_metrics.items():
        weight = criteria_map.get(name, default_criteria_map.get(name, 0.0))
        weighted_score = round(weight * score, 2)
        total_score += weighted_score
        breakdown.append(
            {
                "criteria_name": name,
                "weight": weight,
                "score": score,
                "weighted_score": weighted_score,
            }
        )

    return round(total_score, 2), breakdown


def generate_feedback(metrics: dict) -> str:
    suggestions = {
        "On-Time Performance": "Improve delivery timeliness",
        "Operational Reliability": "Improve service consistency and resource readiness",
        "Service Execution Quality": "Improve handling accuracy and service execution quality",
        "Compliance & Documentation Accuracy": "Improve SLA compliance and operational document accuracy",
        "Incident & Complaint Control": "Improve incident response, complaint control, and corrective action",
    }

    ordered = sorted(
        _legacy_metric_scores(metrics).items(),
        key=lambda item: item[1],
    )

    weakest_metric, weakest_score = ordered[0]
    if weakest_score >= 80:
        return "Maintain the current service quality and continue consistent performance."

    feedback_parts = [suggestions[weakest_metric]]

    if weakest_score < 60 and len(ordered) > 1:
        feedback_parts.append(suggestions[ordered[1][0]])

    return ". ".join(feedback_parts) + "."


def classify_vendor(total_score: float) -> tuple[str, str]:
    if total_score >= 80:
        return "low", "Recommended vendor"
    if total_score >= 60:
        return "medium", "Consider with caution"
    return "high", "Not recommended"


def list_procurement_vendors() -> list[dict]:
    vendors = _fetch_vendor_profiles()
    return [
        {
            "id": vendor["id"],
            "username": vendor.get("username"),
            "full_name": vendor.get("full_name"),
            "company_name": vendor.get("company_name"),
            "email": vendor.get("email"),
            "phone": vendor.get("phone"),
            "site": vendor.get("site"),
            "status": vendor.get("status"),
            "license_url": vendor.get("license_url"),
            "env_url": vendor.get("env_url"),
            "safety_url": vendor.get("safety_url"),
        }
        for vendor in vendors
    ]


def submit_vendor_performance(vendor_id: str, payload: dict) -> dict:
    previous = _fetch_latest_vendor_performance(vendor_id)
    total_score = previous["total_score"] if previous else 0
    risk_level = previous["risk_level"] if previous else "pending"
    feedback = previous["feedback"] if previous else "Evaluation has not been run yet."
    recommendation = previous["recommendation"] if previous else "Awaiting procurement evaluation."

    insert_payload = {
        "id": str(uuid.uuid4()),
        "vendor_id": vendor_id,
        "weighted_total_score": float(total_score) / 100 if total_score else 0,
        "punctuality_score": payload["punctuality_score"],
        "reliability_score": payload["reliability_score"],
        "compliance_score": payload["compliance_score"],
        "total_score": total_score,
        "risk_level": risk_level,
        "feedback": feedback,
        "recommendation": recommendation,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    inserted = supabase_admin.table("vendor_performance").insert(insert_payload).execute()
    if not inserted.data:
        raise HTTPException(status_code=500, detail="Failed to submit vendor performance data")

    return inserted.data[0]


def link_vendor_document(vendor_id: str, document_type: str, file_url: str) -> dict:
    column = PROFILE_DOCUMENT_COLUMNS.get(document_type)
    if not column:
        raise HTTPException(status_code=400, detail="Invalid vendor document type")

    updated = (
        supabase_admin.table("profiles")
        .update({column: file_url})
        .eq("id", vendor_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to save vendor document link")

    return updated.data[0]


def run_vendor_evaluation() -> list[dict]:
    vendors = list_procurement_vendors()
    criteria = ensure_default_criteria()
    latest_performance = _fetch_all_latest_performance()

    if not vendors:
        return []

    results = []

    for vendor in vendors:
        performance = latest_performance.get(vendor["id"])
        if not performance:
            continue

        total_score, breakdown = calculate_vendor_score(criteria, performance)
        risk_level, recommendation = classify_vendor(total_score)
        feedback = generate_feedback(performance)

        record = {
            "id": str(uuid.uuid4()),
            "vendor_id": vendor["id"],
            "weighted_total_score": float(total_score) / 100,
            "punctuality_score": performance["punctuality_score"],
            "reliability_score": performance["reliability_score"],
            "compliance_score": performance["compliance_score"],
            "total_score": total_score,
            "risk_level": risk_level,
            "feedback": feedback,
            "recommendation": recommendation,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        inserted = supabase_admin.table("vendor_performance").insert(record).execute()
        if inserted.data:
            stored = inserted.data[0]
            stored["vendor_name"] = vendor.get("company_name") or vendor.get("full_name") or vendor.get("username") or "Vendor"
            stored["breakdown"] = breakdown
            results.append(stored)

    results.sort(key=lambda item: item["total_score"], reverse=True)

    for index, row in enumerate(results, start=1):
        row["ranking"] = index

    return results


def get_vendor_evaluations() -> list[dict]:
    criteria = ensure_default_criteria()
    vendors = {vendor["id"]: vendor for vendor in list_procurement_vendors()}
    latest_performance = _fetch_all_latest_performance()

    ranked = []
    for vendor_id, performance in latest_performance.items():
        vendor = vendors.get(vendor_id)
        if not vendor:
            continue

        total_score, breakdown = calculate_vendor_score(criteria, performance)
        ranked.append(
            {
                "vendor_id": vendor_id,
                "vendor_name": vendor.get("company_name") or vendor.get("full_name") or vendor.get("username") or "Vendor",
                "total_score": total_score,
                "risk_level": performance.get("risk_level"),
                "recommendation": performance.get("recommendation"),
                "feedback": performance.get("feedback"),
                "breakdown": breakdown,
                "created_at": performance.get("created_at"),
            }
        )

    ranked.sort(key=lambda item: item["total_score"], reverse=True)
    for index, row in enumerate(ranked, start=1):
        row["ranking"] = index

    return ranked


def get_vendor_feedback(vendor_id: str) -> dict:
    latest = _fetch_latest_vendor_performance(vendor_id)
    if not latest:
        return {
            "status": "Average",
            "feedback": "No evaluation has been generated yet.",
            "recommendation": "Awaiting procurement evaluation.",
            "updated_at": None,
        }

    risk = latest.get("risk_level")
    status_label = {
        "low": "Good",
        "medium": "Average",
        "high": "Poor",
    }.get(risk, "Average")

    return {
        "status": status_label,
        "feedback": latest.get("feedback"),
        "recommendation": latest.get("recommendation"),
        "updated_at": latest.get("created_at"),
    }

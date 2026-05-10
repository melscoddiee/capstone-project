from __future__ import annotations

import csv
import json
import math
import random
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "fixtures" / "vendor_module_roadmap_dummy"
SEED = 20260510
RNG = random.Random(SEED)

REQUIRED_DOCUMENT_TYPES = ("SIUP", "NPWP", "CERTIFICATION", "PROJECT_HISTORY")
OPTIONAL_DOCUMENT_TYPES = ("KTP", "KIR", "STNK", "SOP", "SUPPORTING")
ALL_DOCUMENT_TYPES = REQUIRED_DOCUMENT_TYPES + OPTIONAL_DOCUMENT_TYPES
PERIODS = [
    "2025-04",
    "2025-05",
    "2025-06",
    "2025-07",
    "2025-08",
    "2025-09",
    "2025-10",
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
    "2026-03",
]

REVIEWERS = [
    ("proc-001", "procurement_staff", "Alya Procurement"),
    ("proc-002", "procurement_staff", "Bima Procurement"),
    ("admin-001", "super_admin", "Citra Admin"),
]

MODEL_REGISTRY = [
    {
        "model_version": "rf_hold_next_period_v1",
        "model_family": "RandomForest",
        "target_name": "hold_next_period",
        "trained_until_period": "2026-01",
        "validation_scheme": "time_based_split",
        "f1_score": 0.74,
        "recall_score": 0.79,
        "pr_auc": 0.77,
        "calibration_score": 0.09,
        "status": "challenger",
        "is_active": "false",
        "registered_at": "2026-03-18T10:20:00Z",
    },
    {
        "model_version": "xgb_hold_next_period_v1",
        "model_family": "XGBoost",
        "target_name": "hold_next_period",
        "trained_until_period": "2026-01",
        "validation_scheme": "time_based_split",
        "f1_score": 0.78,
        "recall_score": 0.82,
        "pr_auc": 0.81,
        "calibration_score": 0.07,
        "status": "champion",
        "is_active": "true",
        "registered_at": "2026-03-21T09:00:00Z",
    },
]

DOMAIN_WEIGHTS_BY_VERSION = {
    "CV-2025H2": {
        "Delivery": 0.24,
        "Quality": 0.18,
        "Responsiveness": 0.12,
        "Compliance": 0.18,
        "Documentation": 0.10,
        "Communication": 0.08,
        "Reliability": 0.10,
    },
    "CV-2026Q1": {
        "Delivery": 0.22,
        "Quality": 0.17,
        "Responsiveness": 0.11,
        "Compliance": 0.22,
        "Documentation": 0.10,
        "Communication": 0.07,
        "Reliability": 0.11,
    },
}


@dataclass(frozen=True)
class Criterion:
    code: str
    name: str
    domain: str


CRITERIA = [
    Criterion("CL01", "On-Time Arrival", "Delivery"),
    Criterion("CL02", "Lead Time Accuracy", "Delivery"),
    Criterion("CL03", "Urgent Request Handling", "Delivery"),
    Criterion("CL04", "Shipment Completeness", "Delivery"),
    Criterion("CL05", "Delivery Condition", "Delivery"),
    Criterion("CL06", "Specification Conformity", "Quality"),
    Criterion("CL07", "Defect Rate Control", "Quality"),
    Criterion("CL08", "Packaging Standard", "Quality"),
    Criterion("CL09", "Quality Consistency", "Quality"),
    Criterion("CL10", "Corrective Action Quality", "Quality"),
    Criterion("CL11", "Inquiry Response Time", "Responsiveness"),
    Criterion("CL12", "Complaint Handling Speed", "Responsiveness"),
    Criterion("CL13", "Resolution Effectiveness", "Responsiveness"),
    Criterion("CL14", "Flexibility to Requirement Changes", "Responsiveness"),
    Criterion("CL15", "Contract Adherence", "Compliance"),
    Criterion("CL16", "Safety Requirement Compliance", "Compliance"),
    Criterion("CL17", "Permit and Legal Validity", "Compliance"),
    Criterion("CL18", "Policy and Sustainability Alignment", "Compliance"),
    Criterion("CL19", "Invoice Accuracy", "Documentation"),
    Criterion("CL20", "Purchase Order Alignment", "Documentation"),
    Criterion("CL21", "Delivery Note Completeness", "Documentation"),
    Criterion("CL22", "Supporting Certification Availability", "Documentation"),
    Criterion("CL23", "Communication Clarity", "Communication"),
    Criterion("CL24", "Proactive Status Updates", "Communication"),
    Criterion("CL25", "Follow-Through on Actions", "Communication"),
    Criterion("CL26", "Stakeholder Coordination", "Communication"),
    Criterion("CL27", "Service Continuity", "Reliability"),
    Criterion("CL28", "Capacity Readiness", "Reliability"),
    Criterion("CL29", "Price Consistency", "Reliability"),
    Criterion("CL30", "Overall Partnership Reliability", "Reliability"),
]


def clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def month_start(period: str) -> date:
    year, month = (int(part) for part in period.split("-"))
    return date(year, month, 1)


def month_end(period: str) -> date:
    start = month_start(period)
    if start.month == 12:
        return date(start.year, 12, 31)
    next_month = date(start.year, start.month + 1, 1)
    return next_month - timedelta(days=1)


def iso_date(value: date) -> str:
    return value.isoformat()


def iso_timestamp(value: datetime) -> str:
    return value.replace(microsecond=0).isoformat() + "Z"


def writer(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not rows:
        raise ValueError(f"No rows available for {path.name}")
    with path.open("w", newline="", encoding="utf-8") as handle:
        csv_writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
        csv_writer.writeheader()
        csv_writer.writerows(rows)


def score_band(score: float) -> str:
    if score >= 82:
        return "Good"
    if score >= 68:
        return "Average"
    return "Poor"


def recommendation_from_scores(ahp_score: float, ml_probability: float, current_status: str) -> str:
    if current_status == "rejected":
        return "Reject and request vendor replacement"
    if ml_probability >= 0.67 or ahp_score < 60:
        return "Hold and require corrective action"
    if ml_probability >= 0.45 or ahp_score < 75:
        return "Conditional renewal with monthly review"
    return "Recommend renewal"


def ml_label(probability: float) -> str:
    if probability >= 0.67:
        return "high_risk"
    if probability >= 0.45:
        return "medium_risk"
    return "low_risk"


def latest_journey_step(status: str, profile_complete: bool, docs_uploaded: bool, docs_approved: bool, has_result: bool) -> str:
    if not profile_complete:
        return "profile"
    if not docs_uploaded:
        return "documents"
    if status == "pending":
        return "review"
    if status == "on_hold":
        return "review"
    if status == "rejected":
        return "review"
    if status == "approved" and not has_result:
        return "evaluation"
    return "result"


def domain_weight_scale(left_weight: float, right_weight: float) -> int:
    ratio = left_weight / right_weight
    if ratio < 1.15:
        return 1
    if ratio < 1.4:
        return 2
    if ratio < 1.8:
        return 3
    if ratio < 2.4:
        return 4
    if ratio < 3.0:
        return 5
    if ratio < 4.0:
        return 6
    if ratio < 5.0:
        return 7
    if ratio < 7.0:
        return 8
    return 9


def build_vendor_catalog() -> list[dict]:
    cities = [
        "Jakarta",
        "Bandung",
        "Surabaya",
        "Semarang",
        "Medan",
        "Makassar",
        "Bali",
        "Bekasi",
    ]
    business_types = [
        "Waste Transport",
        "Hauling Support",
        "Sorting Partner",
        "Hazardous Waste Handling",
        "Fleet Support",
    ]
    service_types = [
        "Municipal pickup",
        "Industrial waste hauling",
        "Temporary storage",
        "Fleet standby",
        "Container relocation",
    ]
    vehicle_types = [
        "Arm roll truck",
        "Compactor truck",
        "Dump truck",
        "Pickup box",
        "Trailer support",
    ]

    vendors: list[dict] = []
    capabilities: list[dict] = []
    for index in range(1, 25):
        vendor_id = f"V{index:03d}"
        city = cities[(index - 1) % len(cities)]
        business_type = business_types[(index - 1) % len(business_types)]
        service_type = service_types[(index - 1) % len(service_types)]
        vehicle_type = vehicle_types[(index - 1) % len(vehicle_types)]

        if index <= 6:
            quality_band = "top"
            current_status = "approved"
        elif index <= 12:
            quality_band = "stable"
            current_status = "approved"
        elif index <= 16:
            quality_band = "watch"
            current_status = "on_hold"
        elif index <= 18:
            quality_band = "risky"
            current_status = "rejected"
        elif index <= 21:
            quality_band = "pending_docs"
            current_status = "pending"
        else:
            quality_band = "onboarding"
            current_status = "pending"

        profile_complete = index <= 21
        docs_uploaded = index <= 20
        docs_approved = index <= 16 or index <= 12
        if quality_band in {"risky", "pending_docs", "onboarding"}:
            docs_approved = False
        created_at = datetime(2025, 1, 10) + timedelta(days=index * 3)
        site_count_served = 1 + (index % 5)

        vendors.append(
            {
                "vendor_id": vendor_id,
                "user_id": f"vendor-user-{index:03d}",
                "name": f"Vendor {index}",
                "email": f"vendor{index:03d}@example.com",
                "phone": f"+62811{index:06d}",
                "status": current_status,
                "profile_complete": str(profile_complete).lower(),
                "required_documents_uploaded": str(docs_uploaded).lower(),
                "documents_approved": str(docs_approved).lower(),
                "ready_for_evaluation": str(current_status == "approved" and docs_approved and profile_complete).lower(),
                "company_name": f"PT Vendor {index:03d} Logistik",
                "contact_person": f"Manager Vendor {index:03d}",
                "address": f"Jl. Operasional {index}, {city}",
                "business_type": business_type,
                "tax_number": f"NPWP-{index:03d}-88.000.000",
                "certification_details": "ISO 9001; HSE basic compliance; vendor onboarding complete",
                "project_history": f"Supports {site_count_served} operational sites since 2024",
                "site_count_served": site_count_served,
                "quality_band": quality_band,
                "created_at": iso_timestamp(created_at),
            }
        )
        capabilities.append(
            {
                "vendor_id": vendor_id,
                "vehicle_type": vehicle_type,
                "service_type": service_type,
                "capacity_unit": f"{12 + (index % 6)} ton/day",
                "fleet_count": 2 + (index % 4),
                "primary_site": city,
            }
        )

    return vendors, capabilities


def build_documents(vendors: list[dict]) -> tuple[list[dict], list[dict]]:
    rows: list[dict] = []
    review_log: list[dict] = []
    review_index = 1
    for vendor in vendors:
        vendor_id = vendor["vendor_id"]
        quality_band = vendor["quality_band"]
        base_date = datetime.fromisoformat(vendor["created_at"].replace("Z", ""))
        for doc_index, document_type in enumerate(ALL_DOCUMENT_TYPES, start=1):
            reviewer_id, reviewer_role, reviewer_name = REVIEWERS[(doc_index + int(vendor_id[1:])) % len(REVIEWERS)]
            submitted_at = base_date + timedelta(days=doc_index)
            expiry_days = 365 if document_type not in {"PROJECT_HISTORY", "SUPPORTING"} else 180
            expiry_date = submitted_at.date() + timedelta(days=expiry_days)
            status = "approved"
            reject_reason = ""
            resubmission_count = 0
            evidence_status = "accepted"

            if quality_band == "watch" and document_type in {"CERTIFICATION", "KIR"}:
                status = "rejected" if doc_index % 2 == 0 else "pending"
                reject_reason = "Document expired or missing stamped signature."
                resubmission_count = 1
                evidence_status = "needs_resubmission"
            elif quality_band == "risky" and document_type in {"SIUP", "NPWP", "CERTIFICATION"}:
                status = "rejected"
                reject_reason = "Critical legal document is invalid for the current review cycle."
                resubmission_count = 2
                evidence_status = "rejected"
            elif quality_band == "pending_docs" and document_type in {"PROJECT_HISTORY", "SUPPORTING", "KTP"}:
                status = "pending"
                evidence_status = "waiting_review"
            elif quality_band == "onboarding":
                if document_type in {"SIUP", "NPWP"}:
                    status = "pending"
                    evidence_status = "waiting_review"
                else:
                    status = "missing"
                    evidence_status = "not_uploaded"
                    expiry_date = None

            reviewed_at = submitted_at + timedelta(days=2) if status in {"approved", "rejected"} else None
            rows.append(
                {
                    "document_id": f"DOC-{vendor_id}-{doc_index:02d}",
                    "vendor_id": vendor_id,
                    "document_type": document_type,
                    "is_required": str(document_type in REQUIRED_DOCUMENT_TYPES).lower(),
                    "file_url": f"https://dummy-storage.local/{vendor_id}/{document_type.lower()}.pdf",
                    "status": status,
                    "evidence_status": evidence_status,
                    "submitted_at": iso_timestamp(submitted_at),
                    "reviewed_by": reviewer_id if reviewed_at else "",
                    "reviewed_by_name": reviewer_name if reviewed_at else "",
                    "reviewed_at": iso_timestamp(reviewed_at) if reviewed_at else "",
                    "expiry_date": iso_date(expiry_date) if expiry_date else "",
                    "reject_reason": reject_reason,
                    "resubmission_count": resubmission_count,
                }
            )

            if status in {"approved", "rejected"}:
                review_log.append(
                    {
                        "review_id": f"RVW-{review_index:05d}",
                        "vendor_id": vendor_id,
                        "entity_type": "document",
                        "entity_id": f"DOC-{vendor_id}-{doc_index:02d}",
                        "related_document_type": document_type,
                        "action": status,
                        "from_status": "pending",
                        "to_status": status,
                        "reviewer_id": reviewer_id,
                        "reviewer_role": reviewer_role,
                        "review_note": "Document reviewed during onboarding validation.",
                        "reject_reason": reject_reason,
                        "created_at": iso_timestamp(reviewed_at or submitted_at),
                    }
                )
                review_index += 1

        if quality_band in {"top", "stable", "watch", "risky", "pending_docs"}:
            reviewer_id, reviewer_role, _ = REVIEWERS[int(vendor_id[1:]) % len(REVIEWERS)]
            action = vendor["status"]
            note = {
                "approved": "Vendor profile approved after readiness review.",
                "on_hold": "Vendor profile placed on hold pending document correction.",
                "rejected": "Vendor profile rejected due to repeated compliance gaps.",
                "pending": "Vendor profile is waiting procurement review.",
            }[action]
            review_log.append(
                {
                    "review_id": f"RVW-{review_index:05d}",
                    "vendor_id": vendor_id,
                    "entity_type": "profile",
                    "entity_id": vendor["user_id"],
                    "related_document_type": "",
                    "action": action,
                    "from_status": "submitted",
                    "to_status": action,
                    "reviewer_id": reviewer_id,
                    "reviewer_role": reviewer_role,
                    "review_note": note,
                    "reject_reason": "" if action != "rejected" else "Rejected after repeated failed resubmission.",
                    "created_at": iso_timestamp(base_date + timedelta(days=20)),
                }
            )
            review_index += 1

    return rows, review_log


def build_criteria_tables() -> tuple[list[dict], list[dict], list[dict]]:
    versions = [
        {
            "criteria_version_id": "CV-2025H2",
            "version_code": "2025-H2",
            "effective_from": "2025-07-01",
            "effective_to": "2025-12-31",
            "is_active": "false",
            "consistency_ratio": 0.072,
            "status": "archived",
        },
        {
            "criteria_version_id": "CV-2026Q1",
            "version_code": "2026-Q1",
            "effective_from": "2026-01-01",
            "effective_to": "",
            "is_active": "true",
            "consistency_ratio": 0.058,
            "status": "active",
        },
    ]

    criteria_rows: list[dict] = []
    pairwise_rows: list[dict] = []

    grouped_criteria: dict[str, list[Criterion]] = {}
    for criterion in CRITERIA:
        grouped_criteria.setdefault(criterion.domain, []).append(criterion)

    for version in versions:
        version_id = version["criteria_version_id"]
        domain_weights = DOMAIN_WEIGHTS_BY_VERSION[version_id]
        for criterion in CRITERIA:
            domain_items = grouped_criteria[criterion.domain]
            criterion_weight = round(domain_weights[criterion.domain] / len(domain_items), 6)
            criteria_rows.append(
                {
                    "criteria_version_id": version_id,
                    "criteria_code": criterion.code,
                    "criteria_name": criterion.name,
                    "criteria_domain": criterion.domain,
                    "weight": criterion_weight,
                    "ahp_weight": criterion_weight,
                    "is_active": version["is_active"],
                    "scoring_guidance": "30 = strong evidence, 20 = acceptable, 10 = major gap.",
                }
            )

        domains = list(domain_weights.keys())
        for left_index, left_domain in enumerate(domains):
            for right_domain in domains[left_index + 1 :]:
                left_weight = domain_weights[left_domain]
                right_weight = domain_weights[right_domain]
                scale = domain_weight_scale(max(left_weight, right_weight), min(left_weight, right_weight))
                if left_weight >= right_weight:
                    left_value = scale
                    right_value = round(1 / scale, 4)
                else:
                    left_value = round(1 / scale, 4)
                    right_value = scale
                pairwise_rows.append(
                    {
                        "criteria_version_id": version_id,
                        "left_dimension": left_domain,
                        "right_dimension": right_domain,
                        "left_to_right_value": left_value,
                        "right_to_left_value": right_value,
                    }
                )

    return versions, criteria_rows, pairwise_rows


def vendor_baseline(vendor: dict) -> tuple[float, float]:
    band = vendor["quality_band"]
    if band == "top":
        return 0.84, RNG.uniform(0.002, 0.012)
    if band == "stable":
        return 0.73, RNG.uniform(-0.004, 0.008)
    if band == "watch":
        return 0.62, RNG.uniform(-0.01, 0.002)
    if band == "risky":
        return 0.53, RNG.uniform(-0.015, 0.0)
    return 0.45, RNG.uniform(-0.01, 0.01)


def latest_status(vendor_id: str, vendors: list[dict]) -> str:
    for vendor in vendors:
        if vendor["vendor_id"] == vendor_id:
            return vendor["status"]
    raise KeyError(vendor_id)


def build_performance_tables(
    vendors: list[dict],
    capabilities: list[dict],
    criteria_rows: list[dict],
    review_log: list[dict],
) -> tuple[list[dict], list[dict], list[dict], list[dict], list[dict], list[dict], list[dict], list[dict]]:
    criteria_weight_map = {
        (row["criteria_version_id"], row["criteria_code"]): float(row["ahp_weight"]) for row in criteria_rows
    }
    matured_vendors = [vendor for vendor in vendors if vendor["quality_band"] in {"top", "stable", "watch", "risky"}]
    site_counts = {row["vendor_id"]: int(row["site_count_served"]) for row in vendors}

    evaluations: list[dict] = []
    evaluation_items: list[dict] = []
    evaluation_results: list[dict] = []
    complaints: list[dict] = []
    sla_history: list[dict] = []
    notifications: list[dict] = []
    monthly_states: list[dict] = []

    evaluation_index = 1
    notification_index = 1
    review_index = len(review_log) + 1

    grouped_criteria: dict[str, list[Criterion]] = {}
    for criterion in CRITERIA:
        grouped_criteria.setdefault(criterion.domain, []).append(criterion)

    domain_quality_bias = {
        "Delivery": 0.02,
        "Quality": 0.01,
        "Responsiveness": -0.02,
        "Compliance": 0.00,
        "Documentation": -0.01,
        "Communication": 0.00,
        "Reliability": 0.01,
    }

    for vendor in matured_vendors:
        vendor_id = vendor["vendor_id"]
        base_quality, drift = vendor_baseline(vendor)
        city = next(row["primary_site"] for row in capabilities if row["vendor_id"] == vendor_id)

        initial_eval_id = f"EVAL-{evaluation_index:05d}"
        evaluation_index += 1
        initial_date = datetime(2025, 3, 20) + timedelta(days=int(vendor_id[1:]))
        initial_version = "CV-2025H2"
        initial_score = round(clamp((base_quality + 0.02) * 100, 52, 95), 2)
        evaluations.append(
            {
                "evaluation_id": initial_eval_id,
                "vendor_id": vendor_id,
                "evaluation_period": "2025-03",
                "assessment_type": "initial",
                "criteria_version_id": initial_version,
                "evaluator_id": REVIEWERS[int(vendor_id[1:]) % len(REVIEWERS)][0],
                "evaluator_role": REVIEWERS[int(vendor_id[1:]) % len(REVIEWERS)][1],
                "submitted_at": iso_timestamp(initial_date),
                "published_at": iso_timestamp(initial_date + timedelta(days=1)),
                "status": "published",
                "manual_override_flag": "false",
                "manual_override_reason": "",
            }
        )
        evaluation_results.append(
            {
                "evaluation_id": initial_eval_id,
                "vendor_id": vendor_id,
                "evaluation_period": "2025-03",
                "assessment_type": "initial",
                "criteria_version_id": initial_version,
                "ahp_score": initial_score,
                "ahp_status": score_band(initial_score),
                "ml_target_name": "",
                "ml_prediction_label": "",
                "ml_probability": "",
                "ml_model_version": "",
                "recommendation": "Initial onboarding accepted",
                "decision_note": "Initial readiness review captured baseline capability before monthly KPI monitoring.",
                "explanation_top_features": "onboarding_profile_complete|document_set_uploaded|initial_capability_score",
            }
        )

        for period_index, period in enumerate(PERIODS):
            period_start = month_start(period)
            period_end = month_end(period)
            version_id = "CV-2025H2" if period < "2026-01" else "CV-2026Q1"
            quality = clamp(
                base_quality
                + (drift * period_index)
                + math.sin((period_index + 1) / 2.7) * 0.015
                + RNG.uniform(-0.03, 0.03),
                0.35,
                0.96,
            )

            complaint_count = max(0, int(round((1 - quality) * 6 + RNG.uniform(-0.6, 0.8))))
            severe_incident_count = max(0, complaint_count - 2) if quality < 0.58 else max(0, complaint_count - 3)
            late_response_rate = round(clamp((1 - quality) * 0.42 + RNG.uniform(0.0, 0.07), 0.01, 0.7), 4)
            approval_cycle_days = int(round(clamp(3 + (1 - quality) * 18 + RNG.uniform(-1.2, 2.4), 2, 22)))
            doc_rejection_count = max(0, int(round((1 - quality) * 3 + (0.5 if vendor["quality_band"] in {"watch", "risky"} else 0) + RNG.uniform(-0.5, 0.5))))
            doc_missing_days = int(round(clamp((1 - quality) * 26 + doc_rejection_count * 3 + RNG.uniform(-2, 4), 0, 40)))
            compliance_gap_count = max(0, int(round((1 - quality) * 4 + RNG.uniform(-0.5, 0.8))))
            evidence_ratio = round(clamp(0.58 + quality * 0.38 + RNG.uniform(-0.06, 0.05), 0.45, 0.99), 4)
            issue_recurrence_rate = round(clamp((complaint_count / 6) * 0.6 + RNG.uniform(0.0, 0.12), 0.0, 0.95), 4)
            on_time_rate = round(clamp(0.58 + quality * 0.36 + RNG.uniform(-0.05, 0.05), 0.5, 0.99), 4)
            completed_orders = 10 + (period_index % 4) + (int(vendor_id[1:]) % 3)
            delayed_orders = max(0, int(round(completed_orders * (1 - on_time_rate))))

            evaluation_id = f"EVAL-{evaluation_index:05d}"
            evaluation_index += 1
            submitted_at = datetime.combine(period_end, datetime.min.time()) + timedelta(hours=16)
            published_at = submitted_at + timedelta(days=2)

            evaluations.append(
                {
                    "evaluation_id": evaluation_id,
                    "vendor_id": vendor_id,
                    "evaluation_period": period,
                    "assessment_type": "monthly",
                    "criteria_version_id": version_id,
                    "evaluator_id": REVIEWERS[(period_index + int(vendor_id[1:])) % len(REVIEWERS)][0],
                    "evaluator_role": REVIEWERS[(period_index + int(vendor_id[1:])) % len(REVIEWERS)][1],
                    "submitted_at": iso_timestamp(submitted_at),
                    "published_at": iso_timestamp(published_at),
                    "status": "published",
                    "manual_override_flag": "false",
                    "manual_override_reason": "",
                }
            )

            weighted_sum = 0.0
            item_rows: list[dict] = []
            criteria_scores: dict[str, float] = {}
            for criterion in CRITERIA:
                domain_adjustment = domain_quality_bias[criterion.domain]
                raw_score = clamp(
                    (quality + domain_adjustment + RNG.uniform(-0.08, 0.08)) * 30,
                    8,
                    30,
                )
                poin = int(round(raw_score))
                evidence_flag = RNG.random() <= evidence_ratio
                follow_up = ""
                evidence_status = "attached"
                if poin < 16:
                    follow_up = "Corrective action required within 14 days."
                if not evidence_flag:
                    evidence_status = "missing"

                weight = criteria_weight_map[(version_id, criterion.code)]
                normalized_score = round(poin / 30.0, 4)
                weighted_score = round(normalized_score * weight, 6)
                weighted_sum += weighted_score
                criteria_scores[criterion.code] = poin
                item_rows.append(
                    {
                        "evaluation_id": evaluation_id,
                        "vendor_id": vendor_id,
                        "evaluation_period": period,
                        "assessment_type": "monthly",
                        "criteria_version_id": version_id,
                        "criteria_code": criterion.code,
                        "criteria_name": criterion.name,
                        "criteria_domain": criterion.domain,
                        "poin": poin,
                        "ada_bukti": str(evidence_flag).lower(),
                        "evidence_status": evidence_status,
                        "tindak_lanjut": follow_up,
                        "normalized_score": normalized_score,
                        "weighted_score": weighted_score,
                    }
                )

            evaluation_items.extend(item_rows)
            ahp_score = round(weighted_sum * 100, 2)
            risk_signal = (
                0.28 * late_response_rate
                + 0.18 * (complaint_count / 6)
                + 0.16 * (doc_missing_days / 40)
                + 0.16 * (compliance_gap_count / 4)
                + 0.12 * issue_recurrence_rate
                + 0.10 * (1 - evidence_ratio)
            )
            ml_probability_value = round(clamp(risk_signal + RNG.uniform(-0.04, 0.05), 0.05, 0.93), 4)
            current_status = latest_status(vendor_id, vendors)
            recommendation = recommendation_from_scores(ahp_score, ml_probability_value, current_status)
            top_features = [
                f"complaint_count_3m={complaint_count}",
                f"late_response_rate={late_response_rate}",
                f"evidence_completeness_ratio={evidence_ratio}",
            ]
            evaluation_results.append(
                {
                    "evaluation_id": evaluation_id,
                    "vendor_id": vendor_id,
                    "evaluation_period": period,
                    "assessment_type": "monthly",
                    "criteria_version_id": version_id,
                    "ahp_score": ahp_score,
                    "ahp_status": score_band(ahp_score),
                    "ml_target_name": "hold_next_period",
                    "ml_prediction_label": ml_label(ml_probability_value),
                    "ml_probability": ml_probability_value,
                    "ml_model_version": "xgb_hold_next_period_v1",
                    "recommendation": recommendation,
                    "decision_note": "AHP remains the business score while ML highlights forward-looking risk.",
                    "explanation_top_features": "|".join(top_features),
                }
            )
            complaints.append(
                {
                    "vendor_id": vendor_id,
                    "evaluation_period": period,
                    "complaint_count": complaint_count,
                    "severe_incident_count": severe_incident_count,
                    "issue_recurrence_rate": issue_recurrence_rate,
                    "avg_resolution_days": round(clamp(1.5 + complaint_count * 0.8 + RNG.uniform(-0.4, 1.2), 1.0, 8.0), 2),
                    "top_issue_category": "delay" if complaint_count >= 3 else "documentation",
                }
            )
            sla_history.append(
                {
                    "vendor_id": vendor_id,
                    "evaluation_period": period,
                    "on_time_rate": on_time_rate,
                    "late_response_rate": late_response_rate,
                    "approval_cycle_days": approval_cycle_days,
                    "completed_orders": completed_orders,
                    "delayed_orders": delayed_orders,
                    "below_sla_flag": str(on_time_rate < 0.78 or late_response_rate > 0.25).lower(),
                    "site_served_city": city,
                }
            )
            notifications.append(
                {
                    "notification_id": f"NTF-{notification_index:05d}",
                    "vendor_id": vendor_id,
                    "notification_type": "evaluation_published",
                    "title": f"Evaluation result published for {period}",
                    "body": f"AHP score {ahp_score} and ML risk {ml_label(ml_probability_value)} are available for review.",
                    "status": "delivered",
                    "created_at": iso_timestamp(published_at),
                    "related_evaluation_id": evaluation_id,
                }
            )
            notification_index += 1

            if doc_rejection_count > 0:
                notifications.append(
                    {
                        "notification_id": f"NTF-{notification_index:05d}",
                        "vendor_id": vendor_id,
                        "notification_type": "document_follow_up",
                        "title": "Document follow-up required",
                        "body": f"{doc_rejection_count} document issue(s) detected in period {period}.",
                        "status": "delivered",
                        "created_at": iso_timestamp(submitted_at + timedelta(hours=6)),
                        "related_evaluation_id": evaluation_id,
                    }
                )
                notification_index += 1

            review_log.append(
                {
                    "review_id": f"RVW-{review_index:05d}",
                    "vendor_id": vendor_id,
                    "entity_type": "evaluation",
                    "entity_id": evaluation_id,
                    "related_document_type": "",
                    "action": "published",
                    "from_status": "draft",
                    "to_status": "published",
                    "reviewer_id": REVIEWERS[(period_index + 1) % len(REVIEWERS)][0],
                    "reviewer_role": REVIEWERS[(period_index + 1) % len(REVIEWERS)][1],
                    "review_note": "Evaluation reviewed and published with evidence summary.",
                    "reject_reason": "",
                    "created_at": iso_timestamp(published_at),
                }
            )
            review_index += 1

            monthly_states.append(
                {
                    "vendor_id": vendor_id,
                    "evaluation_period": period,
                    "ahp_score": ahp_score,
                    "complaint_count": complaint_count,
                    "severe_incident_count": severe_incident_count,
                    "late_response_rate": late_response_rate,
                    "approval_cycle_days": approval_cycle_days,
                    "doc_rejection_count": doc_rejection_count,
                    "doc_missing_days": doc_missing_days,
                    "compliance_gap_count": compliance_gap_count,
                    "site_count_served": site_counts[vendor_id],
                    "evaluation_volatility_proxy": abs(quality - base_quality),
                    "evidence_completeness_ratio": evidence_ratio,
                    "issue_recurrence_rate": issue_recurrence_rate,
                    "below_sla_flag": 1 if on_time_rate < 0.78 or late_response_rate > 0.25 else 0,
                    "ml_probability": ml_probability_value,
                }
            )

    feature_rows: list[dict] = []
    outcome_rows: list[dict] = []
    ranking_rows: list[dict] = []
    analytics_rows: list[dict] = []

    states_by_vendor: dict[str, list[dict]] = {}
    for state in monthly_states:
        states_by_vendor.setdefault(state["vendor_id"], []).append(state)
    for vendor_states in states_by_vendor.values():
        vendor_states.sort(key=lambda row: row["evaluation_period"])

    for vendor_id, vendor_states in states_by_vendor.items():
        for index in range(2, len(vendor_states) - 1):
            current = vendor_states[index]
            history = vendor_states[index - 2 : index + 1]
            next_state = vendor_states[index + 1]
            avg_score_3m = round(sum(item["ahp_score"] for item in history) / 3, 2)
            score_trend_3m = round(history[-1]["ahp_score"] - history[0]["ahp_score"], 2)
            doc_rejection_count_3m = sum(item["doc_rejection_count"] for item in history)
            complaint_count_3m = sum(item["complaint_count"] for item in history)
            volatility = round(
                math.sqrt(
                    sum((item["ahp_score"] - avg_score_3m) ** 2 for item in history) / len(history)
                ),
                4,
            )
            feature_rows.append(
                {
                    "vendor_id": vendor_id,
                    "period_end": current["evaluation_period"],
                    "avg_score_3m": avg_score_3m,
                    "score_trend_3m": score_trend_3m,
                    "doc_rejection_count_3m": doc_rejection_count_3m,
                    "doc_missing_days": current["doc_missing_days"],
                    "approval_cycle_days": current["approval_cycle_days"],
                    "complaint_count_3m": complaint_count_3m,
                    "issue_recurrence_rate": current["issue_recurrence_rate"],
                    "late_response_rate": current["late_response_rate"],
                    "compliance_gap_count": current["compliance_gap_count"],
                    "site_count_served": current["site_count_served"],
                    "evaluation_volatility": volatility,
                    "evidence_completeness_ratio": current["evidence_completeness_ratio"],
                }
            )
            outcome_rows.append(
                {
                    "vendor_id": vendor_id,
                    "period_end": current["evaluation_period"],
                    "hold_next_period": int(next_state["ml_probability"] >= 0.55 or next_state["ahp_score"] < 70),
                    "rejected_next_period": int(next_state["ahp_score"] < 55 and next_state["doc_rejection_count"] >= 2),
                    "renewed_contract": int(next_state["ahp_score"] >= 78 and next_state["ml_probability"] < 0.45),
                    "high_incident_vendor": int(next_state["severe_incident_count"] >= 2),
                    "below_sla_next_period": int(next_state["below_sla_flag"]),
                }
            )

    latest_period = PERIODS[-1]
    latest_results = [row for row in evaluation_results if row["evaluation_period"] == latest_period]
    latest_results.sort(key=lambda row: float(row["ahp_score"]), reverse=True)
    for rank, row in enumerate(latest_results, start=1):
        if latest_status(row["vendor_id"], vendors) == "pending":
            continue
        ranking_rows.append(
            {
                "ranking": rank,
                "evaluation_period": latest_period,
                "vendor_id": row["vendor_id"],
                "ahp_score": row["ahp_score"],
                "ahp_status": row["ahp_status"],
                "ml_prediction_label": row["ml_prediction_label"],
                "ml_probability": row["ml_probability"],
                "recommendation": row["recommendation"],
                "current_vendor_status": latest_status(row["vendor_id"], vendors),
            }
        )

    for period in PERIODS:
        period_results = [row for row in evaluation_results if row["evaluation_period"] == period]
        period_complaints = [row for row in complaints if row["evaluation_period"] == period]
        high_risk_count = sum(1 for row in period_results if row["ml_prediction_label"] == "high_risk")
        hold_count = sum(1 for row in period_results if "Hold" in row["recommendation"])
        analytics_rows.append(
            {
                "evaluation_period": period,
                "vendors_evaluated": len(period_results),
                "average_ahp_score": round(sum(float(row["ahp_score"]) for row in period_results) / len(period_results), 2),
                "high_risk_vendor_count": high_risk_count,
                "hold_recommendation_count": hold_count,
                "total_complaint_count": sum(int(row["complaint_count"]) for row in period_complaints),
                "average_late_response_rate": round(
                    sum(float(row["late_response_rate"]) for row in sla_history if row["evaluation_period"] == period)
                    / len(period_results),
                    4,
                ),
            }
        )

    return (
        evaluations,
        evaluation_items,
        evaluation_results,
        complaints,
        sla_history,
        notifications,
        feature_rows,
        outcome_rows,
        ranking_rows,
        analytics_rows,
    )


def enrich_vendors(vendors: list[dict], evaluation_results: list[dict]) -> list[dict]:
    latest_by_vendor: dict[str, dict] = {}
    for row in evaluation_results:
        vendor_id = row["vendor_id"]
        if row["assessment_type"] != "monthly":
            continue
        if vendor_id not in latest_by_vendor or row["evaluation_period"] > latest_by_vendor[vendor_id]["evaluation_period"]:
            latest_by_vendor[vendor_id] = row

    enriched: list[dict] = []
    for vendor in vendors:
        latest = latest_by_vendor.get(vendor["vendor_id"])
        has_result = bool(latest)
        journey = latest_journey_step(
            vendor["status"],
            vendor["profile_complete"] == "true",
            vendor["required_documents_uploaded"] == "true",
            vendor["documents_approved"] == "true",
            has_result,
        )
        enriched.append(
            {
                **vendor,
                "current_journey_step": journey,
                "latest_evaluation_period": latest["evaluation_period"] if latest else "",
                "latest_ahp_score": latest["ahp_score"] if latest else "",
                "latest_ml_prediction_label": latest["ml_prediction_label"] if latest else "",
                "latest_ml_probability": latest["ml_probability"] if latest else "",
                "status_hub_message": {
                    "profile": "Vendor still needs to complete company profile before document review.",
                    "documents": "Vendor should upload or replace required documents.",
                    "review": "Vendor is waiting reviewer action or resubmission outcome.",
                    "evaluation": "Vendor is approved and waiting procurement evaluation.",
                    "result": "Vendor can view the latest evaluation result and recommendation.",
                }[journey],
            }
        )
    return enriched


def write_readme() -> None:
    readme = OUTPUT_DIR / "README.md"
    readme.write_text(
        "\n".join(
            [
                "# Vendor Module Roadmap Dummy Bundle",
                "",
                "This bundle is generated by `backend/scripts/generate_vendor_module_roadmap_dummy.py`.",
                "",
                "Files:",
                "- `vendors.csv`: vendor source of truth with current journey state and latest evaluation snapshot.",
                "- `vendor_capabilities.csv`: capability data for profile step and analytics filters.",
                "- `vendor_documents.csv`: document lifecycle with expiry, reject reason, and resubmission count.",
                "- `vendor_review_log.csv`: audit trail for profile, document, and evaluation review actions.",
                "- `evaluation_criteria_versions.csv`: AHP criteria version metadata and consistency ratio.",
                "- `evaluation_criteria.csv`: versioned criteria weights for CL01-CL30.",
                "- `ahp_pairwise_matrix.csv`: pairwise comparisons per criteria version.",
                "- `vendor_evaluations.csv`: evaluation headers linked to vendor, period, evaluator, and criteria version.",
                "- `vendor_evaluation_items.csv`: detailed KPI evidence rows per evaluation item.",
                "- `vendor_evaluation_results.csv`: separated AHP score, ML prediction, probability, recommendation, and note.",
                "- `vendor_complaints.csv`: raw complaint and incident aggregates per vendor-period.",
                "- `vendor_sla_history.csv`: SLA and response history per vendor-period.",
                "- `vendor_notifications.csv`: API-ready notification feed examples.",
                "- `vendor_feature_table.csv`: model-ready feature rows using period-based aggregation.",
                "- `vendor_outcomes.csv`: next-period labels for supervised learning.",
                "- `vendor_ranking_snapshot.csv`: latest ranking snapshot for procurement pages.",
                "- `procurement_analytics_monthly.csv`: monthly procurement analytics derived from real-looking rows.",
                "- `model_registry.csv`: champion and challenger model registry examples.",
                "- `manifest.json`: generation summary and row counts.",
                "",
                "Regenerate the bundle by running:",
                "",
                "```bash",
                "python backend/scripts/generate_vendor_module_roadmap_dummy.py",
                "```",
            ]
        ),
        encoding="utf-8",
    )


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    vendors, capabilities = build_vendor_catalog()
    documents, review_log = build_documents(vendors)
    versions, criteria_rows, pairwise_rows = build_criteria_tables()
    (
        evaluations,
        evaluation_items,
        evaluation_results,
        complaints,
        sla_history,
        notifications,
        feature_rows,
        outcome_rows,
        ranking_rows,
        analytics_rows,
    ) = build_performance_tables(vendors, capabilities, criteria_rows, review_log)
    vendors = enrich_vendors(vendors, evaluation_results)

    datasets = {
        "vendors.csv": vendors,
        "vendor_capabilities.csv": capabilities,
        "vendor_documents.csv": documents,
        "vendor_review_log.csv": review_log,
        "evaluation_criteria_versions.csv": versions,
        "evaluation_criteria.csv": criteria_rows,
        "ahp_pairwise_matrix.csv": pairwise_rows,
        "vendor_evaluations.csv": evaluations,
        "vendor_evaluation_items.csv": evaluation_items,
        "vendor_evaluation_results.csv": evaluation_results,
        "vendor_complaints.csv": complaints,
        "vendor_sla_history.csv": sla_history,
        "vendor_notifications.csv": notifications,
        "vendor_feature_table.csv": feature_rows,
        "vendor_outcomes.csv": outcome_rows,
        "vendor_ranking_snapshot.csv": ranking_rows,
        "procurement_analytics_monthly.csv": analytics_rows,
        "model_registry.csv": MODEL_REGISTRY,
    }

    manifest = {
        "generated_at": iso_timestamp(datetime.utcnow()),
        "seed": SEED,
        "output_dir": str(OUTPUT_DIR),
        "files": [],
    }

    for file_name, rows in datasets.items():
        file_path = OUTPUT_DIR / file_name
        writer(file_path, rows)
        manifest["files"].append({"file": file_name, "rows": len(rows)})

    write_readme()
    (OUTPUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()

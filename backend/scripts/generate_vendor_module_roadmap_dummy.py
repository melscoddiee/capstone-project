from __future__ import annotations

import csv
import json
import math
import os
import random
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "fixtures" / "vendor_module_roadmap_dummy"
SEED = 20260510
RNG = random.Random(SEED)
SELECTION_VENDOR_COUNT = 1000

# ─── Hybrid mode (opt-in) ──────────────────────────────────────────────────────
# When enabled, vendor identities are sourced from the real cleaned dataset
# (vendors_real.csv) and capability patterns are sampled from the Tier 1 anchor
# distribution (tier1_distribution_summary.json) instead of being generated from
# scratch. Scores and outcomes remain synthetic because real performance data is
# not yet available. Disable by leaving the env var unset to fall back to the
# original generator behaviour.
USE_HYBRID = os.getenv("USE_HYBRID_GENERATOR", "false").strip().lower() in {"1", "true", "yes"}
# HYBRID_SOURCE picks which real-data file backs the hybrid identities:
#   "excel" -> anonymized Excel client data (vendors_real.csv, ~1163 rows)
#   "dlh"   -> DLH Jakarta licensed vendors (dlh_vendor_enriched.csv, 65 rows)
HYBRID_SOURCE = os.getenv("HYBRID_SOURCE", "excel").strip().lower()
REAL_DATA_DIR = ROOT / "fixtures" / "vendor_real"
REAL_IDENTITIES_PATH = REAL_DATA_DIR / "vendors_real.csv"
DLH_VENDORS_PATH = REAL_DATA_DIR / "dlh_vendor_enriched.csv"
TIER1_DISTRIBUTION_PATH = REAL_DATA_DIR / "tier1_distribution_summary.json"


def _normalize_dlh_row(row: dict, fallback_index: int) -> dict:
    # Convert DLH enriched schema into the {vendor_code, city, ...} shape the
    # main loop expects. The original company name becomes vendor_code so the
    # dataset stays verifiable against the public UPST DLH registry.
    import re as _re
    name = (row.get("vendor_name") or "").strip()
    code_safe = _re.sub(r"[^A-Za-z0-9]+", "_", name).strip("_")[:48]
    vendor_code = code_safe or f"DLH-{fallback_index:04d}"
    coverage = [part.strip() for part in (row.get("coverage_areas") or "").split("|") if part.strip()]
    city = coverage[0].title() if coverage else "Jakarta"
    return {
        "vendor_code": vendor_code,
        "display_name": name,
        "city": city,
        "tier": (row.get("tier") or "low").strip(),
        "has_dlh_permit": (row.get("has_dlh_permit") or "").strip().lower() == "true",
    }


def _load_real_identities() -> list[dict]:
    if HYBRID_SOURCE == "dlh":
        if not DLH_VENDORS_PATH.exists():
            return []
        with DLH_VENDORS_PATH.open(newline="", encoding="utf-8") as fh:
            raw = list(csv.DictReader(fh))
        return [_normalize_dlh_row(row, idx + 1) for idx, row in enumerate(raw)]

    if not REAL_IDENTITIES_PATH.exists():
        return []
    with REAL_IDENTITIES_PATH.open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _load_tier1_distribution() -> dict:
    if not TIER1_DISTRIBUTION_PATH.exists():
        return {}
    return json.loads(TIER1_DISTRIBUTION_PATH.read_text(encoding="utf-8"))


REAL_IDENTITIES: list[dict] = _load_real_identities() if USE_HYBRID else []
TIER1_DISTRIBUTION: dict = _load_tier1_distribution() if USE_HYBRID else {}

if USE_HYBRID and (not REAL_IDENTITIES or not TIER1_DISTRIBUTION):
    # Hybrid was requested but inputs are missing — bail rather than silently
    # producing a half-real dataset that would be impossible to defend.
    raise RuntimeError(
        "Hybrid generator requested but real-data inputs are missing. "
        f"Source={HYBRID_SOURCE!r} — expected "
        f"{(DLH_VENDORS_PATH if HYBRID_SOURCE == 'dlh' else REAL_IDENTITIES_PATH)} "
        f"and {TIER1_DISTRIBUTION_PATH}. "
        "Run fetch_dlh_data.py + enrich_dlh_vendor_data.py (for dlh) or "
        "extract_tier1_anchor.py + clean_real_vendor_data.py (for excel) first."
    )


# Map Tier 1 service-type labels to the generator's internal service types so
# that the anchor distribution can drive realistic service-mix sampling.
HYBRID_SERVICE_TYPE_MAP = {
    "Trading": "Last mile collection",
    "RWM": "Municipal waste hauling",
    "Trading & RWM": "MRF to landfill transfer",
}

# Anchor capability key → generator's vehicle_type label
HYBRID_CAPABILITY_TO_VEHICLE = {
    "capability_pickup": "Pickup Truck",
    "capability_cde": "Box Truck",
    "capability_cdd": "Box Truck",
    "capability_fuso": "Container Truck",
    "capability_tronton": "Container Truck",
    "capability_dumptruck": "Dump Truck",
}
SELECTION_REQUIRED_DOCUMENTS = ("NIB_OSS", "NPWP", "COMPANY_PROFILE", "LOGISTICS_CAPABILITY")
SELECTION_CONDITIONAL_DOCUMENTS = ("OPERATIONAL_TRANSPORT_DOCS",)
SELECTION_OPTIONAL_DOCUMENTS = ("PROJECT_REFERENCE", "CERTIFICATION")
SELECTION_CRITERIA_WEIGHTS = {
    "legal_compliance_score": 0.25,
    "logistics_capability_score": 0.25,
    "cost_competitiveness_score": 0.20,
    "service_fit_score": 0.15,
    "experience_reference_score": 0.10,
    "responsiveness_score": 0.05,
}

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
        "Delivery Execution": 0.24,
        "Service Handling Quality": 0.18,
        "Operations Response": 0.12,
        "Safety and Transport Compliance": 0.18,
        "Shipping Document Readiness": 0.10,
        "Operational Coordination": 0.08,
        "Fleet and Capacity Reliability": 0.10,
    },
    "CV-2026Q1": {
        "Delivery Execution": 0.22,
        "Service Handling Quality": 0.17,
        "Operations Response": 0.11,
        "Safety and Transport Compliance": 0.22,
        "Shipping Document Readiness": 0.10,
        "Operational Coordination": 0.07,
        "Fleet and Capacity Reliability": 0.11,
    },
}


@dataclass(frozen=True)
class Criterion:
    code: str
    name: str
    domain: str


CRITERIA = [
    Criterion("CL01", "Delivery Execution - On-Time Delivery", "Delivery Execution"),
    Criterion("CL02", "Delivery Execution - Route Lead Time Accuracy", "Delivery Execution"),
    Criterion("CL03", "Delivery Execution - Urgent Dispatch Handling", "Delivery Execution"),
    Criterion("CL04", "Delivery Execution - Shipment Completeness", "Delivery Execution"),
    Criterion("CL05", "Delivery Execution - Shipment Condition on Arrival", "Delivery Execution"),
    Criterion("CL06", "Service Handling Quality - Load Handling Accuracy", "Service Handling Quality"),
    Criterion("CL07", "Service Handling Quality - Damage and Defect Control", "Service Handling Quality"),
    Criterion("CL08", "Service Handling Quality - Packaging and Securing Standard", "Service Handling Quality"),
    Criterion("CL09", "Service Handling Quality - Service Consistency", "Service Handling Quality"),
    Criterion("CL10", "Service Handling Quality - Corrective Action Quality", "Service Handling Quality"),
    Criterion("CL11", "Operations Response - Dispatch Response Time", "Operations Response"),
    Criterion("CL12", "Operations Response - Incident Handling Speed", "Operations Response"),
    Criterion("CL13", "Operations Response - Resolution Effectiveness", "Operations Response"),
    Criterion("CL14", "Operations Response - Flexibility to Route Changes", "Operations Response"),
    Criterion("CL15", "Safety and Transport Compliance - SLA and Contract Adherence", "Safety and Transport Compliance"),
    Criterion("CL16", "Safety and Transport Compliance - Safety Procedure Compliance", "Safety and Transport Compliance"),
    Criterion("CL17", "Safety and Transport Compliance - Fleet Permit and Legal Validity", "Safety and Transport Compliance"),
    Criterion("CL18", "Safety and Transport Compliance - Policy and Site Rule Alignment", "Safety and Transport Compliance"),
    Criterion("CL19", "Shipping Document Readiness - Billing Document Accuracy", "Shipping Document Readiness"),
    Criterion("CL20", "Shipping Document Readiness - Service Order Alignment", "Shipping Document Readiness"),
    Criterion("CL21", "Shipping Document Readiness - Delivery Document Completeness", "Shipping Document Readiness"),
    Criterion("CL22", "Shipping Document Readiness - Supporting Record Availability", "Shipping Document Readiness"),
    Criterion("CL23", "Operational Coordination - Communication Clarity", "Operational Coordination"),
    Criterion("CL24", "Operational Coordination - Proactive Status Updates", "Operational Coordination"),
    Criterion("CL25", "Operational Coordination - Follow-Through on Actions", "Operational Coordination"),
    Criterion("CL26", "Operational Coordination - Dispatcher and Site Coordination", "Operational Coordination"),
    Criterion("CL27", "Fleet and Capacity Reliability - Service Continuity", "Fleet and Capacity Reliability"),
    Criterion("CL28", "Fleet and Capacity Reliability - Fleet Capacity Readiness", "Fleet and Capacity Reliability"),
    Criterion("CL29", "Fleet and Capacity Reliability - Rate Consistency", "Fleet and Capacity Reliability"),
    Criterion("CL30", "Fleet and Capacity Reliability - Overall Logistics Reliability", "Fleet and Capacity Reliability"),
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


def _price_band_for(service_type: str, vehicle_type: str) -> tuple[int, int]:
    if "Container" in vehicle_type or "Container" in service_type:
        return 1_800_000, 3_400_000
    if "Truck" in vehicle_type and "Industrial" in service_type:
        return 1_200_000, 2_400_000
    if "Motorcycle" in vehicle_type or "Last Mile" in service_type:
        return 150_000, 550_000
    if "Van" in vehicle_type:
        return 350_000, 950_000
    return 500_000, 1_600_000


def _document_status_from_strength(strength: float, required: bool = True) -> str:
    roll = RNG.random()
    if required:
        if strength >= 0.82:
            return "verified" if roll >= 0.08 else "pending"
        if strength >= 0.68:
            if roll < 0.15:
                return "missing"
            return "verified" if roll >= 0.45 else "pending"
        if strength >= 0.54:
            if roll < 0.28:
                return "missing"
            return "pending" if roll < 0.82 else "verified"
        return "missing" if roll < 0.65 else "pending"

    if strength >= 0.78:
        return "available" if roll >= 0.10 else "not_available"
    if strength >= 0.60:
        return "available" if roll >= 0.28 else "not_available"
    return "not_available"


def _response_score_from_hours(response_hours: float) -> float:
    if response_hours <= 4:
        return round(clamp(90 + RNG.uniform(-4, 5), 80, 98), 2)
    if response_hours <= 8:
        return round(clamp(82 + RNG.uniform(-6, 5), 72, 92), 2)
    if response_hours <= 24:
        return round(clamp(72 + RNG.uniform(-8, 5), 60, 85), 2)
    return round(clamp(56 + RNG.uniform(-10, 8), 40, 72), 2)


def _cost_score_from_quote(mid_price: float, benchmark_price: float) -> float:
    ratio = mid_price / benchmark_price if benchmark_price else 1.0
    if 0.92 <= ratio <= 1.05:
        base = 90
    elif 0.85 <= ratio < 0.92 or 1.05 < ratio <= 1.15:
        base = 80
    elif 0.78 <= ratio < 0.85 or 1.15 < ratio <= 1.30:
        base = 68
    else:
        base = 54
    if ratio < 0.72:
        base -= 8
    return round(clamp(base + RNG.uniform(-4, 4), 40, 96), 2)


def _risk_label(probability: float) -> str:
    if probability >= 0.67:
        return "high"
    if probability >= 0.45:
        return "medium"
    return "low"


def _selection_recommendation(qualification_status: str, ahp_score: float, risk_probability: float) -> str:
    if qualification_status == "not_qualified":
        return "Not recommended"
    if ahp_score >= 82 and risk_probability < 0.40:
        return "Preferred"
    if ahp_score >= 70 and risk_probability < 0.67:
        return "Consider with caution"
    return "Not recommended"


# ─── Hybrid sampling helpers (no-op when USE_HYBRID is False) ─────────────────

def _sample_from_proportions(proportions: dict[str, float]) -> str:
    """Categorical sample from {label: probability}. RNG is the shared seeded generator."""
    if not proportions:
        return ""
    labels = list(proportions.keys())
    weights = [max(0.0, float(proportions[label])) for label in labels]
    return RNG.choices(labels, weights=weights, k=1)[0] if any(weights) else labels[0]


def _sample_anchor_service_type() -> str:
    """Pick a Tier 1 service-type label (Trading / RWM / Trading & RWM)."""
    return _sample_from_proportions(TIER1_DISTRIBUTION.get("service_type_distribution", {}))


def _sample_anchor_capabilities(anchor_service: str) -> dict[str, bool]:
    """Per-capability Bernoulli sample using the conditional distribution from
    Tier 1 (capability_by_service_type). Falls back to the marginal if the
    service-type bucket is missing."""
    by_service = TIER1_DISTRIBUTION.get("capability_by_service_type", {})
    distribution = by_service.get(anchor_service) or TIER1_DISTRIBUTION.get("capability_marginal", {})
    return {key: RNG.random() < float(probability) for key, probability in distribution.items()}


def _capability_strength_from_anchor(capabilities: dict[str, bool]) -> float:
    """Translate sampled capability flags into a [0,1] strength used downstream
    by the rest of the generator. More vehicle types present → higher strength,
    weighted slightly toward heavy-duty types (Tronton, Fuso, Dumptruck)."""
    weights = {
        "capability_pickup": 0.5,
        "capability_cde": 0.7,
        "capability_cdd": 1.0,
        "capability_fuso": 1.1,
        "capability_tronton": 1.2,
        "capability_dumptruck": 0.9,
        "capability_other_vehicle": 0.4,
    }
    numerator = sum(weights[key] for key, present in capabilities.items() if present and key in weights)
    denominator = sum(weights.values())
    raw = numerator / denominator if denominator else 0.0
    # Soft floor so vendors with no flagged capability still produce a usable score band.
    return clamp(0.35 + raw * 0.65, 0.35, 0.99)


def build_initial_selection_tables(total_vendors: int = SELECTION_VENDOR_COUNT) -> tuple[list[dict], list[dict]]:
    # Tracks vendor IDs already emitted so we can disambiguate collisions when
    # two real-data rows sanitize to the same identifier (e.g. similar company
    # names). Synthetic IDs are inherently unique so they never collide.
    global _SEEN_VENDOR_IDS
    _SEEN_VENDOR_IDS = set()
    cities = [
        "Jakarta",
        "Bekasi",
        "Bogor",
        "Bandung",
        "Semarang",
        "Surabaya",
        "Sidoarjo",
        "Denpasar",
        "Badung",
        "Medan",
    ]
    service_types = [
        "Municipal waste hauling",
        "Industrial waste transport",
        "Last mile collection",
        "MRF to landfill transfer",
        "Fleet standby support",
        "Container relocation",
    ]
    vehicle_types = [
        "Pickup Truck",
        "Box Truck",
        "Container Truck",
        "Dump Truck",
        "Van",
        "Motorcycle Courier",
    ]
    pricing_models = [
        "Per trip",
        "Per route",
        "Per ton",
        "Per vehicle / day",
    ]
    business_types = [
        "Waste Logistics Partner",
        "Transport and Hauling Vendor",
        "Industrial Logistics Vendor",
        "Fleet Support Provider",
    ]
    payment_terms = [14, 21, 30, 45]
    capacity_options = ["< 1 ton", "1-3 tons", "3-5 tons", "5-10 tons", "> 10 tons"]
    service_area_templates = [
        "Bali and surrounding regencies",
        "Bekasi - Bogor corridor",
        "Jakarta metropolitan area",
        "East Java industrial zone",
        "West Java waste collection belt",
        "Multi-site national coverage",
    ]

    master_rows: list[dict] = []
    assessment_rows: list[dict] = []
    historical_2024_count = int(total_vendors * 0.25)
    historical_2025_count = int(total_vendors * 0.60)
    january_2026_count = total_vendors - historical_2024_count - historical_2025_count

    for index in range(1, total_vendors + 1):
        # ── Identity & capability: hybrid mode draws from real data + anchor distribution ──
        real_row = REAL_IDENTITIES[index - 1] if (USE_HYBRID and index - 1 < len(REAL_IDENTITIES)) else None
        if USE_HYBRID:
            # Identity: real when available, synthetic otherwise. Dedupe synthetic
            # vs real collisions by appending the row index when needed.
            if real_row:
                base_id = real_row.get("vendor_code") or f"SELV-{index:04d}"
                vendor_id = base_id if base_id not in _SEEN_VENDOR_IDS else f"{base_id}-{index:04d}"
                city = real_row.get("city") or cities[(index - 1) % len(cities)]
            else:
                vendor_id = f"SELV-{index:04d}"
                city = cities[(index - 1) % len(cities)]
            _SEEN_VENDOR_IDS.add(vendor_id)
            # Service & capability sampling runs for every vendor in hybrid mode so
            # synthetic rows still follow the anchor distribution rather than a
            # uniform round-robin.
            anchor_service = _sample_anchor_service_type()
            service_type = HYBRID_SERVICE_TYPE_MAP.get(anchor_service, service_types[(index - 1) % len(service_types)])
            anchor_caps = _sample_anchor_capabilities(anchor_service)
            present_caps = [key for key, present in anchor_caps.items() if present]
            if present_caps:
                primary_cap = RNG.choice(present_caps)
                vehicle_type = HYBRID_CAPABILITY_TO_VEHICLE.get(primary_cap, vehicle_types[(index - 1) % len(vehicle_types)])
            else:
                vehicle_type = vehicle_types[(index - 1) % len(vehicle_types)]
        else:
            vendor_id = f"SELV-{index:04d}"
            city = cities[(index - 1) % len(cities)]
            service_type = service_types[(index - 1) % len(service_types)]
            vehicle_type = vehicle_types[(index - 1) % len(vehicle_types)]
            anchor_caps = None

        pricing_model = pricing_models[(index - 1) % len(pricing_models)]
        business_type = business_types[(index - 1) % len(business_types)]
        if index <= historical_2024_count:
            created_at = datetime(2024, 1, 1) + timedelta(days=(index - 1) % 366)
            submission_period = "2024"
        elif index <= historical_2024_count + historical_2025_count:
            offset = index - historical_2024_count - 1
            created_at = datetime(2025, 1, 1) + timedelta(days=offset % 365)
            submission_period = "2025"
        else:
            offset = index - historical_2024_count - historical_2025_count - 1
            created_at = datetime(2026, 1, 1) + timedelta(days=offset % max(january_2026_count, 1))
            submission_period = "2026-01"
        quote_valid_until = created_at.date() + timedelta(days=30 + (index % 45))

        # In hybrid mode, capability strength is derived from the anchor-sampled
        # vehicle profile so that downstream logistics scores follow real patterns.
        if USE_HYBRID and anchor_caps is not None:
            anchor_capability_strength = _capability_strength_from_anchor(anchor_caps)
            base_strength = clamp(anchor_capability_strength + RNG.uniform(-0.05, 0.05), 0.35, 0.97)
        else:
            base_strength = clamp(RNG.betavariate(2.8, 1.7), 0.35, 0.97)

        legal_strength = clamp(base_strength + RNG.uniform(-0.08, 0.08), 0.25, 0.99)
        if USE_HYBRID and anchor_caps is not None:
            # Anchor-derived capability strength replaces the noisy strength
            capability_strength = clamp(anchor_capability_strength + RNG.uniform(-0.06, 0.06), 0.25, 0.99)
        else:
            capability_strength = clamp(base_strength + RNG.uniform(-0.10, 0.10), 0.25, 0.99)
        fit_strength = clamp(base_strength + RNG.uniform(-0.10, 0.12), 0.20, 0.99)
        experience_strength = clamp(base_strength + RNG.uniform(-0.15, 0.08), 0.15, 0.99)
        responsiveness_strength = clamp(base_strength + RNG.uniform(-0.12, 0.12), 0.20, 0.99)

        nib_status = _document_status_from_strength(legal_strength, required=True)
        npwp_status = _document_status_from_strength(legal_strength, required=True)
        company_profile_status = _document_status_from_strength(legal_strength + 0.03, required=True)
        logistics_capability_status = _document_status_from_strength(capability_strength, required=True)
        transport_docs_status = _document_status_from_strength(capability_strength, required=False)
        project_reference_status = _document_status_from_strength(experience_strength, required=False)
        certification_status = _document_status_from_strength(experience_strength - 0.04, required=False)

        required_statuses = [
            nib_status,
            npwp_status,
            company_profile_status,
            logistics_capability_status,
        ]
        required_verified_count = sum(1 for status in required_statuses if status == "verified")
        required_uploaded_count = sum(1 for status in required_statuses if status != "missing")

        fleet_count = max(1, int(round(2 + capability_strength * 14 + RNG.uniform(-2, 2))))
        coverage_city_count = max(1, int(round(1 + fit_strength * 6 + RNG.uniform(-1, 1))))
        backup_unit_available = "true" if capability_strength >= 0.62 and RNG.random() > 0.18 else "false"
        years_in_operation = max(0, int(round(experience_strength * 11 + RNG.uniform(-1, 2))))
        reference_project_count = max(0, int(round(experience_strength * 9 + RNG.uniform(-1, 2))))
        response_sla_hours = round(clamp((1.25 - responsiveness_strength) * 26 + RNG.uniform(1, 8), 2, 48), 1)

        min_price, max_price = _price_band_for(service_type, vehicle_type)
        benchmark_price = (min_price + max_price) / 2
        quote_factor = clamp(1.18 - (base_strength * 0.32) + RNG.uniform(-0.12, 0.14), 0.68, 1.48)
        quote_mid_price = int(round(benchmark_price * quote_factor, -3))
        quote_spread = max(50_000, int(round(quote_mid_price * RNG.uniform(0.08, 0.18), -3)))
        price_range_min = max(75_000, quote_mid_price - quote_spread)
        price_range_max = quote_mid_price + quote_spread

        legal_score = round(
            clamp(
                (required_verified_count / len(SELECTION_REQUIRED_DOCUMENTS)) * 78
                + (12 if transport_docs_status == "available" else 0)
                + RNG.uniform(-6, 6),
                35,
                98,
            ),
            2,
        )
        logistics_capability_score = round(
            clamp(
                42
                + capability_strength * 34
                + min(fleet_count, 12) * 1.3
                + coverage_city_count * 2.2
                + (6 if backup_unit_available == "true" else 0)
                + RNG.uniform(-6, 6),
                40,
                97,
            ),
            2,
        )
        cost_competitiveness_score = _cost_score_from_quote((price_range_min + price_range_max) / 2, benchmark_price)
        service_fit_score = round(
            clamp(
                48
                + fit_strength * 34
                + coverage_city_count * 1.6
                + (4 if "waste" in service_type.lower() else 0)
                + RNG.uniform(-6, 6),
                40,
                96,
            ),
            2,
        )
        experience_reference_score = round(
            clamp(
                40
                + years_in_operation * 3.5
                + reference_project_count * 2.3
                + (6 if certification_status == "available" else 0)
                + RNG.uniform(-7, 5),
                35,
                96,
            ),
            2,
        )
        responsiveness_score = _response_score_from_hours(response_sla_hours)

        qualification_status = "not_qualified"
        if required_verified_count == len(SELECTION_REQUIRED_DOCUMENTS) and logistics_capability_score >= 70:
            qualification_status = "qualified"
        elif required_uploaded_count >= 3 and required_verified_count >= 2 and logistics_capability_score >= 62:
            qualification_status = "qualified_with_note"

        ahp_selection_score = round(
            sum(
                score * SELECTION_CRITERIA_WEIGHTS[column]
                for column, score in (
                    ("legal_compliance_score", legal_score),
                    ("logistics_capability_score", logistics_capability_score),
                    ("cost_competitiveness_score", cost_competitiveness_score),
                    ("service_fit_score", service_fit_score),
                    ("experience_reference_score", experience_reference_score),
                    ("responsiveness_score", responsiveness_score),
                )
            ),
            2,
        )

        onboarding_risk_probability = round(
            clamp(
                0.72
                - (ahp_selection_score / 100.0) * 0.58
                + (0.16 if qualification_status == "qualified_with_note" else 0.0)
                + (0.28 if qualification_status == "not_qualified" else 0.0)
                + (0.08 if transport_docs_status != "available" else 0.0)
                + (0.06 if response_sla_hours > 24 else 0.0)
                + (0.05 if price_range_min < benchmark_price * 0.70 else 0.0)
                + RNG.uniform(-0.04, 0.05),
                0.05,
                0.95,
            ),
            4,
        )
        onboarding_risk_label = _risk_label(onboarding_risk_probability)
        final_recommendation = _selection_recommendation(
            qualification_status,
            ahp_selection_score,
            onboarding_risk_probability,
        )

        reviewer_note = {
            "qualified": "Vendor passed the minimum qualification gate and can be shortlisted for selection review.",
            "qualified_with_note": "Vendor can be considered, but procurement should review highlighted gaps before contracting.",
            "not_qualified": "Vendor failed the initial qualification gate due to document or capability gaps.",
        }[qualification_status]

        master_rows.append(
            {
                "vendor_id": vendor_id,
                "submission_batch": f"BATCH-{(index - 1) // 100 + 1:02d}",
                "submission_period": submission_period,
                "created_at": iso_timestamp(created_at),
                # Real DLH vendors keep their authentic company name so the
                # dataset is verifiable against the public UPST DLH registry.
                # Synthetic supplement uses a neutral numbered label.
                "company_name": (
                    (real_row.get("display_name") or "").strip()
                    if real_row and (real_row.get("display_name") or "").strip()
                    else f"PT Vendor Logistik {index:04d}"
                ),
                "contact_person": f"Contact Vendor {index:04d}",
                "email": f"selection.vendor{index:04d}@example.com",
                "phone": f"+62812{index:07d}",
                "city": city,
                "service_area_summary": service_area_templates[(index - 1) % len(service_area_templates)],
                "business_type": business_type,
                "service_type": service_type,
                "vehicle_type": vehicle_type,
                "fleet_count": fleet_count,
                "capacity_unit": capacity_options[(index - 1) % len(capacity_options)],
                "coverage_city_count": coverage_city_count,
                "backup_unit_available": backup_unit_available,
                "years_in_operation": years_in_operation,
                "reference_project_count": reference_project_count,
                "pricing_model": pricing_model,
                "price_range_min_idr": price_range_min,
                "price_range_max_idr": price_range_max,
                "payment_term_days": payment_terms[(index - 1) % len(payment_terms)],
                "quote_valid_until": iso_date(quote_valid_until),
                "response_sla_hours": response_sla_hours,
                "nib_oss_status": nib_status,
                "npwp_status": npwp_status,
                "company_profile_status": company_profile_status,
                "logistics_capability_status": logistics_capability_status,
                "operational_transport_docs_status": transport_docs_status,
                "project_reference_status": project_reference_status,
                "certification_status": certification_status,
            }
        )

        assessment_rows.append(
            {
                "vendor_id": vendor_id,
                "assessment_date": iso_date(created_at.date() + timedelta(days=7 + (index % 9))),
                "assessment_period": submission_period,
                "criteria_version_id": "VS-2026Q2",
                "qualification_status": qualification_status,
                "required_docs_uploaded_count": required_uploaded_count,
                "required_docs_verified_count": required_verified_count,
                "legal_compliance_score": legal_score,
                "logistics_capability_score": logistics_capability_score,
                "cost_competitiveness_score": cost_competitiveness_score,
                "service_fit_score": service_fit_score,
                "experience_reference_score": experience_reference_score,
                "responsiveness_score": responsiveness_score,
                "ahp_selection_score": ahp_selection_score,
                "ml_onboarding_risk_probability": onboarding_risk_probability,
                "ml_onboarding_risk_label": onboarding_risk_label,
                "final_recommendation": final_recommendation,
                "reviewer_note": reviewer_note,
            }
        )

    return master_rows, assessment_rows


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
                    "scoring_guidance": "Strong (85-100) = meets logistics target, Acceptable (70-84) = manageable gap, Follow-up (0-69) = major issue that needs action.",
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
        "Delivery Execution": 0.02,
        "Service Handling Quality": 0.01,
        "Operations Response": -0.02,
        "Safety and Transport Compliance": 0.00,
        "Shipping Document Readiness": -0.01,
        "Operational Coordination": 0.00,
        "Fleet and Capacity Reliability": 0.01,
    }

    for vendor in matured_vendors:
        vendor_id = vendor["vendor_id"]
        base_quality, drift = vendor_baseline(vendor)
        city = next(row["primary_site"] for row in capabilities if row["vendor_id"] == vendor_id)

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
                score_value = round(
                    clamp(
                        (quality + domain_adjustment + RNG.uniform(-0.08, 0.08)) * 100,
                        42,
                        98,
                    ),
                    2,
                )
                if score_value >= 85:
                    score_category = "strong"
                elif score_value >= 70:
                    score_category = "acceptable"
                else:
                    score_category = "follow_up"
                evidence_flag = RNG.random() <= evidence_ratio
                follow_up = ""
                evidence_status = "attached"
                if score_category == "follow_up":
                    follow_up = "Corrective action required within 14 days."
                if not evidence_flag:
                    evidence_status = "missing"

                weight = criteria_weight_map[(version_id, criterion.code)]
                normalized_score = round(score_value / 100.0, 4)
                weighted_score = round(normalized_score * weight, 6)
                weighted_sum += weighted_score
                criteria_scores[criterion.code] = score_value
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
                        "score_category": score_category,
                        "scoring_version": "category_range_v1",
                        "documentation_basis": "documented_records",
                        "poin": score_value,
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
                    "decision_note": "Monthly AHP remains the business score while ML highlights forward-looking logistics risk.",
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
                    "evaluation": "Vendor is approved and waiting the first monthly procurement evaluation.",
                    "result": "Vendor can view the latest monthly evaluation result and recommendation.",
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
                "- `vendor_selection_master_raw.csv`: procurement-style raw vendor candidate list for initial selection with documents, capability, and offered price range.",
                "- `vendor_selection_assessment.csv`: initial AHP-style selection scoring and onboarding risk recommendation per candidate vendor.",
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

    if USE_HYBRID:
        identity_path = DLH_VENDORS_PATH if HYBRID_SOURCE == "dlh" else REAL_IDENTITIES_PATH
        print(
            f"Hybrid mode ON (source={HYBRID_SOURCE!r}) — using {len(REAL_IDENTITIES)} "
            f"real identities from {identity_path.name} and anchor distribution "
            f"(n={TIER1_DISTRIBUTION.get('n_vendors', 0)}) from {TIER1_DISTRIBUTION_PATH.name}."
        )
    else:
        print("Hybrid mode OFF — using fully synthetic identities (legacy behaviour).")

    vendors, capabilities = build_vendor_catalog()
    selection_master_rows, selection_assessment_rows = build_initial_selection_tables()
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
        "vendor_selection_master_raw.csv": selection_master_rows,
        "vendor_selection_assessment.csv": selection_assessment_rows,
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

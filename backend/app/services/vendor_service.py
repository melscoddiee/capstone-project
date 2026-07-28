from __future__ import annotations

from datetime import datetime
from uuid import UUID

import bcrypt
from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.orm.exc import StaleDataError

from app.core.profile_cache import invalidate_profile_cache
from app.core.supabase_client import supabase_admin
from app.models.procurement import VendorPerformance, VendorReviewLog
from app.models.vendor import Company, Vendor, VendorCapability, VendorDocument
from app.schemas.vendor import (
    CompanyCreate,
    VendorCreate,
    VendorDocumentCreate,
    VendorDocumentReviewRequest,
    VendorLogin,
    VendorProfileDecisionRequest,
    VendorSelectionDecisionRequest,
    VendorProfileCreate,
    VendorProfileUpdate,
)
from app.services.auth_service import create_access_token

try:
    from app.ml.predict_selection import predict_vendor_selection
except Exception:  # pragma: no cover
    predict_vendor_selection = None


REQUIRED_DOCUMENT_TYPES = ("NIB_OSS", "NPWP", "COMPANY_PROFILE", "LOGISTICS_CAPABILITY")
CONDITIONAL_DOCUMENT_TYPES = (
    "OPERATIONAL_TRANSPORT_DOCS",
    "IZIN_ANGKUT_SAMPAH_DLH",
    "SERTIFIKASI_PENGELOLAAN_LIMBAH",
)
OPTIONAL_DOCUMENT_TYPES = ("PROJECT_REFERENCE", "CERTIFICATION", "SUPPORTING")
DOCUMENT_TYPE_ORDER = REQUIRED_DOCUMENT_TYPES + CONDITIONAL_DOCUMENT_TYPES + OPTIONAL_DOCUMENT_TYPES
VERIFIED_DOCUMENT_STATUSES = {"verified", "approved"}
EVALUATION_STAGE_QUALIFICATION_STATUSES = {"qualified", "qualified_with_note"}
EVALUATION_STAGE_SELECTION_STATUSES = {"preferred", "consider_with_caution"}
DOCUMENT_TYPE_LABELS = {
    "NIB_OSS": "Business License (NIB/OSS)",
    "NPWP": "Tax ID (NPWP)",
    "COMPANY_PROFILE": "Company Profile",
    "LOGISTICS_CAPABILITY": "Logistics Capability",
    "OPERATIONAL_TRANSPORT_DOCS": "Operational Transport Docs",
    "IZIN_ANGKUT_SAMPAH_DLH": "Waste Hauling Permit (DLH)",
    "SERTIFIKASI_PENGELOLAAN_LIMBAH": "Waste Management Certification",
    "PROJECT_REFERENCE": "Project Reference",
    "CERTIFICATION": "Certification",
    "SUPPORTING": "Supporting Document",
}


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def _parse_uuid_or_404(value: str, detail: str):
    try:
        return UUID(value)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail) from exc


def _vendor_query(db: Session):
    return db.query(Vendor).options(
        selectinload(Vendor.capability),
        selectinload(Vendor.documents),
    )


def _get_vendor_profile_row(user_id: str) -> dict | None:
    result = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("id", user_id)
        .single()
        .execute()
    )
    return result.data


def _profile_status_from_vendor_status(
    vendor_status: str,
    submitted_for_review_at=None,
) -> str:
    if vendor_status == "approved":
        return "approved"
    if vendor_status == "on_hold":
        return "on_hold"
    if vendor_status == "rejected":
        return "rejected"
    if vendor_status == "revision_requested":
        return "send_back"
    return "submitted" if submitted_for_review_at else "draft"


def _sync_profile_status(user_id: str, vendor_status: str, submitted_for_review_at=None) -> None:
    profile_status = _profile_status_from_vendor_status(vendor_status, submitted_for_review_at)
    payload: dict[str, str | None] = {
        "requested_role": "vendor",
        "status": profile_status,
    }

    if profile_status == "approved":
        payload["role"] = "vendor"

    supabase_admin.table("profiles").update(payload).eq("id", user_id).execute()
    invalidate_profile_cache(user_id)


def _sync_vendor_review_state(
    user_id: str,
    vendor_status: str,
    reviewer_id: str | None,
    reason: str | None,
) -> None:
    # This helper is called only after a procurement decision. A transition
    # back to pending is Resume Review, so its existing submission remains live.
    profile_status = "submitted" if vendor_status == "pending" else _profile_status_from_vendor_status(vendor_status)
    payload: dict[str, str | None] = {
        "requested_role": "vendor",
        "status": profile_status,
        "reviewed_by": reviewer_id,
        "reviewed_at": datetime.utcnow().isoformat(),
        "review_note": reason,
    }

    if profile_status == "approved":
        payload["role"] = "vendor"

    supabase_admin.table("profiles").update(payload).eq("id", user_id).execute()
    invalidate_profile_cache(user_id)


def _parse_profile_timestamp(value: str | None) -> datetime | None:
    if not value:
        return None

    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def _fetch_vendor_account_profiles() -> list[dict]:
    profiles_by_id: dict[str, dict] = {}

    for column_name in ("requested_role", "role"):
        response = (
            supabase_admin.table("profiles")
            .select("id,username,full_name,email,phone,role,requested_role,status,review_note,reviewed_by,reviewed_at,created_at")
            .eq(column_name, "vendor")
            .execute()
        )

        for profile in response.data or []:
            profile_id = profile.get("id")
            if profile_id:
                profiles_by_id[profile_id] = profile

    return list(profiles_by_id.values())


def _vendor_status_from_profile_status(profile_status: str | None) -> str:
    normalized_status = str(profile_status or "").strip().lower()
    if normalized_status == "approved":
        return "approved"
    if normalized_status == "rejected":
        return "rejected"
    if normalized_status == "on_hold":
        return "on_hold"
    if normalized_status in {"send_back", "revision_requested"}:
        return "revision_requested"
    return "pending"


def _sync_vendor_accounts_from_profiles(db: Session) -> None:
    profiles = _fetch_vendor_account_profiles()
    if not profiles:
        return

    existing_vendors = _vendor_query(db).all()
    vendor_by_user_id = {
        str(vendor.user_id): vendor
        for vendor in existing_vendors
        if vendor.user_id
    }
    vendor_by_email = {
        str(vendor.email).lower(): vendor
        for vendor in existing_vendors
        if vendor.email
    }
    changed = False

    for profile in profiles:
        profile_id = str(profile.get("id") or "")
        if not profile_id:
            continue

        email = str(profile.get("email") or f"{profile_id}@vendor.local").strip().lower()
        vendor = vendor_by_user_id.get(profile_id) or vendor_by_email.get(email)
        profile_status = str(profile.get("status") or "").strip().lower()
        vendor_status = _vendor_status_from_profile_status(profile_status)

        if vendor:
            if not vendor.user_id:
                vendor.user_id = profile_id
                changed = True
            if not vendor.email and email:
                vendor.email = email
                changed = True
            if not vendor.phone or vendor.phone == "-":
                vendor.phone = profile.get("phone") or "-"
                changed = True
            if (
                vendor.status != "revision_requested"
                and profile_status == "submitted"
                and not getattr(vendor, "submitted_for_review_at", None)
            ):
                vendor.submitted_for_review_at = _parse_profile_timestamp(profile.get("created_at")) or datetime.utcnow()
                changed = True
            continue

        vendor = Vendor(
            user_id=profile_id,
            name=profile.get("full_name") or profile.get("username") or "Vendor",
            status=vendor_status,
            email=email,
            phone=profile.get("phone") or "-",
            password_hash="managed-by-existing-auth",
            is_active=False,
            review_note=profile.get("review_note"),
            reviewed_by=profile.get("reviewed_by"),
            reviewed_at=_parse_profile_timestamp(profile.get("reviewed_at")),
            submitted_for_review_at=(
                _parse_profile_timestamp(profile.get("created_at")) or datetime.utcnow()
                if profile_status == "submitted"
                else None
            ),
        )
        db.add(vendor)
        vendor_by_user_id[profile_id] = vendor
        vendor_by_email[email] = vendor
        changed = True

    if changed:
        db.commit()


def _normalize_document_type(document_type: str) -> str:
    normalized = (document_type or "").strip().upper()
    if normalized not in DOCUMENT_TYPE_ORDER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid vendor document type.",
        )
    return normalized


def _document_label(document_type: str) -> str:
    return DOCUMENT_TYPE_LABELS.get(document_type, document_type.replace("_", " ").title())


def _serialize_capability(capability: VendorCapability | None) -> dict | None:
    if not capability:
        return None

    return {
        "vehicle_type": capability.vehicle_type,
        "service_type": capability.service_type,
        "capacity_unit": capability.capacity_unit,
        "fleet_count": capability.fleet_count,
    }


def _serialize_document(document: VendorDocument) -> dict:
    document_status = "verified" if document.status in VERIFIED_DOCUMENT_STATUSES else document.status

    return {
        "id": document.id,
        "document_type": document.document_type,
        "file_url": document.file_url,
        "status": document_status,
        "evidence_status": document.evidence_status,
        "reject_reason": document.reject_reason,
        "expiry_date": document.expiry_date,
        "resubmission_count": int(document.resubmission_count or 0),
        "reviewed_by": document.reviewed_by,
        "reviewed_at": document.reviewed_at,
        "created_at": document.created_at,
        "updated_at": document.updated_at,
    }


def _clean_optional_text(value: str | None) -> str | None:
    normalized = (value or "").strip()
    return normalized or None


_PRICING_BENCHMARK_CACHE: dict = {"value": None, "computed_at": None}
_PRICING_BENCHMARK_TTL_SECONDS = 300  # 5 minutes


def _get_pricing_benchmark(vendor: Vendor) -> float | None:
    # Median mid-price across all qualified vendors with quotes. Used by the
    # cost competitiveness scoring so a vendor with a low quote scores higher
    # than one above the market median. Cached for 5 minutes to avoid a query
    # per vendor when serializing large lists.
    from sqlalchemy.orm import object_session

    now = datetime.utcnow()
    cache = _PRICING_BENCHMARK_CACHE
    if (
        cache["value"] is not None
        and cache["computed_at"] is not None
        and (now - cache["computed_at"]).total_seconds() < _PRICING_BENCHMARK_TTL_SECONDS
    ):
        return cache["value"]

    session = object_session(vendor)
    if session is None:
        return cache["value"]

    rows = (
        session.query(Vendor.price_range_min, Vendor.price_range_max)
        .filter(
            Vendor.qualification_status.in_(("qualified", "qualified_with_note")),
            Vendor.price_range_min.isnot(None),
            Vendor.price_range_max.isnot(None),
        )
        .all()
    )
    mid_prices = sorted(
        (min_p + max_p) / 2.0
        for min_p, max_p in rows
        if min_p is not None and max_p is not None
    )
    if not mid_prices:
        return cache["value"]
    benchmark = float(mid_prices[len(mid_prices) // 2])
    cache["value"] = benchmark
    cache["computed_at"] = now
    return benchmark


def _cost_score_comparative(vendor: Vendor) -> float:
    # Comparative score (0-100) instead of a binary 80/55 indicator. The score
    # rises when the vendor's mid-price is below the market median and falls
    # when it is materially above. Returns a neutral 55 when no quote exists
    # so the binary fallback behavior is preserved for incomplete profiles.
    if vendor.price_range_min is None or vendor.price_range_max is None:
        return 55.0
    mid_price = (float(vendor.price_range_min) + float(vendor.price_range_max)) / 2.0
    benchmark = _get_pricing_benchmark(vendor)
    if not benchmark or benchmark <= 0:
        return 75.0
    ratio = mid_price / benchmark
    if ratio <= 0.70:
        return 95.0
    if ratio <= 0.85:
        return 88.0
    if ratio <= 1.00:
        return 78.0
    if ratio <= 1.15:
        return 68.0
    if ratio <= 1.30:
        return 55.0
    return 42.0


def _selection_feature_scores(vendor: Vendor, validation_state: dict) -> dict[str, float]:
    qualification_status = _derive_qualification_status(vendor, validation_state)
    required_docs_uploaded_count = sum(1 for document_type in REQUIRED_DOCUMENT_TYPES if any(document.document_type == document_type for document in vendor.documents))
    required_docs_verified_count = sum(
        1
        for document_type in REQUIRED_DOCUMENT_TYPES
        if any(
            document.document_type == document_type and document.status in VERIFIED_DOCUMENT_STATUSES
            for document in vendor.documents
        )
    )

    legal_score = (
        95.0
        if validation_state["documents_approved"]
        else 72.0
        if validation_state["required_documents_uploaded"]
        else 35.0
    )
    capability_score = 82.0 if vendor.capability and (vendor.capability.capacity_unit or "").strip() else 58.0
    cost_score = _cost_score_comparative(vendor)
    fit_score = 82.0 if (vendor.service_coverage or "").strip() else 58.0
    experience_score = float(
        min(
            95,
            45 + min(int(vendor.years_in_operation or 0), 10) * 4 + min(int(vendor.project_reference_count or 0), 20),
        )
    )
    response_score = 78.0 if (vendor.contact_person or "").strip() and (vendor.phone or "").strip() else 52.0

    return {
        "qualification_status": qualification_status,
        "qualification_code": {
            "not_qualified": 0.0,
            "qualified_with_note": 1.0,
            "qualified": 2.0,
        }[qualification_status],
        "required_docs_uploaded_count": float(required_docs_uploaded_count),
        "required_docs_verified_count": float(required_docs_verified_count),
        "legal_compliance_score": legal_score,
        "logistics_capability_score": capability_score,
        "cost_competitiveness_score": cost_score,
        "service_fit_score": fit_score,
        "experience_reference_score": experience_score,
        "responsiveness_score": response_score,
    }


def _derive_qualification_status(vendor: Vendor, validation_state: dict) -> str:
    if not validation_state["profile_complete"] or not validation_state["required_documents_uploaded"]:
        return "not_qualified"
    if validation_state["documents_approved"]:
        return "qualified"
    return "qualified_with_note"


def _derive_selection_state(vendor: Vendor, validation_state: dict) -> dict:
    base_scores = _selection_feature_scores(vendor, validation_state)
    qualification_status = str(base_scores["qualification_status"])

    if vendor.selection_score is not None:
        selection_score = round(float(vendor.selection_score), 2)
    else:
        selection_score = round(
            base_scores["legal_compliance_score"] * 0.25
            + base_scores["logistics_capability_score"] * 0.25
            + base_scores["cost_competitiveness_score"] * 0.20
            + base_scores["service_fit_score"] * 0.15
            + base_scores["experience_reference_score"] * 0.10
            + base_scores["responsiveness_score"] * 0.05,
            2,
        )

    ml_prediction = None
    if predict_vendor_selection is not None:
        try:
            ml_prediction = predict_vendor_selection(
                {
                    **base_scores,
                    "ahp_selection_score": float(selection_score),
                }
            )
        except Exception:
            ml_prediction = None

    if ml_prediction is not None:
        selection_status = str(ml_prediction["selection_status"])
        recommendation = str(ml_prediction["recommendation"])
        risk_probability = round(float(ml_prediction["risk_probability"]), 4)
        risk_label = str(ml_prediction["risk_label"])
    else:
        risk_probability = (
            round(float(vendor.onboarding_risk_probability), 4)
            if vendor.onboarding_risk_probability is not None
            else round(
                min(
                    0.92,
                    0.18
                    + (0.30 if qualification_status == "not_qualified" else 0.0)
                    + (0.15 if qualification_status == "qualified_with_note" else 0.0)
                    + (0.12 if not validation_state["documents_approved"] else 0.0)
                    + (0.08 if vendor.price_range_min is None or vendor.price_range_max is None else 0.0),
                ),
                4,
            )
        )

        if vendor.selection_status:
            selection_status = vendor.selection_status
        else:
            if qualification_status == "not_qualified":
                selection_status = "not_recommended"
            elif selection_score >= 80 and risk_probability < 0.45:
                selection_status = "preferred"
            else:
                selection_status = "consider_with_caution"

        risk_label = vendor.onboarding_risk_label
        if not risk_label:
            if risk_probability >= 0.67:
                risk_label = "high"
            elif risk_probability >= 0.45:
                risk_label = "medium"
            else:
                risk_label = "low"

        recommendation = vendor.selection_recommendation
        if not recommendation:
            recommendation = {
                "preferred": "Selected for operation",
                "consider_with_caution": "Backup vendor",
                "not_recommended": "Not selected",
            }[selection_status]

    if qualification_status == "not_qualified":
        selection_status = "not_recommended"
        recommendation = "Not recommended"
        risk_probability = max(risk_probability, 0.67)
        risk_label = "high" if risk_probability >= 0.67 else risk_label
    elif vendor.selection_status:
        # Manual procurement decisions must override the model-derived
        # recommendation. The Random Forest result remains useful for risk,
        # but it should not flip a vendor back from Selected to Backup after an
        # admin has explicitly changed the decision.
        selection_status = vendor.selection_status
        recommendation = vendor.selection_recommendation or {
            "preferred": "Selected for operation",
            "consider_with_caution": "Backup vendor",
            "not_recommended": "Not selected",
        }[selection_status]

    return {
        "qualification_status": vendor.qualification_status or qualification_status,
        "selection_status": selection_status,
        "selection_score": selection_score,
        "selection_recommendation": recommendation,
        "onboarding_risk_probability": risk_probability,
        "onboarding_risk_label": risk_label,
    }


def _serialize_evaluation_summary(performance: VendorPerformance) -> dict:
    weighted_total_score = float(
        performance.weighted_total_score
        if performance.weighted_total_score is not None
        else (performance.total_score or 0) / 100.0
    )
    total_score = round(float(performance.total_score or 0), 2)
    if total_score >= 80:
        status_label = "Good"
    elif total_score >= 60:
        status_label = "Average"
    else:
        status_label = "Poor"

    return {
        "performance_id": performance.id,
        "evaluation_period": performance.evaluation_period,
        "assessment_type": performance.assessment_type,
        "criteria_version": performance.criteria_version,
        "ahp_score": round(float(performance.ahp_score or total_score), 2),
        "total_score": total_score,
        "weighted_total_score": round(weighted_total_score, 4),
        "status": status_label,
        "risk_level": performance.risk_level,
        "recommendation": performance.recommendation,
        "ml_prediction": performance.ml_prediction,
        "ml_target": performance.ml_target,
        "ml_probability": None if performance.ml_probability is None else round(float(performance.ml_probability), 4),
        "ml_model_version": performance.ml_model_version,
        "ml_explanation": performance.ml_explanation,
        "decision_note": performance.decision_note,
        "created_at": performance.created_at,
    }


def _attach_evaluation_history(db: Session, serialized_vendor: dict, vendor_id: str) -> dict:
    performances = (
        db.query(VendorPerformance)
        .filter(VendorPerformance.vendor_id == vendor_id)
        .filter(VendorPerformance.assessment_type == "monthly")
        .order_by(VendorPerformance.created_at.desc(), VendorPerformance.id.desc())
        .all()
    )

    history = [_serialize_evaluation_summary(performance) for performance in performances]
    serialized_vendor["latest_evaluation"] = history[0] if history else None
    serialized_vendor["evaluation_history"] = history
    return serialized_vendor


def _serialize_review_log(log: VendorReviewLog) -> dict:
    return {
        "review_id": log.id,
        "entity_type": log.entity_type,
        "entity_id": log.entity_id,
        "action": log.action,
        "from_status": log.from_status,
        "to_status": log.to_status,
        "reviewer_id": log.reviewer_id,
        "actor_role": getattr(log, "actor_role", None),
        "review_note": log.review_note,
        "reject_reason": log.reject_reason,
        "evidence_status": log.evidence_status,
        "created_at": log.created_at,
    }


def _attach_review_history(db: Session, serialized_vendor: dict, vendor_id: str) -> dict:
    logs = (
        db.query(VendorReviewLog)
        .filter(VendorReviewLog.vendor_id == vendor_id)
        .order_by(VendorReviewLog.created_at.desc(), VendorReviewLog.id.desc())
        .all()
    )
    serialized_vendor["review_history"] = [_serialize_review_log(log) for log in logs]
    return serialized_vendor


def _current_journey_step(vendor: Vendor, validation_state: dict, latest_evaluation: dict | None = None) -> str:
    if not validation_state["profile_complete"]:
        return "profile"
    if not validation_state["required_documents_uploaded"]:
        return "documents"
    if vendor.status in {"pending", "revision_requested", "on_hold", "rejected"}:
        return "review"
    if vendor.status == "approved" and not latest_evaluation:
        return "selection"
    return "result"


def _log_review_event(
    db: Session,
    *,
    vendor_id: str,
    entity_type: str,
    entity_id: str,
    action: str,
    from_status: str | None = None,
    to_status: str | None = None,
    reviewer_id: str | None = None,
    actor_role: str | None = None,
    review_note: str | None = None,
    reject_reason: str | None = None,
    evidence_status: str | None = None,
    snapshot_json: dict | None = None,
) -> None:
    db.add(
        VendorReviewLog(
            vendor_id=vendor_id,
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            from_status=from_status,
            to_status=to_status,
            reviewer_id=reviewer_id,
            actor_role=actor_role,
            review_note=review_note,
            reject_reason=reject_reason,
            evidence_status=evidence_status,
            snapshot_json=snapshot_json,
        )
    )


def _commit_workflow(db: Session) -> None:
    try:
        db.commit()
    except StaleDataError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vendor data changed in another review session. Refresh before trying again.",
        ) from exc


def _timestamp(value) -> str | None:
    return value.isoformat() if value else None


def _build_submission_snapshot(vendor: Vendor) -> dict:
    capability = getattr(vendor, "capability", None)
    documents = getattr(vendor, "documents", None) or []
    return {
        "captured_at": datetime.utcnow().isoformat(),
        "workflow_version": int(getattr(vendor, "workflow_version", 1) or 1),
        "profile": {
            field: getattr(vendor, field, None)
            for field in (
                "company_name", "contact_person", "email", "phone", "address",
                "business_type", "tax_number", "service_coverage", "price_range_min",
                "price_range_max", "pricing_model", "payment_term", "lead_time_commitment",
                "backup_unit_available", "years_in_operation", "project_reference_count",
                "certification_details", "project_history",
            )
        },
        "capability": {
            "vehicle_type": getattr(capability, "vehicle_type", None),
            "service_type": getattr(capability, "service_type", None),
            "capacity_unit": getattr(capability, "capacity_unit", None),
            "fleet_count": getattr(capability, "fleet_count", None),
        } if capability else None,
        "documents": [
            {
                "id": str(getattr(document, "id", "")),
                "document_type": getattr(document, "document_type", None),
                "file_url": getattr(document, "file_url", None),
                "status": getattr(document, "status", None),
                "evidence_status": getattr(document, "evidence_status", None),
                "resubmission_count": int(getattr(document, "resubmission_count", 0) or 0),
                "updated_at": _timestamp(getattr(document, "updated_at", None)),
            }
            for document in sorted(documents, key=lambda item: getattr(item, "document_type", ""))
        ],
    }


def _is_vendor_draft(vendor: Vendor) -> bool:
    return vendor.status == "pending" and not vendor.submitted_for_review_at


def _ensure_vendor_can_edit_profile(vendor: Vendor) -> None:
    if _is_vendor_draft(vendor) or vendor.status == "revision_requested":
        return
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "message": "This vendor profile is read-only in its current workflow state.",
            "status": vendor.status,
        },
    )


def _ensure_active_review_submission(vendor: Vendor) -> None:
    if vendor.status == "pending" and vendor.submitted_for_review_at:
        return
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="A procurement decision requires an active vendor submission.",
    )


def _is_after(value, baseline) -> bool:
    if not value or not baseline:
        return False
    value_dt = value.replace(tzinfo=None) if getattr(value, "tzinfo", None) else value
    baseline_dt = baseline.replace(tzinfo=None) if getattr(baseline, "tzinfo", None) else baseline
    return value_dt > baseline_dt


def get_vendor_validation_state(vendor: Vendor) -> dict:
    has_capability = bool(
        vendor.capability
        and (vendor.capability.vehicle_type or "").strip()
        and (vendor.capability.service_type or "").strip()
        and (vendor.capability.capacity_unit or "").strip()
    )
    profile_complete = all(
        [
            (vendor.company_name or "").strip(),
            (vendor.contact_person or "").strip(),
            (vendor.email or "").strip(),
            (vendor.phone or "").strip(),
            (vendor.address or "").strip(),
            (vendor.business_type or "").strip(),
            (vendor.tax_number or "").strip(),
            (vendor.service_coverage or "").strip(),
            (vendor.pricing_model or "").strip(),
            (vendor.payment_term or "").strip(),
            vendor.price_range_min is not None,
            vendor.price_range_max is not None,
            has_capability,
        ]
    )

    documents_by_type = {document.document_type: document for document in vendor.documents}
    missing_required = [
        document_type
        for document_type in REQUIRED_DOCUMENT_TYPES
        if document_type not in documents_by_type
    ]
    rejected_required = [
        document_type
        for document_type in REQUIRED_DOCUMENT_TYPES
        if document_type in documents_by_type
        and documents_by_type[document_type].status == "rejected"
    ]
    pending_required = [
        document_type
        for document_type in REQUIRED_DOCUMENT_TYPES
        if document_type in documents_by_type
        and documents_by_type[document_type].status not in VERIFIED_DOCUMENT_STATUSES
        and documents_by_type[document_type].status != "rejected"
    ]

    required_documents_uploaded = len(missing_required) == 0
    documents_approved = (
        required_documents_uploaded
        and not rejected_required
        and not pending_required
    )

    if rejected_required:
        document_status = "rejected"
    elif documents_approved:
        document_status = "verified"
    elif required_documents_uploaded or pending_required:
        document_status = "pending"
    else:
        document_status = "missing"

    issues: list[str] = []
    if not profile_complete:
        issues.append("Complete the qualification profile, commercial offer, service coverage, and logistics capability data.")
    if missing_required:
        missing_labels = ", ".join(_document_label(item) for item in missing_required)
        issues.append(f"Upload required documents: {missing_labels}.")
    if rejected_required:
        rejected_labels = ", ".join(_document_label(item) for item in rejected_required)
        issues.append(f"Resolve rejected documents: {rejected_labels}.")
    elif pending_required:
        issues.append("Required qualification documents are still pending procurement verification.")
    if vendor.status != "approved":
        issues.append("Vendor qualification decision is still pending procurement review.")

    is_vendor_valid = profile_complete and required_documents_uploaded and documents_approved
    ready_for_evaluation = vendor.status == "approved" and is_vendor_valid
    qualification_status = _derive_qualification_status(vendor, {
        "profile_complete": profile_complete,
        "required_documents_uploaded": required_documents_uploaded,
        "documents_approved": documents_approved,
    })
    ready_for_selection = vendor.status == "approved" and qualification_status in {"qualified", "qualified_with_note"}
    in_evaluation_stage = (
        ready_for_evaluation
        and vendor.qualification_status in EVALUATION_STAGE_QUALIFICATION_STATUSES
        and vendor.selection_status in EVALUATION_STAGE_SELECTION_STATUSES
    )

    return {
        "profile_complete": profile_complete,
        "required_documents_uploaded": required_documents_uploaded,
        "documents_approved": documents_approved,
        "is_vendor_valid": is_vendor_valid,
        "ready_for_evaluation": ready_for_evaluation,
        "in_evaluation_stage": in_evaluation_stage,
        "ready_for_selection": ready_for_selection,
        "qualification_status": qualification_status,
        "document_status": document_status,
        "validation_issues": issues,
    }


def is_vendor_valid(vendor: Vendor) -> bool:
    return bool(get_vendor_validation_state(vendor)["is_vendor_valid"])


def is_ready_for_evaluation(vendor: Vendor) -> bool:
    return bool(get_vendor_validation_state(vendor)["ready_for_evaluation"])


def is_vendor_in_evaluation_stage(
    vendor: Vendor,
    validation_state: dict | None = None,
) -> bool:
    state = validation_state or get_vendor_validation_state(vendor)
    return bool(state["in_evaluation_stage"])


def _latest_monthly_performances(
    db: Session,
    vendor_ids: list[str] | None = None,
) -> list[VendorPerformance]:
    query = db.query(
        VendorPerformance.id.label("performance_id"),
        func.row_number()
        .over(
            partition_by=VendorPerformance.vendor_id,
            order_by=[VendorPerformance.created_at.desc(), VendorPerformance.id.desc()],
        )
        .label("row_number"),
    ).filter(VendorPerformance.assessment_type == "monthly")

    if vendor_ids is not None:
        if not vendor_ids:
            return []
        query = query.filter(VendorPerformance.vendor_id.in_(vendor_ids))

    latest_ids = query.subquery()

    return (
        db.query(VendorPerformance)
        .join(latest_ids, VendorPerformance.id == latest_ids.c.performance_id)
        .filter(latest_ids.c.row_number == 1)
        .all()
    )


def _evaluation_category(performance: VendorPerformance) -> str:
    if performance.ml_prediction in {"Good", "Average", "Poor"}:
        return str(performance.ml_prediction)

    score = float(performance.total_score or 0)
    if score >= 80:
        return "Good"
    if score >= 60:
        return "Average"
    return "Poor"


def get_vendor_dashboard_summary(db: Session) -> dict:
    vendors = _vendor_query(db).all()
    vendor_counts = {
        "total": len(vendors),
        "approved": 0,
        "pending": 0,
        "revision_requested": 0,
        "on_hold": 0,
        "rejected": 0,
        "compliance_review": 0,
        "profile_complete": 0,
        "required_documents_uploaded": 0,
        "documents_approved": 0,
        "ready_for_evaluation": 0,
        "needs_verification": 0,
    }
    evaluation_stage_vendors_by_id: dict[str, Vendor] = {}
    selection_counts = {
        "qualified_candidates": 0,
        "preferred": 0,
        "consider_with_caution": 0,
        "not_recommended": 0,
    }
    top_selection_candidate: dict | None = None

    for vendor in vendors:
        if vendor.status in vendor_counts:
            vendor_counts[vendor.status] += 1
        if vendor.qualification_status == "compliance_review":
            vendor_counts["compliance_review"] += 1

        validation_state = get_vendor_validation_state(vendor)
        if validation_state["profile_complete"]:
            vendor_counts["profile_complete"] += 1
        if validation_state["required_documents_uploaded"]:
            vendor_counts["required_documents_uploaded"] += 1
        if validation_state["documents_approved"]:
            vendor_counts["documents_approved"] += 1
        if is_vendor_in_evaluation_stage(vendor, validation_state):
            vendor_counts["ready_for_evaluation"] += 1
            evaluation_stage_vendors_by_id[str(vendor.id)] = vendor
        if validation_state["document_status"] != "verified" and vendor.status != "rejected":
            vendor_counts["needs_verification"] += 1

        if validation_state["ready_for_selection"]:
            base_scores = _selection_feature_scores(vendor, validation_state)
            selection_score = (
                round(float(vendor.selection_score), 2)
                if vendor.selection_score is not None
                else round(
                    base_scores["legal_compliance_score"] * 0.25
                    + base_scores["logistics_capability_score"] * 0.25
                    + base_scores["cost_competitiveness_score"] * 0.20
                    + base_scores["service_fit_score"] * 0.15
                    + base_scores["experience_reference_score"] * 0.10
                    + base_scores["responsiveness_score"] * 0.05,
                    2,
                )
            )
            selection_status = vendor.selection_status
            if not selection_status:
                selection_status = (
                    "preferred"
                    if selection_score >= 80 and validation_state["documents_approved"]
                    else "consider_with_caution"
                )

            selection_counts["qualified_candidates"] += 1
            if selection_status in selection_counts:
                selection_counts[selection_status] += 1

            if top_selection_candidate is None or selection_score > top_selection_candidate["score"]:
                top_selection_candidate = {
                    "id": str(vendor.id),
                    "name": vendor.company_name or vendor.name,
                    "score": selection_score,
                    "selection_status": selection_status,
                }

    latest_performances = _latest_monthly_performances(db, list(evaluation_stage_vendors_by_id.keys()))
    category_counts = {"Good": 0, "Average": 0, "Poor": 0}
    score_total = 0.0
    top_performance: VendorPerformance | None = None

    for performance in latest_performances:
        category_counts[_evaluation_category(performance)] += 1
        score_total += float(performance.total_score or 0)
        if top_performance is None or float(performance.total_score or 0) > float(top_performance.total_score or 0):
            top_performance = performance

    evaluated_count = len(latest_performances)
    top_vendor = None
    if top_performance is not None:
        vendor = evaluation_stage_vendors_by_id.get(top_performance.vendor_id)
        top_vendor = {
            "id": top_performance.vendor_id,
            "name": (vendor.company_name or vendor.name) if vendor else "Unnamed Vendor",
            "score": round(float(top_performance.total_score or 0), 2),
            "category": _evaluation_category(top_performance),
        }

    dominant_category = max(category_counts.items(), key=lambda item: item[1])

    return {
        "generated_at": datetime.utcnow(),
        "vendors": vendor_counts,
        "evaluations": {
            "evaluated_count": evaluated_count,
            "eligible_count": len(evaluation_stage_vendors_by_id),
            "average_score": round(score_total / evaluated_count, 1) if evaluated_count else 0,
            "good": category_counts["Good"],
            "average": category_counts["Average"],
            "poor": category_counts["Poor"],
            "not_evaluated": max(len(evaluation_stage_vendors_by_id) - evaluated_count, 0),
            "top_vendor": top_vendor,
            "dominant_category": {"label": dominant_category[0], "value": dominant_category[1]},
        },
        "pipeline": {
            "profile_complete": vendor_counts["profile_complete"],
            "required_documents_uploaded": vendor_counts["required_documents_uploaded"],
            "required_documents_verified": vendor_counts["documents_approved"],
            "ready_for_evaluation": vendor_counts["ready_for_evaluation"],
        },
        "selection": {
            **selection_counts,
            "top_candidate": top_selection_candidate,
        },
    }


def _serialize_vendor(vendor: Vendor) -> dict:
    profile = _get_vendor_profile_row(vendor.user_id) if vendor.user_id else None
    validation_state = get_vendor_validation_state(vendor)
    selection_state = _derive_selection_state(vendor, validation_state)
    sorted_documents = sorted(
        vendor.documents,
        key=lambda item: DOCUMENT_TYPE_ORDER.index(item.document_type)
        if item.document_type in DOCUMENT_TYPE_ORDER
        else len(DOCUMENT_TYPE_ORDER),
    )

    return {
        "id": vendor.id,
        "user_id": vendor.user_id,
        "name": vendor.company_name or vendor.name,
        "status": vendor.status,
        "created_at": vendor.created_at,
        "email": vendor.email or (profile or {}).get("email"),
        "phone": vendor.phone or (profile or {}).get("phone"),
        "username": (profile or {}).get("username"),
        "company_name": vendor.company_name,
        "contact_person": vendor.contact_person,
        "address": vendor.address,
        "business_type": vendor.business_type,
        "tax_number": vendor.tax_number,
        "service_coverage": vendor.service_coverage,
        "price_range_min": vendor.price_range_min,
        "price_range_max": vendor.price_range_max,
        "pricing_model": vendor.pricing_model,
        "payment_term": vendor.payment_term,
        "lead_time_commitment": vendor.lead_time_commitment,
        "backup_unit_available": vendor.backup_unit_available,
        "years_in_operation": vendor.years_in_operation,
        "project_reference_count": vendor.project_reference_count,
        "certification_details": vendor.certification_details,
        "project_history": vendor.project_history,
        "qualification_status": selection_state["qualification_status"],
        "selection_status": selection_state["selection_status"],
        "selection_score": selection_state["selection_score"],
        "selection_recommendation": selection_state["selection_recommendation"],
        "onboarding_risk_probability": selection_state["onboarding_risk_probability"],
        "onboarding_risk_label": selection_state["onboarding_risk_label"],
        "operational_status": vendor.operational_status or (
            "active"
            if selection_state["selection_status"] == "preferred" and vendor.status == "approved"
            else "standby"
            if selection_state["selection_status"] == "consider_with_caution" and vendor.status == "approved"
            else "inactive"
        ),
        "external_vendor_code": vendor.external_vendor_code,
        "review_note": vendor.review_note or (profile or {}).get("review_note"),
        "reviewed_by": vendor.reviewed_by,
        "reviewed_at": vendor.reviewed_at or (profile or {}).get("reviewed_at"),
        "capability": _serialize_capability(vendor.capability),
        "documents": [_serialize_document(document) for document in sorted_documents],
        "current_journey_step": _current_journey_step(vendor, validation_state),
        "review_history": [],
        "qualification_score": compute_qualification_score(vendor),
        "revision_count": int(getattr(vendor, "revision_count", 0) or 0),
        "last_send_back_reason": getattr(vendor, "last_send_back_reason", None),
        "last_send_back_at": getattr(vendor, "last_send_back_at", None),
        "revision_updated_at": getattr(vendor, "revision_updated_at", None),
        "submitted_for_review_at": getattr(vendor, "submitted_for_review_at", None),
        "workflow_version": int(getattr(vendor, "workflow_version", 1) or 1),
        **validation_state,
    }


def _serialize_vendor_summary(vendor: Vendor, include_profile: bool = False) -> dict:
    profile = _get_vendor_profile_row(vendor.user_id) if include_profile and vendor.user_id else None
    validation_state = get_vendor_validation_state(vendor)
    selection_state = _derive_selection_state(vendor, validation_state)
    documents_by_type = {document.document_type: document for document in vendor.documents}
    uploaded_required_count = sum(1 for document_type in REQUIRED_DOCUMENT_TYPES if document_type in documents_by_type)
    verified_required_count = sum(
        1
        for document_type in REQUIRED_DOCUMENT_TYPES
        if document_type in documents_by_type
        and documents_by_type[document_type].status in VERIFIED_DOCUMENT_STATUSES
    )

    return {
        "id": vendor.id,
        "user_id": vendor.user_id,
        "name": vendor.company_name or vendor.name,
        "status": vendor.status,
        "created_at": vendor.created_at,
        "email": vendor.email or (profile or {}).get("email"),
        "phone": vendor.phone or (profile or {}).get("phone"),
        "username": (profile or {}).get("username"),
        "company_name": vendor.company_name,
        "contact_person": vendor.contact_person,
        "address": vendor.address,
        "business_type": vendor.business_type,
        "tax_number": vendor.tax_number,
        "service_coverage": vendor.service_coverage,
        "price_range_min": vendor.price_range_min,
        "price_range_max": vendor.price_range_max,
        "pricing_model": vendor.pricing_model,
        "payment_term": vendor.payment_term,
        "lead_time_commitment": vendor.lead_time_commitment,
        "backup_unit_available": vendor.backup_unit_available,
        "years_in_operation": vendor.years_in_operation,
        "project_reference_count": vendor.project_reference_count,
        "qualification_status": selection_state["qualification_status"],
        "selection_status": selection_state["selection_status"],
        "selection_score": selection_state["selection_score"],
        "selection_recommendation": selection_state["selection_recommendation"],
        "onboarding_risk_probability": selection_state["onboarding_risk_probability"],
        "onboarding_risk_label": selection_state["onboarding_risk_label"],
        "operational_status": vendor.operational_status or (
            "active"
            if selection_state["selection_status"] == "preferred" and vendor.status == "approved"
            else "standby"
            if selection_state["selection_status"] == "consider_with_caution" and vendor.status == "approved"
            else "inactive"
        ),
        "external_vendor_code": vendor.external_vendor_code,
        "review_note": vendor.review_note or (profile or {}).get("review_note"),
        "reviewed_by": vendor.reviewed_by,
        "reviewed_at": vendor.reviewed_at or (profile or {}).get("reviewed_at"),
        "workflow_version": int(getattr(vendor, "workflow_version", 1) or 1),
        "capability": _serialize_capability(vendor.capability),
        "current_journey_step": _current_journey_step(vendor, validation_state),
        "latest_evaluation": None,
        "uploaded_required_count": uploaded_required_count,
        "verified_required_count": verified_required_count,
        "required_document_count": len(REQUIRED_DOCUMENT_TYPES),
        **validation_state,
    }


def _get_vendor_by_id(db: Session, vendor_id: str) -> Vendor:
    vendor_uuid = _parse_uuid_or_404(vendor_id, "Vendor profile not found.")
    vendor = _vendor_query(db).filter(Vendor.id == vendor_uuid).first()
    if not vendor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor profile not found.",
        )
    return vendor


def _get_vendor_document_by_id(vendor: Vendor, document_id: str) -> VendorDocument:
    document_uuid = _parse_uuid_or_404(document_id, "Vendor document not found.")
    for document in vendor.documents:
        if document.id == document_uuid:
            return document

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Vendor document not found.",
    )


def _get_or_create_vendor_for_user(db: Session, current_user: dict) -> Vendor:
    vendor = _vendor_query(db).filter(Vendor.user_id == current_user["id"]).first()
    if vendor:
        return vendor

    legacy_vendor = None
    if current_user.get("email"):
        legacy_vendor = (
            _vendor_query(db)
            .filter(Vendor.email == current_user["email"].lower())
            .filter(Vendor.user_id.is_(None))
            .first()
        )

    if legacy_vendor:
        legacy_vendor.user_id = current_user["id"]
        if not legacy_vendor.phone or legacy_vendor.phone == "-":
            legacy_vendor.phone = current_user.get("phone") or "-"
        return legacy_vendor

    vendor = Vendor(
        user_id=current_user["id"],
        name=current_user.get("full_name") or current_user.get("username") or "Vendor",
        status="pending",
        email=(current_user.get("email") or f"{current_user['id']}@vendor.local").lower(),
        phone=current_user.get("phone") or "-",
        password_hash="managed-by-existing-auth",
        is_active=False,
    )
    db.add(vendor)
    db.flush()
    return vendor


def register_vendor(db: Session, data: VendorCreate) -> Vendor:
    existing_vendor = db.query(Vendor).filter(Vendor.email == data.email.lower()).first()
    if existing_vendor:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vendor with this email already exists.",
        )

    vendor = Vendor(
        name=data.name.strip(),
        email=data.email.lower(),
        password_hash=_hash_password(data.password),
        phone=data.phone.strip(),
    )
    db.add(vendor)
    db.commit()
    db.refresh(vendor)
    return vendor


def login_vendor(db: Session, data: VendorLogin) -> str:
    vendor = db.query(Vendor).filter(Vendor.email == data.email.lower()).first()
    password_valid = False
    if vendor:
        try:
            password_valid = _verify_password(data.password, vendor.password_hash)
        except ValueError:
            password_valid = False

    if not vendor or not password_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not vendor.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vendor account is inactive.",
        )

    return create_access_token({"sub": str(vendor.id), "email": vendor.email})


def get_current_vendor(db: Session, vendor_id: str) -> Vendor:
    vendor_uuid = _parse_uuid_or_404(vendor_id, "Vendor not found.")
    vendor = db.query(Vendor).filter(Vendor.id == vendor_uuid).first()
    if not vendor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor not found.",
        )
    return vendor


def create_company(db: Session, vendor_id: str, data: CompanyCreate) -> Company:
    vendor = get_current_vendor(db, vendor_id)
    existing_company = db.query(Company).filter(Company.vendor_id == vendor.id).first()
    if existing_company:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Company already exists for this vendor.",
        )

    company = Company(
        vendor_id=vendor.id,
        company_name=data.company_name.strip(),
        address=data.address.strip(),
        city=data.city.strip(),
    )
    db.add(company)
    db.commit()
    db.refresh(company)
    return company


def get_company_by_vendor(db: Session, vendor_id: str) -> Company | None:
    vendor_uuid = _parse_uuid_or_404(vendor_id, "Vendor not found.")
    return db.query(Company).filter(Company.vendor_id == vendor_uuid).first()


def create_vendor_profile(db: Session, current_user: dict, data: VendorProfileCreate) -> dict:
    existing_vendor = _vendor_query(db).filter(Vendor.user_id == current_user["id"]).first()
    if existing_vendor:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vendor profile already exists for this user.",
        )

    vendor = _get_or_create_vendor_for_user(db, current_user)
    vendor.name = data.name.strip()
    vendor.status = "pending"
    vendor.is_active = False

    db.commit()
    vendor = _get_vendor_by_id(db, str(vendor.id))

    if vendor.user_id:
        _sync_profile_status(vendor.user_id, "pending", None)

    return _serialize_vendor(vendor)


def update_vendor_profile(db: Session, current_user: dict, data: VendorProfileUpdate) -> dict:
    # Per-section save: only fields explicitly provided in the payload are
    # written to the vendor record. Fields left as None are skipped, so a
    # vendor can save one section at a time without nulling fields in other
    # sections. The Submit for Review endpoint enforces full completeness.
    vendor = _get_or_create_vendor_for_user(db, current_user)
    _ensure_vendor_can_edit_profile(vendor)
    provided = data.model_dump(exclude_unset=True) if hasattr(data, "model_dump") else data.dict(exclude_unset=True)
    previous_status = vendor.status

    def set_text(field_name: str, value):
        text = (value or "").strip() if isinstance(value, str) else value
        if text:
            setattr(vendor, field_name, text)

    if "company_name" in provided and (provided["company_name"] or "").strip():
        clean = provided["company_name"].strip()
        vendor.name = clean
        vendor.company_name = clean
    set_text("contact_person", provided.get("contact_person"))
    # Email is the account/login identity and is read-only in the vendor profile
    # (changed only by an admin), so it is intentionally ignored here even if the
    # payload still carries it.
    set_text("phone", provided.get("phone"))
    set_text("address", provided.get("address"))
    set_text("business_type", provided.get("business_type"))
    set_text("tax_number", provided.get("tax_number"))
    set_text("service_coverage", provided.get("service_coverage"))
    if "price_range_min" in provided:
        vendor.price_range_min = provided["price_range_min"]
    if "price_range_max" in provided:
        vendor.price_range_max = provided["price_range_max"]
    set_text("pricing_model", provided.get("pricing_model"))
    set_text("payment_term", provided.get("payment_term"))
    if "lead_time_commitment" in provided:
        vendor.lead_time_commitment = _clean_optional_text(provided["lead_time_commitment"])
    if "backup_unit_available" in provided:
        vendor.backup_unit_available = provided["backup_unit_available"]
    if "years_in_operation" in provided:
        vendor.years_in_operation = provided["years_in_operation"]
    if "project_reference_count" in provided:
        vendor.project_reference_count = provided["project_reference_count"]
    if "certification_details" in provided:
        vendor.certification_details = _clean_optional_text(provided["certification_details"])
    if "project_history" in provided:
        vendor.project_history = _clean_optional_text(provided["project_history"])

    if vendor.status == "revision_requested" and provided:
        vendor.revision_updated_at = datetime.utcnow()
    vendor.is_active = False

    capability_fields = {"vehicle_type", "service_type", "capacity_unit", "fleet_count"}
    if capability_fields & provided.keys():
        if vendor.capability:
            capability = vendor.capability
        else:
            capability = VendorCapability(vendor_id=vendor.id, vehicle_type="General", service_type="General")
            db.add(capability)

        if "vehicle_type" in provided:
            cleaned = _clean_optional_text(provided["vehicle_type"])
            if cleaned:
                capability.vehicle_type = cleaned
        if "service_type" in provided:
            cleaned = _clean_optional_text(provided["service_type"])
            if cleaned:
                capability.service_type = cleaned
        if "capacity_unit" in provided:
            capability.capacity_unit = _clean_optional_text(provided["capacity_unit"])
        if "fleet_count" in provided:
            capability.fleet_count = provided["fleet_count"]

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="profile",
        entity_id=str(vendor.id),
        action="revision_saved" if vendor.status == "revision_requested" else "draft_saved",
        from_status=previous_status,
        to_status=vendor.status,
        reviewer_id=current_user["id"],
        actor_role="vendor",
        review_note=f"Saved fields: {', '.join(sorted(provided.keys())) or 'none'}.",
    )
    _commit_workflow(db)
    vendor = _get_vendor_by_id(db, str(vendor.id))

    if vendor.user_id:
        _sync_profile_status(vendor.user_id, vendor.status, vendor.submitted_for_review_at)

    return _serialize_vendor(vendor)


def submit_vendor_for_review(db: Session, current_user: dict) -> dict:
    # Explicit submission gate. The vendor signals "I am done drafting" and
    # the system stamps submitted_for_review_at. Procurement should only treat
    # a vendor as ready for qualification after this stamp is present and the
    # required documents + profile are complete.
    vendor = _get_or_create_vendor_for_user(db, current_user)
    if not (_is_vendor_draft(vendor) or vendor.status == "revision_requested"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only a draft or requested revision can be submitted for review.",
        )

    previous_status = vendor.status
    validation_state = get_vendor_validation_state(vendor)

    issues: list[str] = []
    if not validation_state["profile_complete"]:
        issues.append("Profile is missing essential fields.")
    if not validation_state["required_documents_uploaded"]:
        issues.append("Some required documents have not been uploaded yet.")
    rejected_required = [
        document.document_type
        for document in vendor.documents
        if document.document_type in REQUIRED_DOCUMENT_TYPES and document.status == "rejected"
    ]
    if rejected_required:
        issues.append(
            "Replace rejected required documents before submitting: "
            + ", ".join(_document_label(item) for item in rejected_required)
            + "."
        )
    if issues:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot submit for review. " + " ".join(issues),
        )

    if vendor.status == "revision_requested":
        profile_changed = _is_after(vendor.revision_updated_at, vendor.last_send_back_at)
        document_changed = any(
            _is_after(document.updated_at, vendor.last_send_back_at)
            for document in vendor.documents
        )
        if not profile_changed and not document_changed:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Update the requested profile data or replace a document before resubmitting.",
            )

    vendor.submitted_for_review_at = datetime.utcnow()
    vendor.status = "pending"
    vendor.submission_snapshot_json = _build_submission_snapshot(vendor)
    snapshot = vendor.submission_snapshot_json
    vendor.revision_updated_at = None
    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="submission",
        entity_id=str(vendor.id),
        action="resubmitted" if previous_status == "revision_requested" else "submitted",
        from_status=previous_status,
        to_status="pending",
        reviewer_id=current_user["id"],
        actor_role="vendor",
        review_note="Vendor explicitly submitted the qualification package.",
        snapshot_json=snapshot,
    )
    _commit_workflow(db)
    vendor = _get_vendor_by_id(db, str(vendor.id))

    if vendor.user_id:
        _sync_profile_status(vendor.user_id, vendor.status, vendor.submitted_for_review_at)

    return _serialize_vendor(vendor)


def get_vendor_profile_by_user_id(db: Session, user_id: str) -> dict:
    profile = _get_vendor_profile_row(user_id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor profile not found.",
        )

    effective_role = profile.get("role") or profile.get("requested_role")
    if effective_role != "vendor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden",
        )

    vendor = _get_or_create_vendor_for_user(db, profile)
    db.commit()
    vendor = _get_vendor_by_id(db, str(vendor.id))
    serialized_vendor = _attach_evaluation_history(db, _serialize_vendor(vendor), str(vendor.id))
    serialized_vendor["current_journey_step"] = _current_journey_step(
        vendor,
        get_vendor_validation_state(vendor),
        serialized_vendor.get("latest_evaluation"),
    )
    return _attach_review_history(db, serialized_vendor, str(vendor.id))


def list_vendor_profiles(
    db: Session,
    status_filter: str | None = None,
    search: str | None = None,
    ready_filter: bool | None = None,
    page: int = 1,
    page_size: int = 20,
    qualified_only: bool = False,
    selected_only: bool = False,
    review_queue: bool = False,
) -> dict:
    _sync_vendor_accounts_from_profiles(db)
    query = _vendor_query(db)
    if status_filter:
        query = query.filter(Vendor.status == status_filter)

    if review_queue and not qualified_only and not selected_only:
        # Stage 1 should stay focused on submissions that still need a review
        # decision from the vendor portal. Seeded benchmark rows do not submit
        # through onboarding, so they stay out of the default demo/review queue.
        # Once a vendor is approved as qualified/qualified with note, it moves
        # to Stage 2 (Ranking & Recommendation) and drops out of the default
        # review queue while remaining searchable through explicit filters and
        # detail URLs.
        query = query.filter(
            or_(
                Vendor.submitted_for_review_at.isnot(None),
                Vendor.status == "revision_requested",
            ),
            or_(
                Vendor.status != "approved",
                Vendor.qualification_status.is_(None),
                ~Vendor.qualification_status.in_(("qualified", "qualified_with_note")),
            )
        )

    if qualified_only:
        # Used by the Ranking & Recommendation page so it does not paginate
        # vendors that have not passed qualification yet. Matches the boundary
        # between Stage 1 (Review) and Stage 2 (Selection).
        query = query.filter(
            Vendor.status == "approved",
            Vendor.qualification_status.in_(("qualified", "qualified_with_note")),
        )

    if selected_only:
        # Used by Stage 3 (Evaluation) so it lists only vendors that are
        # currently operational — those selected as Preferred or kept as
        # Backup in Stage 2. Pending, rejected, and not-selected vendors do
        # not have operational data to evaluate.
        query = query.filter(
            Vendor.status == "approved",
            Vendor.qualification_status.in_(("qualified", "qualified_with_note")),
            Vendor.selection_status.in_(("preferred", "consider_with_caution")),
        )

    normalized_search = (search or "").strip().lower()
    if normalized_search:
        like_pattern = f"%{normalized_search}%"
        query = query.filter(
            (Vendor.name.ilike(like_pattern))
            | (Vendor.company_name.ilike(like_pattern))
            | (Vendor.contact_person.ilike(like_pattern))
            | (Vendor.email.ilike(like_pattern))
        )

    safe_page_size = max(1, min(page_size, 100))
    safe_page = max(1, page)

    ordered_query = query.order_by(Vendor.created_at.desc())

    if ready_filter is None:
        total = query.count()
        vendors = (
            ordered_query
            .offset((safe_page - 1) * safe_page_size)
            .limit(safe_page_size)
            .all()
        )
    else:
        filtered_vendors = [
            vendor
            for vendor in ordered_query.all()
            if bool(get_vendor_validation_state(vendor)["ready_for_evaluation"]) is ready_filter
        ]
        total = len(filtered_vendors)
        vendors = filtered_vendors[(safe_page - 1) * safe_page_size : safe_page * safe_page_size]

    serialized_vendors = [_serialize_vendor_summary(vendor) for vendor in vendors]
    total_pages = (total + safe_page_size - 1) // safe_page_size if total else 0

    return {
        "items": serialized_vendors,
        "total": total,
        "page": safe_page,
        "page_size": safe_page_size,
        "total_pages": total_pages,
        "has_next": safe_page < total_pages,
        "has_previous": safe_page > 1 and total_pages > 0,
    }


def get_vendor_profile_by_id(db: Session, vendor_id: str) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    serialized_vendor = _attach_evaluation_history(db, _serialize_vendor(vendor), vendor_id)
    serialized_vendor["current_journey_step"] = _current_journey_step(
        vendor,
        get_vendor_validation_state(vendor),
        serialized_vendor.get("latest_evaluation"),
    )
    return _attach_review_history(db, serialized_vendor, vendor_id)


def upload_vendor_document(
    db: Session,
    vendor_id: str,
    current_user: dict,
    payload: VendorDocumentCreate,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    if vendor.user_id != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only upload documents for your own vendor profile.",
        )

    if not (_is_vendor_draft(vendor) or vendor.status in {"revision_requested", "approved"}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Documents are read-only while this vendor is submitted, on hold, or rejected.",
        )

    document_type = _normalize_document_type(payload.document_type)
    existing_document = next(
        (document for document in vendor.documents if document.document_type == document_type),
        None,
    )

    if existing_document:
        previous_status = existing_document.status
        existing_document.file_url = payload.file_url
        existing_document.status = "pending"
        existing_document.evidence_status = "uploaded"
        existing_document.reject_reason = None
        existing_document.reviewed_by = None
        existing_document.reviewed_at = None
        existing_document.resubmission_count = int(existing_document.resubmission_count or 0) + 1
        document = existing_document
    else:
        previous_status = None
        document = VendorDocument(
            vendor_id=vendor.id,
            document_type=document_type,
            file_url=payload.file_url,
            status="pending",
            evidence_status="uploaded",
        )
        db.add(document)

    if vendor.status == "revision_requested":
        vendor.revision_updated_at = datetime.utcnow()
        vendor.is_active = False
    elif vendor.status == "approved" and document_type in get_required_documents_for_vendor(vendor):
        _enter_compliance_review(vendor)

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="document",
        entity_id=str(document.id) if document.id else f"{vendor.id}:{document_type}",
        action="resubmitted" if existing_document else "uploaded",
        from_status=previous_status,
        to_status="pending",
        reviewer_id=current_user["id"],
        actor_role="vendor",
        review_note="Vendor uploaded or updated a document.",
        evidence_status=document.evidence_status,
    )

    _commit_workflow(db)
    db.refresh(document)

    if vendor.user_id:
        _sync_profile_status(vendor.user_id, vendor.status, vendor.submitted_for_review_at)

    return _serialize_document(document)


def _enter_compliance_review(vendor: Vendor) -> None:
    if vendor.qualification_status != "compliance_review":
        vendor.pre_compliance_qualification_status = vendor.qualification_status or "qualified"
        vendor.pre_compliance_operational_status = vendor.operational_status or "inactive"
    vendor.qualification_status = "compliance_review"
    vendor.operational_status = "suspended"
    vendor.is_active = False


def _restore_compliance_state_if_ready(vendor: Vendor) -> None:
    if vendor.qualification_status != "compliance_review":
        return
    documents_by_type = {document.document_type: document for document in vendor.documents}
    if any(
        document_type not in documents_by_type
        or documents_by_type[document_type].status not in VERIFIED_DOCUMENT_STATUSES
        for document_type in get_required_documents_for_vendor(vendor)
    ):
        return
    vendor.qualification_status = vendor.pre_compliance_qualification_status or "qualified"
    vendor.operational_status = vendor.pre_compliance_operational_status or "inactive"
    vendor.is_active = vendor.operational_status == "active"
    vendor.pre_compliance_qualification_status = None
    vendor.pre_compliance_operational_status = None


def _ensure_document_review_allowed(vendor: Vendor) -> None:
    if vendor.status == "approved":
        return
    _ensure_active_review_submission(vendor)


def list_vendor_documents(db: Session, vendor_id: str) -> list[dict]:
    vendor = _get_vendor_by_id(db, vendor_id)
    sorted_documents = sorted(
        vendor.documents,
        key=lambda item: DOCUMENT_TYPE_ORDER.index(item.document_type)
        if item.document_type in DOCUMENT_TYPE_ORDER
        else len(DOCUMENT_TYPE_ORDER),
    )
    return [_serialize_document(document) for document in sorted_documents]


def approve_vendor_document(db: Session, vendor_id: str, document_id: str, reviewer_user_id: str) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    _ensure_document_review_allowed(vendor)
    document = _get_vendor_document_by_id(vendor, document_id)

    previous_status = document.status
    document.status = "verified"
    document.evidence_status = "accepted"
    document.reject_reason = None
    document.reviewed_by = reviewer_user_id
    document.reviewed_at = datetime.utcnow()
    _restore_compliance_state_if_ready(vendor)

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="document",
        entity_id=str(document.id),
        action="approved",
        from_status=previous_status,
        to_status=document.status,
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note="Document approved during vendor verification.",
        evidence_status=document.evidence_status,
    )

    _commit_workflow(db)
    db.refresh(document)

    return _serialize_document(document)


def reject_vendor_document(
    db: Session,
    vendor_id: str,
    document_id: str,
    reviewer_user_id: str,
    reason: str,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    _ensure_document_review_allowed(vendor)
    document = _get_vendor_document_by_id(vendor, document_id)

    previous_vendor_status = vendor.status
    previous_status = document.status
    if vendor.status != "approved":
        _move_vendor_to_revision(vendor, reason.strip())
    document.status = "rejected"
    document.evidence_status = "rejected"
    document.reject_reason = reason.strip()
    document.reviewed_by = reviewer_user_id
    document.reviewed_at = datetime.utcnow()
    if vendor.status == "approved" and document.document_type in get_required_documents_for_vendor(vendor):
        _enter_compliance_review(vendor)

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="document",
        entity_id=str(document.id),
        action="rejected",
        from_status=previous_status,
        to_status=document.status,
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note="Document rejected during vendor verification.",
        reject_reason=document.reject_reason,
        evidence_status=document.evidence_status,
    )
    if previous_vendor_status != "approved":
        _log_review_event(
            db,
            vendor_id=str(vendor.id),
            entity_type="profile",
            entity_id=str(vendor.id),
            action="revision_requested",
            from_status=previous_vendor_status,
            to_status=vendor.status,
            reviewer_id=reviewer_user_id,
            actor_role="procurement",
            review_note=reason.strip(),
            reject_reason=reason.strip(),
            snapshot_json=vendor.submission_snapshot_json,
        )

    _commit_workflow(db)
    db.refresh(document)

    if previous_vendor_status != "approved" and vendor.user_id:
        _sync_vendor_review_state(vendor.user_id, vendor.status, reviewer_user_id, reason.strip())

    return _serialize_document(document)


def approve_vendor_profile(db: Session, vendor_id: str, reviewer_user_id: str | None = None) -> dict:
    # Thin wrapper kept for backward compatibility with the legacy /approve endpoint.
    # All approval logic lives in review_vendor_profile so there is a single decision pipeline.
    payload = VendorProfileDecisionRequest(action="accept", reason=None)
    return review_vendor_profile(db, vendor_id, payload, reviewer_user_id or "")


def reject_vendor_profile(db: Session, vendor_id: str, reviewer_user_id: str | None = None) -> dict:
    # Thin wrapper kept for backward compatibility with the legacy /reject endpoint.
    payload = VendorProfileDecisionRequest(
        action="reject",
        reason="Vendor profile rejected during procurement review.",
    )
    return review_vendor_profile(db, vendor_id, payload, reviewer_user_id or "")


def _clear_selection_state(vendor: Vendor) -> None:
    # Invariant: a vendor that is no longer qualified cannot retain a selection
    # decision. Without this, badges stay stale and the ranking page may show a
    # vendor as Preferred even after procurement holds or rejects them.
    vendor.selection_status = None
    vendor.selection_score = None
    vendor.selection_recommendation = None


MAX_VENDOR_REVISIONS = 3


def _move_vendor_to_revision(vendor: Vendor, reason: str, *, increment: bool = True) -> None:
    current_revisions = int(getattr(vendor, "revision_count", 0) or 0)
    if increment and current_revisions >= MAX_VENDOR_REVISIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Vendor has already exhausted the maximum {MAX_VENDOR_REVISIONS} revision rounds. "
                "The only remaining decisions are Qualify or Disqualify."
            ),
        )
    vendor.status = "revision_requested"
    vendor.is_active = False
    vendor.qualification_status = "not_qualified"
    vendor.operational_status = "inactive"
    vendor.review_note = reason
    if increment:
        vendor.revision_count = current_revisions + 1
    vendor.last_send_back_reason = reason
    vendor.last_send_back_at = datetime.utcnow()
    vendor.revision_updated_at = None
    vendor.submitted_for_review_at = None
    _clear_selection_state(vendor)


def request_vendor_document_revision(
    db: Session,
    vendor_id: str,
    document_type: str,
    payload: VendorDocumentReviewRequest,
    reviewer_user_id: str,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    _ensure_active_review_submission(vendor)
    normalized_type = _normalize_document_type(document_type)
    document = next(
        (item for item in vendor.documents if item.document_type == normalized_type),
        None,
    )
    previous_vendor_status = vendor.status
    previous_document_status = document.status if document else None
    reason = payload.reason.strip()

    if payload.action == "reject" and document is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A missing document cannot be rejected; request its upload instead.",
        )

    _move_vendor_to_revision(vendor, reason)

    if document:
        document.status = "rejected"
        document.evidence_status = "rejected"
        document.reject_reason = reason
        document.reviewed_by = reviewer_user_id
        document.reviewed_at = datetime.utcnow()

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="document",
        entity_id=str(document.id) if document else f"{vendor.id}:{normalized_type}",
        action="rejected" if payload.action == "reject" else "revision_requested",
        from_status=previous_document_status,
        to_status="rejected" if document else "missing",
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note=reason,
        reject_reason=reason if document else None,
        evidence_status=document.evidence_status if document else "missing",
        snapshot_json=vendor.submission_snapshot_json,
    )
    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="profile",
        entity_id=str(vendor.id),
        action="revision_requested",
        from_status=previous_vendor_status,
        to_status=vendor.status,
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note=reason,
        reject_reason=reason,
        snapshot_json=vendor.submission_snapshot_json,
    )
    _commit_workflow(db)
    vendor = _get_vendor_by_id(db, vendor_id)
    if vendor.user_id:
        _sync_vendor_review_state(vendor.user_id, vendor.status, reviewer_user_id, reason)
    return _serialize_vendor(vendor)


WASTE_SERVICE_KEYWORDS = ("rwm", "waste", "sampah")
HAZARDOUS_SERVICE_KEYWORDS = ("b3", "residu", "limbah")


def _vendor_service_keyword_match(vendor: Vendor, keywords: tuple[str, ...]) -> bool:
    if not vendor.capability:
        return False
    service_type = (vendor.capability.service_type or "").lower()
    return any(keyword in service_type for keyword in keywords)


def get_required_documents_for_vendor(vendor: Vendor) -> tuple[str, ...]:
    # Base required documents apply to every vendor. Domain-specific compliance
    # documents are added when the declared service type implies a regulated
    # activity:
    #   - waste hauling (RWM)   -> Izin Angkut Sampah DLH (UU No. 18/2008)
    #   - hazardous waste / B3  -> Sertifikasi Pengelolaan Limbah
    documents = list(REQUIRED_DOCUMENT_TYPES)
    if _vendor_service_keyword_match(vendor, WASTE_SERVICE_KEYWORDS):
        documents.append("IZIN_ANGKUT_SAMPAH_DLH")
    if _vendor_service_keyword_match(vendor, HAZARDOUS_SERVICE_KEYWORDS):
        documents.append("SERTIFIKASI_PENGELOLAAN_LIMBAH")
    return tuple(documents)


def compute_qualification_score(vendor: Vendor) -> dict:
    # AHP-style qualification scoring (0-100) used as decision support at the
    # Vendor Review stage. No ML is involved here on purpose — qualification is
    # a deterministic compliance gate. The three weights mirror the AHP
    # hierarchy: documents (50%) > profile (30%) > compliance signals (20%).
    documents_by_type = {document.document_type: document for document in vendor.documents}
    required_documents = get_required_documents_for_vendor(vendor)
    total_required = len(required_documents) or 1
    verified_required = sum(
        1
        for document_type in required_documents
        if document_type in documents_by_type
        and documents_by_type[document_type].status in VERIFIED_DOCUMENT_STATUSES
    )

    document_score = round((verified_required / total_required) * 50, 1)

    validation_state = get_vendor_validation_state(vendor)
    profile_score = 30.0 if validation_state["profile_complete"] else 0.0

    compliance_score = 0.0
    compliance_items: list[dict] = []

    has_tax = bool((vendor.tax_number or "").strip())
    compliance_score += 5.0 if has_tax else 0.0
    compliance_items.append({
        "code": "tax_number_on_file",
        "label": "Tax number on file",
        "earned": 5.0 if has_tax else 0.0,
        "max": 5.0,
        "passed": has_tax,
    })

    nib_document = documents_by_type.get("NIB_OSS")
    nib_verified = bool(nib_document and nib_document.status in VERIFIED_DOCUMENT_STATUSES)
    compliance_score += 5.0 if nib_verified else 0.0
    compliance_items.append({
        "code": "business_license_verified",
        "label": "Business License (NIB/OSS) verified",
        "earned": 5.0 if nib_verified else 0.0,
        "max": 5.0,
        "passed": nib_verified,
    })

    handles_waste = _vendor_service_keyword_match(vendor, WASTE_SERVICE_KEYWORDS)
    if handles_waste:
        dlh_document = documents_by_type.get("IZIN_ANGKUT_SAMPAH_DLH")
        dlh_verified = bool(dlh_document and dlh_document.status in VERIFIED_DOCUMENT_STATUSES)
        compliance_score += 10.0 if dlh_verified else 0.0
        compliance_items.append({
            "code": "dlh_permit_verified",
            "label": "DLH waste hauling permit verified (regulated activity)",
            "earned": 10.0 if dlh_verified else 0.0,
            "max": 10.0,
            "passed": dlh_verified,
        })
    else:
        years = vendor.years_in_operation or 0
        has_cert = bool((vendor.certification_details or "").strip())
        track_record_score = 10.0 if years >= 2 else (5.0 if has_cert else 0.0)
        compliance_score += track_record_score
        compliance_items.append({
            "code": "track_record_or_certification",
            "label": "Operating track record or certification on file",
            "earned": track_record_score,
            "max": 10.0,
            "passed": track_record_score >= 10.0,
        })

    compliance_score = min(round(compliance_score, 1), 20.0)
    total = round(document_score + profile_score + compliance_score, 1)

    if total >= 85:
        recommendation_code = "ready_to_qualify"
        recommendation = "Ready to qualify"
    elif total >= 70:
        recommendation_code = "qualify_with_note"
        recommendation = "Qualify with note"
    elif total >= 50:
        recommendation_code = "needs_improvement"
        recommendation = "Needs improvement before qualification"
    else:
        recommendation_code = "significant_gaps"
        recommendation = "Significant gaps — send back or hold"

    return {
        "total": total,
        "breakdown": {
            "document_completeness": {
                "score": document_score,
                "max": 50,
                "weight": 0.50,
                "detail_code": "required_documents_verified",
                "detail_params": {
                    "verified": verified_required,
                    "total": total_required,
                },
                "detail": f"{verified_required}/{total_required} required documents verified",
            },
            "profile_completeness": {
                "score": profile_score,
                "max": 30,
                "weight": 0.30,
                "detail_code": "profile_complete"
                if validation_state["profile_complete"]
                else "profile_incomplete",
                "detail": "All essential profile fields complete"
                if validation_state["profile_complete"]
                else "Profile is missing essential fields",
            },
            "compliance_check": {
                "score": compliance_score,
                "max": 20,
                "weight": 0.20,
                "items": compliance_items,
            },
        },
        "recommendation_code": recommendation_code,
        "recommendation": recommendation,
    }


def _check_conditional_compliance(vendor: Vendor, strict: bool) -> None:
    # Qualification gate for domain-specific compliance documents (DLH permit,
    # waste management certification). Strict mode requires both uploaded and
    # verified; lenient mode (used for "qualified with note") only requires
    # uploaded and not rejected.
    conditional_required = [
        document_type
        for document_type in get_required_documents_for_vendor(vendor)
        if document_type not in REQUIRED_DOCUMENT_TYPES
    ]
    if not conditional_required:
        return

    documents_by_type = {document.document_type: document for document in vendor.documents}
    issues: list[str] = []
    for document_type in conditional_required:
        label = _document_label(document_type)
        document = documents_by_type.get(document_type)
        if document is None:
            issues.append(f"Missing compliance document: {label}.")
            continue
        if document.status == "rejected":
            issues.append(f"Compliance document was rejected and must be re-uploaded: {label}.")
        elif strict and document.status not in VERIFIED_DOCUMENT_STATUSES:
            issues.append(f"Compliance document not yet verified: {label}.")

    if issues:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Domain compliance check failed. " + " ".join(issues),
        )


def review_vendor_profile(
    db: Session,
    vendor_id: str,
    payload: VendorProfileDecisionRequest,
    reviewer_user_id: str,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    reason = (payload.reason or "").strip() or None

    if payload.action in {"accept_with_note", "hold", "reject", "send_back", "reopen"} and not reason:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reason is required for qualified with note, hold, reject, send back, or reopen action.",
        )

    previous_status = vendor.status
    if payload.action == "resume":
        if vendor.status != "on_hold":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only an on-hold review can be resumed.")
        if not vendor.submitted_for_review_at:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="The held vendor has no active submission to resume.")
        vendor.status = "pending"
        vendor.review_note = "Procurement resumed the qualification review."
    elif payload.action == "reopen":
        if vendor.status != "rejected":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only a rejected vendor can be reopened.")
        vendor.revision_count = 0
        _move_vendor_to_revision(vendor, reason, increment=False)
    else:
        _ensure_active_review_submission(vendor)
        if int(getattr(vendor, "revision_count", 0) or 0) >= MAX_VENDOR_REVISIONS and payload.action in {"hold", "send_back"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The maximum revision count was reached. Qualify or Disqualify this vendor.",
            )

    if payload.action == "accept":
        validation_state = get_vendor_validation_state(vendor)
        if not validation_state["is_vendor_valid"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Vendor is not valid for qualification. " + " ".join(validation_state["validation_issues"]),
            )
        _check_conditional_compliance(vendor, strict=True)
        vendor.status = "approved"
        vendor.is_active = True
        vendor.qualification_status = validation_state["qualification_status"]
        vendor.operational_status = vendor.operational_status or "inactive"
        vendor.review_note = "Vendor qualified after procurement review."
    elif payload.action == "accept_with_note":
        validation_state = get_vendor_validation_state(vendor)
        if not validation_state["profile_complete"] or not validation_state["documents_approved"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Vendor cannot be qualified with note until the profile and all base required documents are verified.",
            )
        _check_conditional_compliance(vendor, strict=False)
        vendor.status = "approved"
        vendor.is_active = True
        vendor.qualification_status = "qualified_with_note"
        vendor.operational_status = vendor.operational_status or "inactive"
        vendor.review_note = reason
    elif payload.action == "hold":
        vendor.status = "on_hold"
        vendor.is_active = False
        vendor.qualification_status = "not_qualified"
        vendor.operational_status = "inactive"
        vendor.review_note = reason
        _clear_selection_state(vendor)
    elif payload.action == "send_back":
        _move_vendor_to_revision(vendor, reason)
    elif payload.action == "reject":
        vendor.status = "rejected"
        vendor.is_active = False
        vendor.qualification_status = "not_qualified"
        vendor.operational_status = "inactive"
        vendor.review_note = reason
        _clear_selection_state(vendor)
    vendor.reviewed_by = reviewer_user_id
    vendor.reviewed_at = datetime.utcnow()

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="profile",
        entity_id=str(vendor.id),
        action=payload.action,
        from_status=previous_status,
        to_status=vendor.status,
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note=vendor.review_note,
        reject_reason=reason if payload.action in {"hold", "reject", "send_back"} else None,
        snapshot_json=vendor.submission_snapshot_json,
    )

    _commit_workflow(db)
    vendor = _get_vendor_by_id(db, vendor_id)

    if vendor.user_id:
        _sync_vendor_review_state(vendor.user_id, vendor.status, reviewer_user_id, reason)

    return _serialize_vendor(vendor)


def decide_vendor_selection(
    db: Session,
    vendor_id: str,
    payload: VendorSelectionDecisionRequest,
    reviewer_user_id: str,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    validation_state = get_vendor_validation_state(vendor)
    qualification_status = vendor.qualification_status or validation_state["qualification_status"]

    if (
        vendor.status != "approved"
        or qualification_status not in {"qualified", "qualified_with_note"}
        or not validation_state["profile_complete"]
        or not validation_state["documents_approved"]
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only qualified vendors can receive a selection decision.",
        )

    previous_status = vendor.selection_status or _derive_selection_state(vendor, validation_state)["selection_status"]
    vendor.selection_status = payload.selection_status
    vendor.selection_recommendation = {
        "preferred": "Selected for operation",
        "consider_with_caution": "Backup vendor",
        "not_recommended": "Not selected",
    }[payload.selection_status]
    vendor.operational_status = {
        "preferred": "active",
        "consider_with_caution": "standby",
        "not_recommended": "inactive",
    }[payload.selection_status]
    vendor.review_note = (payload.reason or vendor.review_note or "").strip() or vendor.review_note
    vendor.reviewed_by = reviewer_user_id
    vendor.reviewed_at = datetime.utcnow()

    _log_review_event(
        db,
        vendor_id=str(vendor.id),
        entity_type="selection",
        entity_id=str(vendor.id),
        action=payload.selection_status,
        from_status=previous_status,
        to_status=payload.selection_status,
        reviewer_id=reviewer_user_id,
        actor_role="procurement",
        review_note=payload.reason,
        snapshot_json=_build_submission_snapshot(vendor),
    )

    _commit_workflow(db)
    vendor = _get_vendor_by_id(db, vendor_id)
    return _serialize_vendor(vendor)

from __future__ import annotations

import re
from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin


SIM_CLASS_ALIASES = {
    "A": "SIM A",
    "A UMUM": "SIM A UMUM",
    "B1": "SIM B1",
    "BI": "SIM B1",
    "B I": "SIM B1",
    "B1 UMUM": "SIM B1 UMUM",
    "BI UMUM": "SIM B1 UMUM",
    "B I UMUM": "SIM B1 UMUM",
    "B2": "SIM B2",
    "BII": "SIM B2",
    "B II": "SIM B2",
    "B2 UMUM": "SIM B2 UMUM",
    "BII UMUM": "SIM B2 UMUM",
    "B II UMUM": "SIM B2 UMUM",
    "C": "SIM C",
}

SIM_COMPATIBILITY = {
    "SIM A": {"SIM A", "SIM A UMUM", "SIM B1", "SIM B1 UMUM", "SIM B2", "SIM B2 UMUM"},
    "SIM A UMUM": {"SIM A UMUM", "SIM B1 UMUM", "SIM B2 UMUM"},
    "SIM B1": {"SIM B1", "SIM B1 UMUM", "SIM B2", "SIM B2 UMUM"},
    "SIM B1 UMUM": {"SIM B1 UMUM", "SIM B2 UMUM"},
    "SIM B2": {"SIM B2", "SIM B2 UMUM"},
    "SIM B2 UMUM": {"SIM B2 UMUM"},
    "SIM C": {"SIM C"},
}

VEHICLE_SIM_DEFAULTS = {
    "motor": "SIM C",
    "pickup": "SIM A",
    "van": "SIM A",
    "truck": "SIM B1",
    "box_truck": "SIM B1",
    "dump_truck": "SIM B1",
    "compactor_truck": "SIM B1",
}

# SIM classes that are legally permitted to drive a pickup truck.
# SIM C (motorcycle-only) is excluded.
PICKUP_COMPATIBLE_SIM_CLASSES = {
    "SIM A", "SIM A UMUM",
    "SIM B1", "SIM B1 UMUM",
    "SIM B2", "SIM B2 UMUM",
}

EMPTY_SIM_MANUAL_CHECKS = {
    "document_is_sim": False,
    "number_matches": False,
    "class_matches": False,
    "expiry_matches": False,
    "sim_not_expired": False,
}

SIM_DOCUMENT_TITLE_PATTERNS = (
    r"\bSURAT\s+IZIN\s+MENGEMUDI\b",
    r"\bDRIVING\s+LICEN[CS]E\b",
)

SIM_DOCUMENT_POLICE_PATTERNS = (
    r"\bKEPOLISIAN(?:\s+NEGARA)?\b",
    r"\bPOLRI\b",
    r"\bPOLRES\b",
    r"\bPOLDA\b",
    r"\bDITLANTAS\b",
)

SIM_DOCUMENT_FIELD_PATTERNS = {
    "name": r"\b(?:NAMA|NAME)\b",
    "birth": r"\b(?:TEMPAT\s*/?\s*TGL\s+LAHIR|TEMPAT\s+LAHIR|TGL\.?\s+LAHIR|LAHIR|BIRTH)\b",
    "address": r"\b(?:ALAMAT|ADDRESS)\b",
    "blood_type": r"\b(?:GOL(?:ONGAN)?\.?\s*DARAH|BLOOD\s+TYPE)\b",
    "gender": r"\b(?:JENIS\s+KELAMIN|SEX)\b",
    "occupation": r"\b(?:PEKERJAAN|OCCUPATION)\b",
    "province": r"\b(?:PROVINSI|PROVINCE)\b",
    "validity": r"\b(?:BERLAKU|VALID\s+UNTIL|EXPIR(?:Y|ES))\b",
    "number": r"\b(?:NO\.?|NOMOR|NUMBER)\b",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _today() -> date:
    return date.today()


def normalize_vehicle_type(value: str | None) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "_", str(value or "").strip().lower()).strip("_")
    aliases = {
        "boxtruck": "box_truck",
        "dumptruck": "dump_truck",
        "compactortruck": "compactor_truck",
        "motorbike": "motor",
    }
    return aliases.get(normalized, normalized)


def normalize_sim_class(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = re.sub(r"\s+", " ", str(value).upper().replace("SIM", "")).strip()
    cleaned = cleaned.replace("B 1", "B1").replace("B 2", "B2")
    return SIM_CLASS_ALIASES.get(cleaned)


def required_sim_for_vehicle(vehicle_type: str | None, configured: str | None = None) -> str:
    return normalize_sim_class(configured) or VEHICLE_SIM_DEFAULTS.get(
        normalize_vehicle_type(vehicle_type),
        "SIM A",
    )


def is_sim_compatible(sim_class: str | None, required_sim_class: str | None) -> bool:
    normalized_driver_class = normalize_sim_class(sim_class)
    normalized_required_class = normalize_sim_class(required_sim_class)
    if not normalized_driver_class or not normalized_required_class:
        return False
    return normalized_driver_class in SIM_COMPATIBILITY.get(
        normalized_required_class,
        {normalized_required_class},
    )


def is_pickup_compatible(sim_class: str | None) -> bool:
    """Return True when *sim_class* is legally allowed to drive a pickup."""
    normalized = normalize_sim_class(sim_class)
    return normalized is not None and normalized in PICKUP_COMPATIBLE_SIM_CLASSES


def _sim_class_from_vehicle_description(upper_text: str) -> str | None:
    if re.search(
        r"\b(?:MOBIL\s+PENUM\s*PANG\s+PRIBADI|PASSENGER\s+CAR\s*/?\s*PERSONAL\s+GOODS)\b",
        upper_text,
    ):
        return "SIM A"
    if re.search(r"\b(?:SEPEDA\s+MOTOR|MOTORCYCLE)\b", upper_text):
        return "SIM C"
    return None


def _parse_date_candidate(value: str) -> str | None:
    cleaned = value.strip().replace(".", "-").replace("/", "-")
    for date_format in ("%d-%m-%Y", "%Y-%m-%d", "%d-%m-%y"):
        try:
            parsed = datetime.strptime(cleaned, date_format).date()
            return parsed.isoformat()
        except ValueError:
            continue
    return None


def _classify_sim_document(upper_text: str) -> dict[str, Any]:
    title_markers = [
        pattern
        for pattern in SIM_DOCUMENT_TITLE_PATTERNS
        if re.search(pattern, upper_text)
    ]
    police_markers = [
        pattern
        for pattern in SIM_DOCUMENT_POLICE_PATTERNS
        if re.search(pattern, upper_text)
    ]
    field_markers = [
        name
        for name, pattern in SIM_DOCUMENT_FIELD_PATTERNS.items()
        if re.search(pattern, upper_text)
    ]
    explicit_class = bool(
        re.search(r"\bSIM\s*(?:A|C|B\s*(?:I{1,2}|1|2))(?:\s+UMUM)?\b", upper_text)
    )
    vehicle_description_class = _sim_class_from_vehicle_description(upper_text)

    # A single word, letter, or date is never enough to identify a driving
    # licence. Require an official title plus multiple licence fields, or a
    # police marker, explicit SIM class, and an even stronger field set.
    likely_sim = (
        bool(title_markers) and len(field_markers) >= 2
    ) or (
        bool(police_markers)
        and bool(explicit_class or vehicle_description_class)
        and len(field_markers) >= 3
    )
    score = min(
        100,
        (45 if title_markers else 0)
        + (20 if police_markers else 0)
        + (15 if explicit_class or vehicle_description_class else 0)
        + min(30, len(field_markers) * 6),
    )
    markers = []
    if title_markers:
        markers.append("official_title")
    if police_markers:
        markers.append("police_authority")
    if explicit_class:
        markers.append("explicit_sim_class")
    elif vehicle_description_class:
        markers.append("vehicle_class_description")
    markers.extend(field_markers)

    return {
        "document_likely_sim": likely_sim,
        "document_type": "indonesian_driving_license" if likely_sim else "unknown",
        "document_score": score,
        "document_markers": markers,
    }


def parse_sim_ocr_text(raw_text: str | None) -> dict[str, Any]:
    text = str(raw_text or "").strip()
    upper_text = re.sub(r"\s+", " ", text.upper())

    classification = _classify_sim_document(upper_text)
    if not classification["document_likely_sim"]:
        return {
            "sim_number": None,
            "sim_class": None,
            "expiry_date": None,
            "detected_name": None,
            "has_sim_keyword": bool(
                re.search(r"\bSIM\b|\bSURAT\s+IZIN\s+MENGEMUDI\b", upper_text)
            ),
            **classification,
        }

    sim_class = None
    class_match = re.search(
        r"\bSIM\s*(B\s*II|B\s*I|B2|B1|A|C)(?:\s+UMUM)?\b",
        upper_text,
    ) or re.search(
        r"\bSURAT\s+IZIN\s+MENGEMUDI\s*(B\s*II|B\s*I|B2|B1|A|C)(?:\s+UMUM)?\b",
        upper_text,
    )
    if class_match:
        matched_segment = class_match.group(0)
        class_token = re.sub(r"SURAT\s+IZIN\s+MENGEMUDI|\bSIM\b", "", matched_segment).strip()
        sim_class = normalize_sim_class(class_token)

    # New Indonesian SIM cards print the class as a large standalone letter,
    # which OCR often drops or separates from the title. The bilingual vehicle
    # description is much more consistently readable, so use it only after the
    # document has already passed the strict SIM classifier above.
    if not sim_class:
        sim_class = _sim_class_from_vehicle_description(upper_text)

    number_match = re.search(
        r"(?:NO\.?|NOMOR|NUMBER)\s*[:.-]?\s*([0-9][0-9 .-]{7,18})",
        upper_text,
    )
    standalone_number_match = re.search(
        r"(?m)^\s*(\d{10,18})(?:\s+[A-Z])?\s*$",
        text,
    )
    if number_match:
        sim_number = re.sub(r"\D", "", number_match.group(1))
    elif standalone_number_match:
        sim_number = standalone_number_match.group(1)
    else:
        sim_number = None

    date_candidates = []
    for match in re.findall(r"\b(?:\d{2}[-/.]\d{2}[-/.]\d{2,4}|\d{4}[-/.]\d{2}[-/.]\d{2})\b", upper_text):
        parsed = _parse_date_candidate(match)
        if parsed:
            date_candidates.append(parsed)

    labelled_expiry = None
    expiry_match = re.search(
        r"(?:BERLAKU(?:\s+SAMPAI|\s+S\s*/?\s*D)?|VALID\s+UNTIL|EXPIR(?:Y|ES))\s*[:.-]?\s*"
        r"(\d{2}[-/.]\d{2}[-/.]\d{2,4}|\d{4}[-/.]\d{2}[-/.]\d{2})",
        upper_text,
    )
    if expiry_match:
        labelled_expiry = _parse_date_candidate(expiry_match.group(1))

    distinct_dates = sorted(set(date_candidates))
    # Without a readable validity label, a single date is more likely to be the
    # driver's birth date. With multiple dates, the latest is the safest expiry
    # candidate on Indonesian SIM layouts (birth/issue/valid-until dates).
    inferred_expiry = distinct_dates[-1] if len(distinct_dates) >= 2 else None
    expiry_date = labelled_expiry or inferred_expiry
    expiry_source = "label" if labelled_expiry else "multiple_date_inference" if inferred_expiry else None

    name_match = re.search(
        r"(?:NAMA|NAME)\s*[:.-]?\s*([A-Z][A-Z .'’-]{2,60}?)(?=\s+(?:TEMPAT|TTL|LAHIR|JENIS|ALAMAT|ADDRESS|NO\.?|$))",
        upper_text,
    )
    detected_name = re.sub(r"\s+", " ", name_match.group(1)).strip(" .:-") if name_match else None

    return {
        "sim_number": sim_number,
        "sim_class": sim_class,
        "expiry_date": expiry_date,
        "expiry_source": expiry_source,
        "detected_name": detected_name,
        "has_sim_keyword": bool(
            re.search(r"\bSIM\b|\bSURAT\s+IZIN\s+MENGEMUDI\b", upper_text)
        ),
        **classification,
    }


def _single(table: str, filters: list[tuple[str, str, Any]], select_query: str = "*") -> dict | None:
    query = supabase_admin.table(table).select(select_query)
    for operation, column, value in filters:
        query = getattr(query, operation)(column, value)
    response = query.limit(1).execute()
    return (response.data or [None])[0]


def _rows(table: str, select_query: str = "*", *, order_by: str | None = None, desc: bool = False) -> list[dict]:
    query = supabase_admin.table(table).select(select_query)
    if order_by:
        query = query.order(order_by, desc=desc)
    return query.execute().data or []


def _profile(profile_id: str) -> dict:
    profile = _single("profiles", [("eq", "id", profile_id)])
    if not profile:
        raise HTTPException(status_code=404, detail="Driver profile not found")
    role = profile.get("requested_role") or profile.get("role")
    if role != "driver":
        raise HTTPException(status_code=400, detail="Competency verification only applies to driver accounts")
    return profile


def _driver_for_profile(profile_id: str) -> dict | None:
    return _single("drivers", [("eq", "profile_id", profile_id)])


def _effective_sim_verification(verification: dict | None) -> dict | None:
    if not verification:
        return None
    effective = dict(verification)
    raw_text = effective.get("ocr_raw_text")
    if not raw_text:
        return effective

    parsed = parse_sim_ocr_text(raw_text)
    effective.update(
        {
            "document_likely_sim": parsed.get("document_likely_sim"),
            "document_type": parsed.get("document_type"),
            "document_score": parsed.get("document_score"),
            "document_markers": parsed.get("document_markers"),
        }
    )
    # Re-evaluate OCR-only records created before the stricter classifier was
    # deployed. A deliberate administrator review remains authoritative.
    if not effective.get("verified_at"):
        if not parsed.get("document_likely_sim"):
            effective.update(
                {
                    "ocr_status": "failed",
                    "sim_number": None,
                    "sim_class": None,
                    "expiry_date": None,
                    "validation_status": "pending",
                    "validation_notes": (
                        "OCR rejected this upload because it does not contain enough "
                        "Indonesian driving-licence markers. Upload a clear SIM image or review it manually."
                    ),
                }
            )
        else:
            extraction_complete = bool(parsed.get("sim_class") and parsed.get("expiry_date"))
            if parsed.get("sim_class") and not is_pickup_compatible(parsed.get("sim_class")):
                effective.update(
                    {
                        "ocr_status": "incompatible",
                        "sim_number": parsed.get("sim_number"),
                        "sim_class": parsed.get("sim_class"),
                        "expiry_date": parsed.get("expiry_date"),
                        "validation_status": "pending",
                        "validation_notes": (
                            f"OCR mendeteksi kelas {parsed.get('sim_class')} yang tidak dapat digunakan untuk "
                            "mengendarai pickup. Kelas SIM yang diterima: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, "
                            "SIM B2, atau SIM B2 UMUM."
                        ),
                    }
                )
            else:
                effective.update(
                    {
                        "ocr_status": "completed" if extraction_complete else "manual_review",
                        "sim_number": parsed.get("sim_number"),
                        "sim_class": parsed.get("sim_class"),
                        "expiry_date": parsed.get("expiry_date"),
                        "validation_status": "pending",
                        "validation_notes": (
                            "OCR completed. Administrator final verification is required."
                            if extraction_complete
                            else "The document resembles a SIM, but one or more fields could not be read reliably. Administrator manual verification is required."
                        ),
                    }
                )
    return effective


def _derive_test_status(test: dict | None) -> str:
    if not test:
        return "not_scheduled"
    if test.get("status") == "passed" and test.get("valid_until"):
        if str(test["valid_until"]) < _today().isoformat():
            return "expired"
    return test.get("status") or "not_scheduled"


def _latest_tests_by_vehicle(profile_id: str) -> dict[str, dict]:
    response = (
        supabase_admin.table("driver_competency_tests")
        .select("*")
        .eq("profile_id", profile_id)
        .order("created_at", desc=True)
        .execute()
    )
    latest: dict[str, dict] = {}
    for row in response.data or []:
        vehicle_type = normalize_vehicle_type(row.get("vehicle_type"))
        if vehicle_type and vehicle_type not in latest:
            latest[vehicle_type] = {**row, "effective_status": _derive_test_status(row)}
    return latest


def _active_vehicle_requirements() -> list[dict]:
    rows = (
        supabase_admin.table("vehicles")
        .select("id,vehicle_code,vehicle_type,required_sim_class,active,status")
        .eq("active", True)
        .execute()
        .data
        or []
    )
    requirements: dict[str, dict] = {}
    for row in rows:
        vehicle_type = normalize_vehicle_type(row.get("vehicle_type"))
        if not vehicle_type:
            continue
        requirements.setdefault(
            vehicle_type,
            {
                "vehicle_type": vehicle_type,
                "required_sim_class": required_sim_for_vehicle(vehicle_type, row.get("required_sim_class")),
                "vehicle_codes": [],
            },
        )["vehicle_codes"].append(row.get("vehicle_code"))
    return list(requirements.values()) or [
        {"vehicle_type": "pickup", "required_sim_class": "SIM A", "vehicle_codes": []}
    ]


def _build_competency_summary(
    profile: dict,
    driver: dict | None,
    verification: dict | None,
    tests: dict[str, dict],
    requirements: list[dict],
) -> dict:
    profile_id = str(profile["id"])
    verification = _effective_sim_verification(verification)
    sim_status = (verification or {}).get("validation_status") or "pending"
    expiry_date = (verification or {}).get("expiry_date")
    sim_current = bool(expiry_date and str(expiry_date) >= _today().isoformat())
    eligible_vehicle_types = []
    requirement_results = []

    for requirement in requirements:
        vehicle_type = requirement["vehicle_type"]
        test = tests.get(vehicle_type)
        compatible = is_sim_compatible(
            (verification or {}).get("sim_class"),
            requirement["required_sim_class"],
        )
        competency_passed = bool(test and test.get("effective_status") == "passed")
        eligible = sim_status == "valid" and sim_current and compatible and competency_passed
        if eligible:
            eligible_vehicle_types.append(vehicle_type)
        requirement_results.append(
            {
                **requirement,
                "sim_compatible": compatible,
                "competency_status": test.get("effective_status") if test else "not_scheduled",
                "competency_test": test,
                "eligible": eligible,
            }
        )

    blockers = []
    if not profile.get("sim_url"):
        blockers.append("SIM document has not been uploaded")
    if sim_status != "valid":
        blockers.append("SIM has not received final valid verification")
    elif not sim_current:
        blockers.append("SIM is expired or its expiry date is missing")
    if not any(item["sim_compatible"] for item in requirement_results):
        blockers.append("SIM class is not compatible with an active company vehicle")
    if not any(item["competency_status"] == "passed" for item in requirement_results):
        blockers.append("No current vehicle competency test has been passed")
    if not eligible_vehicle_types and not blockers:
        blockers.append("No eligible company vehicle type is available")

    return {
        "profile_id": profile_id,
        "driver_id": driver.get("id") if driver else None,
        "driver_code": driver.get("driver_code") if driver else None,
        "full_name": profile.get("full_name"),
        "sim_document_url": profile.get("sim_url"),
        "sim_verification": verification,
        "latest_tests": list(tests.values()),
        "vehicle_requirements": requirement_results,
        "eligible_vehicle_types": eligible_vehicle_types,
        "approval_ready": bool(eligible_vehicle_types),
        "blockers": blockers,
    }


def get_driver_competency_summary(profile_id: str) -> dict:
    profile = _profile(profile_id)
    driver = _driver_for_profile(profile_id)
    verification = _single("driver_sim_verifications", [("eq", "profile_id", profile_id)])
    tests = _latest_tests_by_vehicle(profile_id)
    requirements = _active_vehicle_requirements()
    return _build_competency_summary(profile, driver, verification, tests, requirements)


def save_driver_sim_ocr(
    profile_id: str,
    *,
    raw_text: str,
    confidence: float | None,
    document_url: str | None,
) -> dict:
    profile = _profile(profile_id)
    effective_document_url = document_url or profile.get("sim_url")
    if not effective_document_url:
        raise HTTPException(status_code=409, detail="Upload a SIM document before running OCR")

    parsed = parse_sim_ocr_text(raw_text)
    document_likely_sim = bool(parsed.get("document_likely_sim"))
    extraction_complete = bool(
        document_likely_sim and parsed.get("sim_class") and parsed.get("expiry_date")
    )
    if not document_likely_sim:
        ocr_status = "failed"
        validation_notes = (
            "OCR rejected this upload because it does not contain enough "
            "Indonesian driving-licence markers. Upload a clear SIM image or review it manually."
        )
    elif parsed.get("sim_class") and not is_pickup_compatible(parsed.get("sim_class")):
        ocr_status = "incompatible"
        validation_notes = (
            f"OCR mendeteksi kelas {parsed.get('sim_class')} yang tidak dapat digunakan untuk "
            "mengendarai pickup. Kelas SIM yang diterima: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, "
            "SIM B2, atau SIM B2 UMUM. Jika hasil OCR salah baca, admin dapat memeriksa dokumen "
            "secara manual dan memilih kelas SIM yang benar."
        )
    elif extraction_complete:
        ocr_status = "completed"
        validation_notes = "OCR completed. Administrator final verification is required."
    else:
        ocr_status = "manual_review"
        validation_notes = (
            "The document resembles a SIM, but its class or expiry date could not be read reliably. "
            "Administrator manual verification is required."
        )
    payload = {
        "profile_id": profile_id,
        "sim_document_url": effective_document_url,
        "ocr_status": ocr_status,
        "ocr_raw_text": str(raw_text or "")[:10000],
        "ocr_confidence": round(float(confidence), 2) if confidence is not None else None,
        "sim_number": parsed.get("sim_number"),
        "sim_class": parsed.get("sim_class"),
        "expiry_date": parsed.get("expiry_date"),
        "validation_status": "pending",
        "validation_notes": validation_notes,
        "manual_checks": EMPTY_SIM_MANUAL_CHECKS,
        "verified_by": None,
        "verified_at": None,
        "updated_at": _now_iso(),
    }
    response = (
        supabase_admin.table("driver_sim_verifications")
        .upsert(payload, on_conflict="profile_id")
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=500, detail="Failed to save SIM OCR result")
    return {
        **response.data[0],
        "detected_name": parsed.get("detected_name"),
        "document_likely_sim": document_likely_sim,
        "document_type": parsed.get("document_type"),
        "document_score": parsed.get("document_score"),
        "document_markers": parsed.get("document_markers"),
    }


def review_driver_sim(profile_id: str, payload: dict, reviewer_id: str) -> dict:
    profile = _profile(profile_id)
    sim_class = normalize_sim_class(payload.get("sim_class"))
    validation_status = payload.get("validation_status")
    expiry_date = payload.get("expiry_date")
    sim_number = str(payload.get("sim_number") or "").strip()
    validation_notes = str(payload.get("validation_notes") or "").strip()
    manual_checks = payload.get("manual_checks") or {}
    if not profile.get("sim_url"):
        raise HTTPException(status_code=409, detail="A SIM document must be uploaded before saving a decision")
    missing_fields = ["final decision"] if not validation_status else []
    if not validation_notes:
        missing_fields.append("admin notes")
    if validation_status == "valid":
        missing_fields.extend(
            label
            for label, value in (
                ("SIM number", sim_number),
                ("SIM class", sim_class),
                ("expiry date", expiry_date),
            )
            if not value
        )
    if missing_fields:
        raise HTTPException(
            status_code=422,
            detail=f"Complete all SIM decision fields: {', '.join(missing_fields)}",
        )
    if validation_status == "valid":
        if sim_class and not is_pickup_compatible(sim_class):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Kelas {sim_class} tidak dapat digunakan untuk mengendarai pickup. "
                    "Kelas SIM yang diterima: SIM A, SIM A UMUM, SIM B1, SIM B1 UMUM, SIM B2, atau SIM B2 UMUM."
                ),
            )
        incomplete_checks = [
            label
            for key, label in (
                ("document_is_sim", "document is a SIM"),
                ("number_matches", "SIM number matches"),
                ("class_matches", "SIM class matches"),
                ("expiry_matches", "expiry date matches"),
                ("sim_not_expired", "SIM is not expired"),
            )
            if manual_checks.get(key) is not True
        ]
        if incomplete_checks:
            raise HTTPException(
                status_code=422,
                detail=f"Complete all manual verification checks: {', '.join(incomplete_checks)}",
            )
        if str(expiry_date) < _today().isoformat():
            raise HTTPException(status_code=422, detail="A valid non-expired SIM expiry date is required")

    existing = _single("driver_sim_verifications", [("eq", "profile_id", profile_id)]) or {}
    update_payload = {
        "profile_id": profile_id,
        "sim_document_url": profile.get("sim_url"),
        "ocr_status": existing.get("ocr_status") or "manual_review",
        "sim_number": sim_number,
        "sim_class": sim_class,
        "expiry_date": expiry_date,
        "validation_status": validation_status,
        "validation_notes": validation_notes,
        "manual_checks": manual_checks,
        "verified_by": reviewer_id,
        "verified_at": _now_iso(),
        "updated_at": _now_iso(),
    }
    response = (
        supabase_admin.table("driver_sim_verifications")
        .upsert(update_payload, on_conflict="profile_id")
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=500, detail="Failed to save SIM verification")
    return get_driver_competency_summary(profile_id)


def schedule_competency_test(profile_id: str, payload: dict, assessor_id: str) -> dict:
    _profile(profile_id)
    verification = _single("driver_sim_verifications", [("eq", "profile_id", profile_id)])
    if not verification or verification.get("validation_status") != "valid":
        raise HTTPException(status_code=409, detail="Verify the driver's SIM as valid before scheduling a competency test")

    vehicle_type = normalize_vehicle_type(payload.get("vehicle_type"))
    if not vehicle_type:
        raise HTTPException(status_code=422, detail="vehicle_type is required")
    driver = _driver_for_profile(profile_id)
    row = {
        "profile_id": profile_id,
        "driver_id": driver.get("id") if driver else None,
        "vehicle_type": vehicle_type,
        "status": "scheduled",
        "scheduled_at": payload.get("scheduled_at"),
        "test_location": payload.get("test_location"),
        "assessor_name": payload.get("assessor_name"),
        "contact_phone": payload.get("contact_phone"),
        "assessor_id": assessor_id,
        "notes": payload.get("notes"),
        "updated_at": _now_iso(),
    }
    response = supabase_admin.table("driver_competency_tests").insert(row).execute()
    if not response.data:
        raise HTTPException(status_code=500, detail="Failed to schedule competency test")
    return get_driver_competency_summary(profile_id)


def record_competency_test_result(test_id: str, payload: dict, reviewer_id: str) -> dict:
    test = _single("driver_competency_tests", [("eq", "id", test_id)])
    if not test:
        raise HTTPException(status_code=404, detail="Competency test not found")

    status = payload.get("status")
    if status == "passed" and not payload.get("valid_until"):
        raise HTTPException(status_code=422, detail="valid_until is required for a passed test")
    if status == "passed" and str(payload.get("valid_until")) < _today().isoformat():
        raise HTTPException(status_code=422, detail="valid_until must be today or later")

    update_payload = {
        key: value
        for key, value in payload.items()
        if key in {"status", "test_date", "score", "valid_until", "notes", "evidence_urls"}
    }
    update_payload.update(
        {
            "reviewed_by": reviewer_id,
            "reviewed_at": _now_iso(),
            "updated_at": _now_iso(),
        }
    )
    response = (
        supabase_admin.table("driver_competency_tests")
        .update(update_payload)
        .eq("id", test_id)
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=500, detail="Failed to save competency test result")
    return get_driver_competency_summary(test["profile_id"])


def assert_driver_approval_ready(profile_id: str) -> dict:
    summary = get_driver_competency_summary(profile_id)
    if not summary["approval_ready"]:
        detail = "; ".join(summary["blockers"][:3])
        raise HTTPException(
            status_code=409,
            detail=f"Driver cannot be approved yet: {detail}",
        )
    return summary


def get_route_eligibility(driver: dict, vehicle: dict | None) -> dict:
    vehicle = vehicle or {}
    vehicle_type = normalize_vehicle_type(vehicle.get("vehicle_type"))
    # Legacy routes/tests without a configured vehicle type are not blocked. New
    # vehicle records always carry this field and therefore use the hard gate.
    if not vehicle_type:
        return {"eligible": True, "status": "legacy_unconfigured", "blockers": []}
    profile_id = driver.get("profile_id")
    if not profile_id:
        return {"eligible": False, "status": "missing_profile", "blockers": ["Driver account is not linked"]}

    summary = get_driver_competency_summary(str(profile_id))
    required_sim = required_sim_for_vehicle(vehicle_type, vehicle.get("required_sim_class"))
    verification = summary.get("sim_verification") or {}
    tests = {
        normalize_vehicle_type(item.get("vehicle_type")): item
        for item in summary.get("latest_tests") or []
    }
    test = tests.get(vehicle_type)
    blockers = []
    if verification.get("validation_status") != "valid":
        blockers.append("SIM is not verified as valid")
    if not verification.get("expiry_date") or str(verification.get("expiry_date")) < _today().isoformat():
        blockers.append("SIM is expired or missing an expiry date")
    if not is_sim_compatible(verification.get("sim_class"), required_sim):
        blockers.append(f"SIM is not compatible with {required_sim}")
    if not test or test.get("effective_status") != "passed":
        blockers.append(f"Competency for {vehicle_type.replace('_', ' ').title()} is not active")
    return {
        "eligible": not blockers,
        "status": "eligible" if not blockers else "ineligible",
        "vehicle_type": vehicle_type,
        "required_sim_class": required_sim,
        "sim_class": verification.get("sim_class"),
        "competency_status": test.get("effective_status") if test else "not_scheduled",
        "blockers": blockers,
    }


def assert_driver_route_eligible(driver: dict, vehicle: dict | None) -> dict:
    eligibility = get_route_eligibility(driver, vehicle)
    if not eligibility["eligible"]:
        detail = "; ".join(eligibility["blockers"])
        raise HTTPException(
            status_code=409,
            detail=f"Driver cannot be assigned to this vehicle: {detail}",
        )
    return eligibility


def list_competency_monitoring() -> list[dict]:
    profiles = [
        row
        for row in _rows("profiles", "id,full_name,phone,site,status,role,requested_role,sim_url", order_by="full_name")
        if (row.get("role") == "driver" or row.get("requested_role") == "driver")
    ]
    drivers = _rows("drivers", "id,profile_id,driver_code,status")
    driver_by_profile = {str(row.get("profile_id")): row for row in drivers if row.get("profile_id")}
    verifications = _rows("driver_sim_verifications")
    verification_by_profile = {
        str(row.get("profile_id")): row
        for row in verifications
        if row.get("profile_id")
    }
    all_tests = _rows("driver_competency_tests", order_by="created_at", desc=True)
    latest_tests_by_profile: dict[str, dict[str, dict]] = {}
    for test in all_tests:
        profile_key = str(test.get("profile_id") or "")
        vehicle_type = normalize_vehicle_type(test.get("vehicle_type"))
        if not profile_key or not vehicle_type:
            continue
        profile_tests = latest_tests_by_profile.setdefault(profile_key, {})
        if vehicle_type not in profile_tests:
            profile_tests[vehicle_type] = {
                **test,
                "effective_status": _derive_test_status(test),
            }
    requirements = _active_vehicle_requirements()
    route_rows = _rows("routes", "id,driver_id,route_status")
    route_ids = [row["id"] for row in route_rows]
    issues = []
    if route_ids:
        issues = (
            supabase_admin.table("issues")
            .select("id,route_id,severity,issue_type")
            .in_("route_id", route_ids)
            .execute()
            .data
            or []
        )
    issues_by_route: dict[str, list[dict]] = {}
    for issue in issues:
        issues_by_route.setdefault(str(issue.get("route_id")), []).append(issue)

    result = []
    for profile in profiles:
        driver = driver_by_profile.get(str(profile["id"]))
        driver_routes = [row for row in route_rows if driver and row.get("driver_id") == driver.get("id")]
        driver_issues = [issue for row in driver_routes for issue in issues_by_route.get(str(row["id"]), [])]
        profile_key = str(profile["id"])
        summary = _build_competency_summary(
            profile,
            driver,
            verification_by_profile.get(profile_key),
            latest_tests_by_profile.get(profile_key, {}),
            requirements,
        )
        result.append(
            {
                "profile_id": profile["id"],
                "driver_id": driver.get("id") if driver else None,
                "driver_code": driver.get("driver_code") if driver else None,
                "full_name": profile.get("full_name"),
                "phone": profile.get("phone"),
                "site": profile.get("site"),
                "account_status": profile.get("status"),
                "driver_status": driver.get("status") if driver else "pending_approval",
                "sim_verification": summary.get("sim_verification"),
                "latest_tests": summary.get("latest_tests"),
                "eligible_vehicle_types": summary.get("eligible_vehicle_types"),
                "approval_ready": summary.get("approval_ready"),
                "blockers": summary.get("blockers"),
                "performance": {
                    "total_routes": len(driver_routes),
                    "completed_routes": sum(1 for row in driver_routes if row.get("route_status") == "completed"),
                    "active_routes": sum(1 for row in driver_routes if row.get("route_status") in {"pending_driver_confirmation", "confirmed", "in_progress", "pickup_completed"}),
                    "issue_count": len(driver_issues),
                    "severe_issue_count": sum(1 for issue in driver_issues if str(issue.get("severity")).lower() in {"high", "critical"}),
                },
            }
        )
    return result

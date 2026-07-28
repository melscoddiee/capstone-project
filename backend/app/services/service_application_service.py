from __future__ import annotations

import calendar
import hashlib
import json
import time
from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from postgrest.exceptions import APIError

from app.core.supabase_client import supabase_admin
from app.schemas.service_application import ServiceApplicationCreate
from app.services.payments.mayar_client import MayarClient, is_mayar_enabled


QUERY_RETRY_ATTEMPTS = 3
QUERY_RETRY_DELAY_SECONDS = 0.35

NON_ORGANIC_PACKAGE_CATALOG = {
    "medium_40l": {
        "customer_label": "Non-organic Set M",
        "container_count": 2,
        "container_size_type": "M",
        "capacity_equivalent_m": 2,
        "frequency_per_week": 1,
        "price_idr": 150_000,
    },
    "large_120l": {
        "customer_label": "Non-organic Set L",
        "container_count": 2,
        "container_size_type": "L",
        "capacity_equivalent_m": 4,
        "frequency_per_week": 1,
        "price_idr": 175_000,
    },
    "extra_large_200l": {
        "customer_label": "Non-organic Set XL",
        "container_count": 1,
        "container_size_type": "XL",
        "capacity_equivalent_m": 12,
        "frequency_per_week": 1,
        "price_idr": 295_000,
        "note": "Bin price excluded",
    },
}
ORGANIC_PACKAGE_CATALOG = {
    "bucket_1": {"customer_label": "Organic 30L", "bucket_20l": 1, "frequency_per_week": 3, "price_idr": 150_000},
    "bucket_2": {"customer_label": "Organic 40L", "bucket_20l": 2, "frequency_per_week": 3, "price_idr": 300_000},
    "bucket_3": {"customer_label": "Organic 60L", "bucket_20l": 3, "frequency_per_week": 3, "price_idr": 450_000},
    "bucket_4": {"customer_label": "Organic 80L", "bucket_20l": 4, "frequency_per_week": 3, "price_idr": 600_000},
    "bucket_5": {"customer_label": "Organic 100L", "bucket_20l": 5, "frequency_per_week": 3, "price_idr": 750_000},
}


def _execute_with_retry(query, action_label: str):
    last_error = None

    for attempt in range(1, QUERY_RETRY_ATTEMPTS + 1):
        try:
            return query.execute()
        except (httpx.HTTPError, TimeoutError) as error:
            last_error = error
            if attempt == QUERY_RETRY_ATTEMPTS:
                break
            time.sleep(QUERY_RETRY_DELAY_SECONDS * attempt)

    raise HTTPException(
        status_code=503,
        detail=f"Temporary data service issue while {action_label}. Please try again.",
    ) from last_error


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _epoch_millis_to_iso(value) -> str | None:
    if value in (None, ""):
        return None
    try:
        return datetime.fromtimestamp(int(value) / 1000, tz=timezone.utc).isoformat()
    except (TypeError, ValueError, OSError):
        return None


def _safe_int(value, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _today_iso() -> str:
    return date.today().isoformat()


WEEKDAY_INDEX_BY_NAME = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}


def _parse_iso_date(value) -> date | None:
    if not value:
        return None
    try:
        return datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _add_months(value: date, months: int) -> date:
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def _subscription_date_range(application: dict) -> tuple[str, str]:
    start_date = (
        _parse_iso_date(application.get("preferred_start_date"))
        or _parse_iso_date(application.get("paid_at"))
        or date.today()
    )
    months = max(int(application.get("subscription_months") or 6), 6)
    end_date = _add_months(start_date, months)
    return start_date.isoformat(), end_date.isoformat()


def _derive_service_type(payload: dict) -> str:
    has_non_organic = payload.get("non_organic_package") != "none"
    has_organic = payload.get("organic_package") != "none"

    if has_non_organic and has_organic:
        return "mixed"
    if has_organic:
        return "organic"
    return "anorganic"


def _non_organic_profile(payload: dict) -> dict | None:
    return NON_ORGANIC_PACKAGE_CATALOG.get(payload.get("non_organic_package"))


def _organic_profile(payload: dict) -> dict | None:
    return ORGANIC_PACKAGE_CATALOG.get(payload.get("organic_package"))


def _is_organic_requested(payload: dict) -> bool:
    return payload.get("organic_package") not in (None, "none")


def _is_organic_supported_area(payload: dict) -> bool:
    village = str(payload.get("village") or "").strip().lower()
    district = str(payload.get("district") or "").strip().lower()
    return village == "canggu" or district == "ubud"


def _derive_frequency(payload: dict) -> int:
    if _is_organic_requested(payload):
        return 3
    return 1


def _pickup_day_preferences(payload: dict) -> list[str]:
    preferences = payload.get("pickup_day_preferences") or [payload.get("pickup_day")]
    return list(dict.fromkeys(day for day in preferences if day))


def _estimated_bag_count(payload: dict) -> int:
    non_organic = _non_organic_profile(payload)
    if non_organic:
        return int(non_organic["capacity_equivalent_m"])
    return 1


def _bucket_20l_count(payload: dict) -> int:
    organic = _organic_profile(payload)
    if not organic:
        return 0
    return int(organic["bucket_20l"])


def _payment_amount_idr(payload: dict) -> int:
    monthly_total = _monthly_amount_idr(payload)
    subscription_months = _subscription_months(payload)
    subtotal = monthly_total * subscription_months
    return subtotal + _vat_amount_idr(subtotal)


def _monthly_amount_idr(payload: dict) -> int:
    total = 0
    non_organic = _non_organic_profile(payload)
    organic = _organic_profile(payload)
    if non_organic:
        total += int(non_organic["price_idr"])
    if organic:
        total += int(organic["price_idr"])
    return total


def _subscription_months(payload: dict) -> int:
    months = int(payload.get("subscription_months") or 6)
    return max(months, 6)


def _vat_amount_idr(subtotal_idr: int) -> int:
    return round(subtotal_idr * 0.11)


def _payment_breakdown(payload: dict) -> dict:
    monthly_amount_idr = _monthly_amount_idr(payload)
    subscription_months = _subscription_months(payload)
    subtotal_idr = monthly_amount_idr * subscription_months
    vat_amount_idr = _vat_amount_idr(subtotal_idr)
    total_amount_idr = subtotal_idr + vat_amount_idr

    return {
        "currency": "IDR",
        "monthly_amount_idr": monthly_amount_idr,
        "subscription_months": subscription_months,
        "subtotal_idr": subtotal_idr,
        "vat_rate_percent": 11,
        "vat_amount_idr": vat_amount_idr,
        "total_amount_idr": total_amount_idr,
        "payment_mode": "mayar_invoice" if is_mayar_enabled() else "manual_confirmation",
    }


def _package_mapping(payload: dict) -> dict:
    return {
        "non_organic": _non_organic_profile(payload),
        "organic": _organic_profile(payload),
        "minimum_subscription_months": 6,
        "vat_rate_percent": 11,
    }


def _application_code(application_id: str) -> str:
    return f"SA-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{application_id[:8].upper()}"


def _node_code(application_code: str) -> str:
    return application_code.replace("SA-", "CUS-", 1)


def _insert_row(table_name: str, payload: dict):
    response = _execute_with_retry(
        supabase_admin.table(table_name).insert(payload),
        f"inserting into {table_name}",
    )
    if not response.data:
        raise HTTPException(status_code=500, detail=f"Failed to insert into {table_name}")
    return response.data[0]


def _is_unique_violation(error: Exception) -> bool:
    return getattr(error, "code", None) == "23505" or "duplicate key" in str(error).lower()


def _update_row(table_name: str, row_id: str, payload: dict):
    response = _execute_with_retry(
        supabase_admin.table(table_name).update({**payload, "updated_at": _now_iso()}).eq("id", row_id),
        f"updating {table_name}",
    )
    if not response.data:
        raise HTTPException(status_code=500, detail=f"Failed to update {table_name}")
    return response.data[0]


def _update_rows(table_name: str, column_name: str, value: str, payload: dict):
    response = _execute_with_retry(
        supabase_admin.table(table_name)
        .update({**payload, "updated_at": _now_iso()})
        .eq(column_name, value),
        f"updating rows in {table_name}",
    )
    return response.data or []


def _get_application_by_id(application_id: str) -> dict:
    response = _execute_with_retry(
        supabase_admin.table("service_applications").select("*").eq("id", application_id).single(),
        "loading service application",
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Service application not found")
    return response.data


def _payment_response(application: dict, *, pickup_node_id: str | None, pickup_schedule_id: str | None, message: str) -> dict:
    return {
        "application_code": application["application_code"],
        "status": application["status"],
        "auto_validation_status": application["auto_validation_status"],
        "pickup_node_id": pickup_node_id,
        "pickup_schedule_id": pickup_schedule_id,
        "payment_provider": application.get("payment_provider"),
        "payment_status": application.get("payment_status"),
        "subscription_status": application.get("subscription_status"),
        "payment_amount_idr": application.get("payment_amount_idr"),
        "payment_currency": application.get("payment_currency"),
        "payment_checkout_url": application.get("payment_checkout_url"),
        "message": message,
    }


def _attach_mayar_invoice(application: dict, payment_breakdown: dict) -> dict:
    try:
        invoice = MayarClient().create_invoice(application=application, payment_breakdown=payment_breakdown)
    except HTTPException as error:
        _update_row(
            "service_applications",
            application["id"],
            {
                "payment_provider": "mayar",
                "payment_last_error": str(error.detail),
                "payment_metadata_json": {
                    **(application.get("payment_metadata_json") or {}),
                    "gateway_ready": False,
                    "payment_mode": "mayar_invoice",
                    "invoice_error": str(error.detail),
                },
            },
        )
        raise

    return _update_row(
        "service_applications",
        application["id"],
        {
            "payment_provider": "mayar",
            "payment_invoice_id": invoice.invoice_id,
            "payment_reference": invoice.transaction_id,
            "payment_checkout_url": invoice.checkout_url,
            "payment_due_at": _epoch_millis_to_iso(invoice.expired_at_ms),
            "payment_external_status": "invoice_created",
            "payment_attempt_count": int(application.get("payment_attempt_count") or 0) + 1,
            "payment_last_error": None,
            "payment_metadata_json": {
                **(application.get("payment_metadata_json") or {}),
                "gateway_ready": True,
                "payment_mode": "mayar_invoice",
                "mayar_invoice_response": invoice.raw_response,
            },
        },
    )


def _select_latest_application(filters: list[tuple[str, str]]):
    query = (
        supabase_admin.table("service_applications")
        .select("*")
        .eq("payment_provider", "mayar")
        .order("submitted_at", desc=True)
        .limit(1)
    )
    for column, value in filters:
        if value:
            query = query.eq(column, value)
    response = _execute_with_retry(query, "loading payment application")
    rows = response.data or []
    return rows[0] if rows else None


def _find_application_for_mayar_payload(payload: dict) -> dict | None:
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    extra_data = data.get("extraData") if isinstance(data.get("extraData"), dict) else {}
    application_id = extra_data.get("applicationId") or data.get("applicationId")
    application_code = extra_data.get("applicationCode") or extra_data.get("idProd") or data.get("applicationCode")

    if application_id:
        application = _select_latest_application([("id", application_id)])
        if application:
            return application

    if application_code:
        application = _select_latest_application([("application_code", application_code)])
        if application:
            return application

    invoice_candidates = [
        data.get("paymentLinkId"),
        data.get("invoiceId"),
        data.get("invoice_id"),
        data.get("payment_link_id"),
        payload.get("paymentLinkId"),
    ]
    for invoice_id in invoice_candidates:
        application = _select_latest_application([("payment_invoice_id", invoice_id)])
        if application:
            return application

    reference_candidates = [
        data.get("transactionId"),
        data.get("transaction_id"),
        data.get("reference"),
        payload.get("transactionId"),
    ]
    for reference in reference_candidates:
        application = _select_latest_application([("payment_reference", reference)])
        if application:
            return application

    customer_email = data.get("customerEmail") or data.get("email")
    amount = data.get("amount")
    if customer_email and amount is not None:
        application = _select_latest_application([("email", customer_email), ("payment_amount_idr", _safe_int(amount))])
        if application:
            return application

    return None


def _payment_event_external_id(data: dict) -> str | None:
    return data.get("id") or data.get("transactionId") or data.get("paymentLinkId")


def _payment_event_invoice_id(application: dict, data: dict) -> str | None:
    return (
        application.get("payment_invoice_id")
        or data.get("paymentLinkId")
        or data.get("invoiceId")
        or data.get("invoice_id")
        or data.get("payment_link_id")
    )


def _payment_event_reference(application: dict, data: dict) -> str | None:
    return application.get("payment_reference") or data.get("transactionId") or data.get("transaction_id") or data.get("reference")


def _payment_event_fingerprint(application: dict, event_type: str, data: dict, webhook_context: dict | None) -> str:
    external_event_id = _payment_event_external_id(data)
    if external_event_id:
        fingerprint_source = {"provider": "mayar", "external_event_id": external_event_id}
    else:
        fingerprint_source = {
            "provider": "mayar",
            "event_type": event_type,
            "invoice_id": _payment_event_invoice_id(application, data),
            "payment_reference": _payment_event_reference(application, data),
            "external_status": data.get("status"),
            "amount_idr": _safe_int(data.get("amount")) if data.get("amount") is not None else None,
            "request_body_sha256": (webhook_context or {}).get("request_body_sha256"),
        }
    encoded = json.dumps(fingerprint_source, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _existing_payment_event(event_fingerprint: str | None = None, external_event_id: str | None = None) -> dict | None:
    if event_fingerprint:
        response = _execute_with_retry(
            supabase_admin.table("service_application_payment_events")
            .select("*")
            .eq("provider", "mayar")
            .eq("event_fingerprint", event_fingerprint)
            .limit(1),
            "checking duplicate payment event fingerprint",
        )
        rows = response.data or []
        if rows:
            return rows[0]

    if not external_event_id:
        return None
    response = _execute_with_retry(
        supabase_admin.table("service_application_payment_events")
        .select("*")
        .eq("provider", "mayar")
        .eq("external_event_id", external_event_id)
        .limit(1),
        "checking duplicate payment event",
    )
    rows = response.data or []
    return rows[0] if rows else None


def _insert_payment_event(application: dict, payload: dict, event_type: str, data: dict, webhook_context: dict | None) -> tuple[dict, bool]:
    external_event_id = _payment_event_external_id(data)
    event_fingerprint = _payment_event_fingerprint(application, event_type, data, webhook_context)
    request_body_sha256 = (webhook_context or {}).get("request_body_sha256")

    try:
        event = _insert_row(
            "service_application_payment_events",
            {
                "service_application_id": application["id"],
                "provider": "mayar",
                "event_type": event_type,
                "external_event_id": external_event_id,
                "event_fingerprint": event_fingerprint,
                "payment_invoice_id": _payment_event_invoice_id(application, data),
                "payment_reference": _payment_event_reference(application, data),
                "external_status": str(data.get("status")),
                "amount_idr": _safe_int(data.get("amount")) if data.get("amount") is not None else None,
                "currency": "IDR",
                "payload_json": payload,
                "request_body_sha256": request_body_sha256,
                "webhook_signature_verified": bool((webhook_context or {}).get("webhook_signature_verified")),
                "webhook_signature_header": (webhook_context or {}).get("webhook_signature_header"),
                "webhook_timestamp": (webhook_context or {}).get("webhook_timestamp"),
                "replay_window_seconds": (webhook_context or {}).get("replay_window_seconds"),
            },
        )
        return event, True
    except APIError as error:
        if not _is_unique_violation(error):
            raise

    existing_event = _existing_payment_event(event_fingerprint, external_event_id)
    if existing_event:
        return existing_event, False
    raise HTTPException(status_code=409, detail="Duplicate Mayar payment event could not be loaded.")


def _mark_payment_event(event_id: str, status: str, error: str | None = None) -> None:
    _update_row(
        "service_application_payment_events",
        event_id,
        {
            "processing_status": status,
            "processing_error": error,
            "processed_at": _now_iso(),
        },
    )


def _activate_pickup_resources(application: dict) -> None:
    if application.get("pickup_node_id"):
        _update_row("pickup_nodes", application["pickup_node_id"], {"active": True})
        start_date, end_date = _subscription_date_range(application)
        _update_rows(
            "pickup_node_schedules",
            "pickup_node_id",
            application["pickup_node_id"],
            {
                "active": True,
                "effective_start_date": start_date,
                "effective_end_date": end_date,
            },
        )
        _update_rows(
            "pickup_node_metadata",
            "pickup_node_id",
            application["pickup_node_id"],
            {
                "subscription_start_date": start_date,
                "subscription_due_date": end_date,
                "derived_subscription_end_date": end_date,
                "subscription_package_months": max(int(application.get("subscription_months") or 6), 6),
            },
        )


def _deactivate_pickup_resources(application: dict) -> None:
    if application.get("pickup_node_id"):
        _update_row("pickup_nodes", application["pickup_node_id"], {"active": False})
        _update_rows("pickup_node_schedules", "pickup_node_id", application["pickup_node_id"], {"active": False})


def _insert_manual_payment_event(application: dict, admin_user_id: str, note: str | None) -> None:
    now = _now_iso()
    fingerprint_source = {
        "provider": "manual",
        "service_application_id": application["id"],
        "payment_status": "paid",
        "confirmed_by": admin_user_id,
        "confirmed_at": now,
    }
    event_fingerprint = hashlib.sha256(
        json.dumps(fingerprint_source, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    _insert_row(
        "service_application_payment_events",
        {
            "service_application_id": application["id"],
            "provider": "manual",
            "event_type": "manual.payment_confirmed",
            "external_event_id": f"manual:{application['id']}:{now}",
            "event_fingerprint": event_fingerprint,
            "payment_invoice_id": application.get("payment_invoice_id"),
            "payment_reference": application.get("payment_reference"),
            "external_status": "paid",
            "amount_idr": int(application.get("payment_amount_idr") or 0),
            "currency": application.get("payment_currency") or "IDR",
            "payload_json": {
                "note": note,
                "confirmed_by": admin_user_id,
                "confirmed_at": now,
            },
            "processing_status": "processed",
            "processed_at": now,
        },
    )


def _is_mayar_invoice_paid(invoice_body: dict, expected_amount: int) -> tuple[bool, str | None]:
    data = invoice_body.get("data") or {}
    external_status = str(data.get("status") or "").lower()
    invoice_amount = _safe_int(data.get("amount"))

    if invoice_amount and invoice_amount != expected_amount:
        return False, f"Mayar invoice amount mismatch: expected {expected_amount}, got {invoice_amount}."

    return external_status in {"paid", "settlement", "settled", "success", "completed"}, external_status or None


def handle_mayar_webhook(payload: dict, webhook_context: dict | None = None) -> dict:
    data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    event_type = payload.get("event") or payload.get("event.received") or payload.get("eventName") or "unknown"

    if event_type != "payment.received":
        return {"status": "ignored", "reason": f"Unsupported Mayar event: {event_type}"}

    application = _find_application_for_mayar_payload(payload)
    if not application:
        return {"status": "ignored", "reason": "No matching service application was found."}

    event, event_was_created = _insert_payment_event(application, payload, event_type, data, webhook_context)
    if not event_was_created:
        if event.get("processing_status") == "processed" or application.get("payment_status") == "paid":
            return {
                "status": "processed",
                "application_code": application["application_code"],
                "reason": "Duplicate Mayar event already processed.",
            }
        return {
            "status": "accepted",
            "application_code": application["application_code"],
            "reason": "Duplicate Mayar event is already recorded.",
        }

    if application.get("payment_status") == "paid":
        _mark_payment_event(event["id"], "ignored", "Application is already paid.")
        return {
            "status": "processed",
            "application_code": application["application_code"],
            "reason": "Application is already paid.",
        }

    expected_amount = int(application.get("payment_amount_idr") or 0)
    payload_amount = _safe_int(data.get("amount"))

    if payload_amount and payload_amount != expected_amount:
        error = f"Webhook amount mismatch: expected {expected_amount}, got {payload_amount}."
        _mark_payment_event(event["id"], "failed", error)
        _update_row(
            "service_applications",
            application["id"],
            {
                "payment_status": "pending_confirmation",
                "payment_external_status": "amount_mismatch",
                "payment_last_error": error,
                "payment_webhook_payload_json": payload,
            },
        )
        return {"status": "failed", "reason": error}

    invoice_id = application.get("payment_invoice_id")
    if not invoice_id:
        error = "Application has no Mayar invoice id to verify."
        _mark_payment_event(event["id"], "failed", error)
        return {"status": "failed", "reason": error}

    invoice_body = MayarClient().get_invoice(invoice_id)
    invoice_paid, external_status = _is_mayar_invoice_paid(invoice_body, expected_amount)
    if not invoice_paid:
        error = f"Mayar invoice is not paid yet. Current status: {external_status or 'unknown'}."
        _mark_payment_event(event["id"], "ignored", error)
        _update_row(
            "service_applications",
            application["id"],
            {
                "payment_status": "pending_confirmation",
                "payment_external_status": external_status or "unverified",
                "payment_last_error": error,
                "payment_webhook_payload_json": payload,
            },
        )
        return {"status": "ignored", "reason": error}

    now = _now_iso()
    updated_application = _update_row(
        "service_applications",
        application["id"],
        {
            "payment_status": "paid",
            "subscription_status": "active",
            "paid_at": now,
            "activated_at": application.get("activated_at") or now,
            "payment_external_status": external_status or "paid",
            "payment_webhook_payload_json": payload,
            "payment_last_error": None,
            "payment_metadata_json": {
                **(application.get("payment_metadata_json") or {}),
                "mayar_invoice_status_response": invoice_body,
            },
        },
    )
    _activate_pickup_resources(updated_application)
    _mark_payment_event(event["id"], "processed")
    return {"status": "processed", "application_code": updated_application["application_code"]}


def _auto_validation(payload: dict) -> tuple[bool, list[str]]:
    reasons = []

    if not payload.get("district") or not payload.get("city_regency"):
        reasons.append("District and city/regency are required for routing area grouping.")

    if payload.get("latitude") == 0 and payload.get("longitude") == 0:
        reasons.append("Pickup coordinate cannot be 0,0.")

    if not (-8.95 <= float(payload.get("latitude", 0)) <= -8.05 and 114.35 <= float(payload.get("longitude", 0)) <= 115.75):
        reasons.append("Pickup coordinate must be inside the supported Bali service area.")

    if payload.get("non_organic_package") == "none" and payload.get("organic_package") == "none":
        reasons.append("At least one service package must be selected.")

    preferences = _pickup_day_preferences(payload)
    required_frequency = int(payload.get("frequency_per_week") or 1)
    if len(preferences) != required_frequency:
        reasons.append(f"Pickup day preferences must contain exactly {required_frequency} selected day(s).")

    if payload.get("non_organic_package") in ("already_subscribed", "other"):
        reasons.append("Non-standard non-organic package must be reviewed before creating pickup master data.")

    if _is_organic_requested(payload):
        if not _is_organic_supported_area(payload):
            reasons.append("Organic service is currently available only around Canggu and Ubud.")
        reasons.append("Organic service is not yet part of the active routing master data and must be reviewed operationally.")

    return len(reasons) == 0, reasons


def _promote_to_pickup_master(application: dict, payload: dict):
    application_code = application["application_code"]
    node_code = _node_code(application_code)
    node_name = payload.get("business_name") or payload["customer_name"]
    service_type = payload["service_type"]
    non_organic = _non_organic_profile(payload)
    if not non_organic:
        raise HTTPException(status_code=422, detail="A standard non-organic package is required to create pickup master data automatically.")
    estimated_bag_count = _estimated_bag_count(payload)
    start_date = payload.get("preferred_start_date") or _today_iso()
    pickup_address = "\n".join(
        part
        for part in [
            payload["address"],
            f"House/building no: {payload['house_number']}",
            f"House reference: {payload['address_note']}",
            f"Waste placement: {payload['waste_placement_instruction']}",
        ]
        if part
    )

    pickup_node = _insert_row(
        "pickup_nodes",
        {
            "node_code": node_code,
            "legacy_node_id": application_code,
            "node_name": node_name,
            "address": pickup_address,
            "house_number": payload["house_number"],
            "customer_phone": payload["phone"],
            "address_note": payload["address_note"],
            "waste_placement_instruction": payload["waste_placement_instruction"],
            "pickup_point_photo_url": payload["pickup_point_photo_url"],
            "village": payload.get("village"),
            "district": payload["district"],
            "city_regency": payload["city_regency"],
            "service_area": payload.get("service_area") or payload["district"],
            "latitude": payload["latitude"],
            "longitude": payload["longitude"],
            "container_count": non_organic["container_count"],
            "container_size_type": non_organic["container_size_type"],
            "capacity_equivalent_m": non_organic["capacity_equivalent_m"],
            "service_type": service_type,
            "active": False,
        },
    )

    metadata = _insert_row(
        "pickup_node_metadata",
        {
            "pickup_node_id": pickup_node["id"],
            "legacy_node_id": application_code,
            "client_code": application_code,
            "subscription_frequency": str(payload["frequency_per_week"]),
            "subscription_start_date": start_date,
            "subscription_due_date": None,
            "derived_subscription_end_date": None,
            "subscription_package_months": _subscription_months(payload),
            "bucket_20l": _bucket_20l_count(payload),
            "estimated_bag_count_default": estimated_bag_count,
            "service_type_source": service_type,
            "source_file_name": "service-registration",
            "source_row_number": None,
            "raw_master_payload_json": {
                "application_id": application["id"],
                "application_code": application_code,
                "customer_type": payload["customer_type"],
                "email": payload["email"],
                "phone": payload["phone"],
                "house_number": payload["house_number"],
                "address_note": payload["address_note"],
                "waste_placement_instruction": payload["waste_placement_instruction"],
                "pickup_point_photo_url": payload["pickup_point_photo_url"],
                "non_organic_package": payload["non_organic_package"],
                "organic_package": payload["organic_package"],
                "package_mapping": _package_mapping(payload),
            },
        },
    )

    schedules = []
    for pickup_day in _pickup_day_preferences(payload):
        schedules.append(
            _insert_row(
                "pickup_node_schedules",
                {
                    "pickup_node_id": pickup_node["id"],
                    "pickup_day": pickup_day,
                    "frequency_per_week": payload["frequency_per_week"],
                    "effective_start_date": start_date,
                    "effective_end_date": None,
                    "active": False,
                },
            )
        )

    return pickup_node, metadata, schedules


def create_service_application(payload_model: ServiceApplicationCreate, customer_profile_id: str | None = None):
    payload = jsonable_encoder(payload_model)
    payload["service_type"] = _derive_service_type(payload)
    payload["frequency_per_week"] = _derive_frequency(payload)
    payload["pickup_day_preferences"] = _pickup_day_preferences(payload)
    payload["pickup_day"] = payload["pickup_day_preferences"][0] if payload["pickup_day_preferences"] else payload["pickup_day"]
    payload["subscription_months"] = _subscription_months(payload)
    validation_passed, validation_reasons = _auto_validation(payload)
    payment_breakdown = _payment_breakdown(payload)

    initial_application = _insert_row(
        "service_applications",
        {
            **payload,
            "customer_profile_id": customer_profile_id,
            "application_code": f"SA-PENDING-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S%f')}",
            "status": "received",
            "auto_validation_status": "pending",
            "payment_status": "unpaid",
            "subscription_status": "pending_application",
            "payment_provider": "mayar" if is_mayar_enabled() else "manual",
            "monthly_amount_idr": payment_breakdown["monthly_amount_idr"],
            "vat_amount_idr": payment_breakdown["vat_amount_idr"],
            "payment_amount_idr": payment_breakdown["total_amount_idr"],
            "payment_currency": "IDR",
            "payment_breakdown_json": payment_breakdown,
            "payment_metadata_json": {
                "package_mapping": _package_mapping(payload),
                "gateway_ready": is_mayar_enabled(),
                "payment_mode": payment_breakdown["payment_mode"],
            },
            "auto_validation_result_json": {"passed": validation_passed, "reasons": validation_reasons},
            "raw_payload_json": {**payload, "package_mapping": _package_mapping(payload), "payment_breakdown": payment_breakdown},
        },
    )
    application_code = _application_code(initial_application["id"])
    application = _update_row(
        "service_applications",
        initial_application["id"],
        {"application_code": application_code},
    )

    if not validation_passed:
        application = _update_row(
            "service_applications",
            application["id"],
            {
                "status": "needs_review",
                "auto_validation_status": "failed",
                "subscription_status": "pending_application",
                "auto_validation_result_json": {"passed": False, "reasons": validation_reasons},
            },
        )
        return _payment_response(
            application,
            pickup_node_id=None,
            pickup_schedule_id=None,
            message="Registration received and queued for operational review.",
        )

    pickup_node, _, schedules = _promote_to_pickup_master(application, payload)
    primary_schedule = schedules[0] if schedules else None
    application = _update_row(
        "service_applications",
        application["id"],
        {
            "status": "auto_approved",
            "auto_validation_status": "passed",
            "payment_status": "unpaid",
            "subscription_status": "pending_payment",
            "auto_validation_result_json": {"passed": True, "reasons": []},
            "pickup_node_id": pickup_node["id"],
            "pickup_schedule_id": primary_schedule["id"] if primary_schedule else None,
        },
    )

    if is_mayar_enabled():
        application = _attach_mayar_invoice(application, payment_breakdown)
        return _payment_response(
            application,
            pickup_node_id=pickup_node["id"],
            pickup_schedule_id=primary_schedule["id"] if primary_schedule else None,
            message="Registration approved automatically. Continue to the secure Mayar payment page.",
        )

    return _payment_response(
        application,
        pickup_node_id=pickup_node["id"],
        pickup_schedule_id=primary_schedule["id"] if primary_schedule else None,
        message="Registration approved automatically. Pickup master data has been created as inactive until payment is confirmed.",
    )


def get_customer_service_overview(customer_profile_id: str):
    application_response = _execute_with_retry(
        supabase_admin.table("service_applications")
        .select(
            "id,application_code,status,auto_validation_status,auto_validation_result_json,"
            "payment_status,subscription_status,payment_provider,payment_channel,"
            "payment_invoice_id,payment_checkout_url,payment_reference,payment_external_status,"
            "payment_amount_idr,payment_currency,payment_due_at,paid_at,payment_confirmed_at,"
            "monthly_amount_idr,vat_amount_idr,subscription_months,payment_breakdown_json,"
            "pickup_node_id,pickup_schedule_id,"
            "customer_name,email,phone,customer_type,business_name,address,house_number,address_note,"
            "waste_placement_instruction,pickup_point_photo_url,village,district,city_regency,"
            "service_area,service_type,"
            "non_organic_package,organic_package,pickup_day,pickup_day_preferences,frequency_per_week,"
            "preferred_start_date,submitted_at,activated_at,review_note"
        )
        .eq("customer_profile_id", customer_profile_id)
        .order("submitted_at", desc=True)
        .limit(1),
        "loading customer service application",
    )
    applications = application_response.data or []
    application = applications[0] if applications else None

    if not application:
        return {
            "application": None,
            "next_pickup": None,
            "last_pickup": None,
            "message": "No service application has been submitted yet.",
        }

    pickup_node_id = application.get("pickup_node_id")
    pickup_jobs = []
    pickup_schedules = []

    if pickup_node_id:
        jobs_response = _execute_with_retry(
            supabase_admin.table("pickup_jobs")
            .select("id,job_code,service_date,request_status,optimization_status,priority,estimated_bag_count,notes,created_at")
            .eq("pickup_node_id", pickup_node_id)
            .order("service_date", desc=False)
            .limit(10),
            "loading customer pickup jobs",
        )
        pickup_jobs = jobs_response.data or []
        schedules_response = _execute_with_retry(
            supabase_admin.table("pickup_node_schedules")
            .select("id,pickup_node_id,pickup_day,frequency_per_week,active,effective_start_date,effective_end_date")
            .eq("pickup_node_id", pickup_node_id),
            "loading customer pickup schedules",
        )
        pickup_schedules = schedules_response.data or []

    today = date.today().isoformat()
    future_jobs = [job for job in pickup_jobs if str(job.get("service_date") or "") >= today]
    past_jobs = [job for job in pickup_jobs if str(job.get("service_date") or "") < today]
    next_pickup = future_jobs[0] if future_jobs else _next_pickup_from_schedules(application, pickup_schedules)

    return {
        "application": application,
        "next_pickup": next_pickup,
        "last_pickup": past_jobs[-1] if past_jobs else None,
        "message": "Customer service overview loaded.",
    }


def _next_date_for_weekday(start_date: date, weekday_index: int) -> date:
    delta_days = (weekday_index - start_date.weekday()) % 7
    return start_date + timedelta(days=delta_days)


def _next_pickup_from_schedules(application: dict, schedules: list[dict]) -> dict | None:
    if application.get("payment_status") != "paid" or application.get("subscription_status") != "active":
        return None

    today = date.today()
    candidates = []
    for schedule in schedules:
        if not schedule.get("active"):
            continue
        pickup_day = str(schedule.get("pickup_day") or "").lower()
        weekday_index = WEEKDAY_INDEX_BY_NAME.get(pickup_day)
        if weekday_index is None:
            continue

        effective_start = _parse_iso_date(schedule.get("effective_start_date")) or _parse_iso_date(application.get("activated_at")) or today
        effective_end = _parse_iso_date(schedule.get("effective_end_date"))
        base_date = max(today, effective_start)
        service_date = _next_date_for_weekday(base_date, weekday_index)
        if effective_end and service_date > effective_end:
            continue

        candidates.append(
            {
                "service_date": service_date.isoformat(),
                "pickup_day": pickup_day,
                "request_status": "scheduled",
                "optimization_status": "schedule_projection",
                "source": "pickup_schedule",
                "job_code": None,
                "pickup_node_id": schedule.get("pickup_node_id"),
                "pickup_schedule_id": schedule.get("id"),
            }
        )

    if not candidates:
        return None
    return sorted(candidates, key=lambda item: item["service_date"])[0]


def _list_rows(table_name: str, select_query: str = "*", order_by: str = "created_at", desc: bool = True):
    response = _execute_with_retry(
        supabase_admin.table(table_name).select(select_query).order(order_by, desc=desc).limit(500),
        f"loading rows from {table_name}",
    )
    return response.data or []


def _application_admin_select() -> str:
    return (
        "id,application_code,status,auto_validation_status,auto_validation_result_json,"
        "payment_status,subscription_status,payment_provider,payment_invoice_id,payment_checkout_url,"
        "payment_reference,payment_external_status,payment_amount_idr,payment_currency,payment_due_at,"
        "paid_at,payment_confirmed_at,monthly_amount_idr,vat_amount_idr,subscription_months,"
        "payment_breakdown_json,payment_last_error,pickup_node_id,pickup_schedule_id,"
        "customer_profile_id,customer_name,email,phone,customer_type,business_name,address,house_number,"
        "address_note,waste_placement_instruction,pickup_point_photo_url,village,"
        "district,city_regency,service_area,service_type,non_organic_package,organic_package,"
        "pickup_day,pickup_day_preferences,frequency_per_week,preferred_start_date,source_channel,"
        "submitted_at,activated_at,review_note,created_at,updated_at"
    )


def _enrich_applications_for_admin(applications: list[dict]) -> list[dict]:
    nodes = _list_rows("pickup_nodes", "id,node_code,node_name,active,service_area", order_by="created_at")
    schedules = _list_rows(
        "pickup_node_schedules",
        "id,pickup_node_id,pickup_day,frequency_per_week,active,effective_start_date,effective_end_date",
        order_by="pickup_day",
        desc=False,
    )
    node_map = {str(node["id"]): node for node in nodes}
    schedules_by_node_id: dict[str, list[dict]] = {}
    for schedule in schedules:
        schedules_by_node_id.setdefault(str(schedule.get("pickup_node_id")), []).append(schedule)

    enriched = []
    for application in applications:
        node = node_map.get(str(application.get("pickup_node_id")))
        node_schedules = schedules_by_node_id.get(str(application.get("pickup_node_id")), [])
        enriched.append(
            {
                **application,
                "pickup_node": node,
                "pickup_schedules": node_schedules,
                "pickup_schedule_days": [schedule.get("pickup_day") for schedule in node_schedules if schedule.get("pickup_day")],
                "pickup_schedule_active_count": len([schedule for schedule in node_schedules if schedule.get("active")]),
            }
        )
    return enriched


def list_service_applications_for_admin() -> list[dict]:
    applications = _list_rows(
        "service_applications",
        _application_admin_select(),
        order_by="submitted_at",
        desc=True,
    )
    return _enrich_applications_for_admin(applications)


def get_service_application_for_admin(application_id: str) -> dict:
    response = _execute_with_retry(
        supabase_admin.table("service_applications").select(_application_admin_select()).eq("id", application_id).single(),
        "loading service application detail",
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Service application not found")

    enriched = _enrich_applications_for_admin([response.data])[0]
    events_response = _execute_with_retry(
        supabase_admin.table("service_application_payment_events")
        .select("*")
        .eq("service_application_id", application_id)
        .order("received_at", desc=True),
        "loading service application payment events",
    )
    enriched["payment_events"] = events_response.data or []
    return enriched


def approve_service_application_for_admin(application_id: str, admin_user_id: str, note: str | None = None) -> dict:
    application = _get_application_by_id(application_id)
    if application.get("status") == "rejected":
        raise HTTPException(status_code=409, detail="Rejected applications cannot be approved. Ask the customer to submit a new application.")

    pickup_node_id = application.get("pickup_node_id")
    pickup_schedule_id = application.get("pickup_schedule_id")
    if not pickup_node_id:
        pickup_node, _, schedules = _promote_to_pickup_master(application, application)
        primary_schedule = schedules[0] if schedules else None
        pickup_node_id = pickup_node["id"]
        pickup_schedule_id = primary_schedule["id"] if primary_schedule else None

    now = _now_iso()
    existing_validation = application.get("auto_validation_result_json") or {}
    _update_row(
        "service_applications",
        application_id,
        {
            "status": "auto_approved",
            "auto_validation_status": "passed",
            "auto_validation_result_json": {
                **existing_validation,
                "manual_override": True,
                "manual_override_by": admin_user_id,
                "manual_override_at": now,
                "manual_override_note": note,
            },
            "pickup_node_id": pickup_node_id,
            "pickup_schedule_id": pickup_schedule_id,
            "payment_status": application.get("payment_status") or "unpaid",
            "subscription_status": "active" if application.get("payment_status") == "paid" else "pending_payment",
            "reviewed_by": admin_user_id,
            "reviewed_at": now,
            "review_note": note,
            "payment_last_error": None,
        },
    )
    return get_service_application_for_admin(application_id)


def reject_service_application_for_admin(application_id: str, admin_user_id: str, note: str | None = None) -> dict:
    application = _get_application_by_id(application_id)
    if application.get("payment_status") == "paid" or application.get("subscription_status") == "active":
        raise HTTPException(status_code=409, detail="Paid or active applications cannot be rejected from this action.")

    _deactivate_pickup_resources(application)
    now = _now_iso()
    _update_row(
        "service_applications",
        application_id,
        {
            "status": "rejected",
            "subscription_status": "cancelled",
            "reviewed_by": admin_user_id,
            "reviewed_at": now,
            "review_note": note,
            "payment_last_error": None,
        },
    )
    return get_service_application_for_admin(application_id)


def confirm_service_application_manual_payment(application_id: str, admin_user_id: str, note: str | None = None) -> dict:
    application = _get_application_by_id(application_id)
    if application.get("payment_status") == "paid":
        return get_service_application_for_admin(application_id)
    if application.get("status") != "auto_approved" or not application.get("pickup_node_id"):
        raise HTTPException(status_code=409, detail="Approve the application before confirming manual payment.")
    if application.get("status") == "rejected":
        raise HTTPException(status_code=409, detail="Rejected applications cannot be paid.")

    now = _now_iso()
    updated_application = _update_row(
        "service_applications",
        application_id,
        {
            "payment_status": "paid",
            "subscription_status": "active",
            "payment_provider": application.get("payment_provider") or "manual",
            "payment_channel": "manual_confirmation",
            "payment_external_status": "manual_confirmed",
            "paid_at": application.get("paid_at") or now,
            "activated_at": application.get("activated_at") or now,
            "payment_confirmed_by": admin_user_id,
            "payment_confirmed_at": now,
            "payment_note": note,
            "payment_last_error": None,
        },
    )
    _activate_pickup_resources(updated_application)
    _insert_manual_payment_event(updated_application, admin_user_id, note)
    return get_service_application_for_admin(application_id)


def retry_service_application_mayar_invoice(application_id: str) -> dict:
    if not is_mayar_enabled():
        raise HTTPException(status_code=503, detail="Mayar payment is not enabled.")

    application = _get_application_by_id(application_id)
    if application.get("payment_status") == "paid":
        raise HTTPException(status_code=409, detail="This service application has already been paid.")
    if application.get("status") != "auto_approved" or application.get("subscription_status") != "pending_payment":
        raise HTTPException(status_code=409, detail="Approve the application before retrying Mayar invoice creation.")

    payment_breakdown = application.get("payment_breakdown_json") or {
        "monthly_amount_idr": application.get("monthly_amount_idr") or 0,
        "subscription_months": application.get("subscription_months") or 6,
        "subtotal_idr": (application.get("monthly_amount_idr") or 0) * (application.get("subscription_months") or 6),
        "vat_amount_idr": application.get("vat_amount_idr") or 0,
        "total_amount_idr": application.get("payment_amount_idr") or 0,
    }
    _attach_mayar_invoice(application, payment_breakdown)
    return get_service_application_for_admin(application_id)


def create_customer_mayar_payment(customer_profile_id: str) -> dict:
    if not is_mayar_enabled():
        raise HTTPException(status_code=503, detail="Mayar payment is not enabled.")

    response = _execute_with_retry(
        supabase_admin.table("service_applications")
        .select("*")
        .eq("customer_profile_id", customer_profile_id)
        .order("submitted_at", desc=True)
        .limit(1),
        "loading customer service application for payment",
    )
    applications = response.data or []
    if not applications:
        raise HTTPException(status_code=404, detail="No service application was found for this customer.")

    application = applications[0]
    if application.get("payment_status") == "paid":
        raise HTTPException(status_code=409, detail="This service application has already been paid.")

    if application.get("status") != "auto_approved" or application.get("subscription_status") != "pending_payment":
        raise HTTPException(status_code=409, detail="This service application is not ready for payment yet.")

    if application.get("payment_checkout_url"):
        return _payment_response(
            application,
            pickup_node_id=application.get("pickup_node_id"),
            pickup_schedule_id=application.get("pickup_schedule_id"),
            message="Existing Mayar invoice is ready.",
        )

    payment_breakdown = application.get("payment_breakdown_json") or {}
    if not payment_breakdown.get("total_amount_idr"):
        raise HTTPException(status_code=422, detail="Payment breakdown is missing for this service application.")

    application = _attach_mayar_invoice(application, payment_breakdown)
    return _payment_response(
        application,
        pickup_node_id=application.get("pickup_node_id"),
        pickup_schedule_id=application.get("pickup_schedule_id"),
        message="Mayar invoice has been created.",
    )


def verify_customer_mayar_payment(customer_profile_id: str) -> dict:
    """Reconcile a customer's payment status directly against Mayar.

    This is a fallback for the webhook (``handle_mayar_webhook``): when the
    customer returns to the app via the Mayar redirect URL, the frontend can
    call this to pull the live invoice status from Mayar and activate the
    subscription even if the webhook has not (or cannot) reach the backend.
    """
    response = _execute_with_retry(
        supabase_admin.table("service_applications")
        .select("*")
        .eq("customer_profile_id", customer_profile_id)
        .order("submitted_at", desc=True)
        .limit(1),
        "loading customer service application for payment verification",
    )
    applications = response.data or []
    if not applications:
        raise HTTPException(status_code=404, detail="No service application was found for this customer.")

    application = applications[0]

    # Already reconciled — nothing to do, just report the current overview.
    if application.get("payment_status") == "paid":
        return {**get_customer_service_overview(customer_profile_id), "synced": False, "already_paid": True}

    invoice_id = application.get("payment_invoice_id")
    if not invoice_id:
        return {**get_customer_service_overview(customer_profile_id), "synced": False, "already_paid": False}

    if not is_mayar_enabled():
        raise HTTPException(status_code=503, detail="Mayar payment is not enabled.")

    expected_amount = int(application.get("payment_amount_idr") or 0)
    invoice_body = MayarClient().get_invoice(invoice_id)
    invoice_paid, external_status = _is_mayar_invoice_paid(invoice_body, expected_amount)

    if not invoice_paid:
        # Record the latest external status but leave the subscription pending.
        _update_row(
            "service_applications",
            application["id"],
            {"payment_external_status": external_status or "unverified"},
        )
        return {**get_customer_service_overview(customer_profile_id), "synced": False, "already_paid": False}

    now = _now_iso()
    updated_application = _update_row(
        "service_applications",
        application["id"],
        {
            "payment_status": "paid",
            "subscription_status": "active",
            "paid_at": application.get("paid_at") or now,
            "activated_at": application.get("activated_at") or now,
            "payment_external_status": external_status or "paid",
            "payment_last_error": None,
            "payment_metadata_json": {
                **(application.get("payment_metadata_json") or {}),
                "mayar_invoice_status_response": invoice_body,
                "reconciled_via": "customer_return_url",
                "reconciled_at": now,
            },
        },
    )
    _activate_pickup_resources(updated_application)
    return {**get_customer_service_overview(customer_profile_id), "synced": True, "already_paid": False}

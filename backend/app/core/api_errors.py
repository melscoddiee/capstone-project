"""Stable, frontend-localizable error contract for API exceptions."""

from __future__ import annotations

from typing import Any


STATUS_ERROR_CODES = {
    400: "api.bad_request",
    401: "api.unauthorized",
    403: "api.forbidden",
    404: "api.not_found",
    405: "api.method_not_allowed",
    409: "api.conflict",
    413: "api.file_too_large",
    415: "api.unsupported_media_type",
    422: "api.validation_failed",
    429: "api.too_many_requests",
    500: "api.server_error",
    502: "api.upstream_error",
    503: "api.service_unavailable",
    504: "api.upstream_timeout",
}

# More specific codes are intentionally based on broad phrases. The backend may
# keep a detailed English diagnostic while the public code remains stable.
DETAIL_PATTERNS = (
    ("driver profile not found", "api.driver_profile_not_found"),
    ("driver not found", "api.driver_not_found"),
    ("route stop not found", "api.route_stop_not_found"),
    ("route not found", "api.route_not_found"),
    ("pickup job not found", "api.pickup_job_not_found"),
    ("service application not found", "api.service_application_not_found"),
    ("vendor profile not found", "api.vendor_profile_not_found"),
    ("vendor not found", "api.vendor_not_found"),
    ("username is already registered", "api.username_taken"),
    ("email is already registered", "api.email_taken"),
    ("reason is required", "api.reason_required"),
    ("a reason is required", "api.reason_required"),
    ("not assigned to the current driver", "api.route_not_assigned"),
    ("only active drivers", "api.driver_not_active"),
    ("all pickups are completed", "api.route_pickups_incomplete"),
    ("already marked unavailable", "api.driver_already_unavailable"),
    ("no active vehicles", "api.no_active_vehicles"),
    ("no pickup jobs found", "api.no_pickup_jobs"),
    ("not ready for evaluation", "api.vendor_not_ready"),
    ("required documents", "api.required_documents_incomplete"),
    ("payment", "api.payment_error"),
    ("invoice", "api.invoice_error"),
)


def error_code_for_http_exception(status_code: int, detail: Any) -> str:
    """Return a stable code without coupling clients to human-readable detail."""

    if isinstance(detail, dict):
        explicit_code = detail.get("error_code")
        if isinstance(explicit_code, str) and explicit_code.strip():
            return explicit_code.strip()
        detail_text = str(detail.get("detail") or detail.get("message") or "")
    elif isinstance(detail, str):
        detail_text = detail
    else:
        detail_text = ""

    normalized = detail_text.casefold()
    for phrase, code in DETAIL_PATTERNS:
        if phrase in normalized:
            return code

    return STATUS_ERROR_CODES.get(status_code, "api.request_failed")


def error_payload(status_code: int, detail: Any) -> dict[str, Any]:
    """Build the common response shape while preserving diagnostic detail."""

    if isinstance(detail, dict):
        public_detail = detail.get("detail", detail.get("message", detail))
        error_params = detail.get("error_params", {})
    else:
        public_detail = detail
        error_params = {}

    return {
        "detail": public_detail,
        "error_code": error_code_for_http_exception(status_code, detail),
        "error_params": error_params if isinstance(error_params, dict) else {},
    }

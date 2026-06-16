from __future__ import annotations

import hashlib
import hmac
import os
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Mapping

from fastapi import HTTPException


SIGNATURE_HEADERS = (
    "x-mayar-signature",
    "x-webhook-signature",
    "x-signature",
    "mayar-signature",
)
TIMESTAMP_HEADERS = (
    "x-mayar-timestamp",
    "x-webhook-timestamp",
    "x-timestamp",
)
DEFAULT_REPLAY_TOLERANCE_SECONDS = 300


def _webhook_secret() -> str:
    secret = os.getenv("MAYAR_WEBHOOK_SECRET")
    if not secret:
        raise HTTPException(status_code=503, detail="Mayar webhook secret is not configured.")
    return secret


def _replay_tolerance_seconds() -> int:
    try:
        return max(int(os.getenv("MAYAR_WEBHOOK_SIGNATURE_TOLERANCE_SECONDS", str(DEFAULT_REPLAY_TOLERANCE_SECONDS))), 30)
    except ValueError:
        return DEFAULT_REPLAY_TOLERANCE_SECONDS


def _get_header(headers: Mapping[str, str], names: tuple[str, ...]) -> tuple[str | None, str | None]:
    for name in names:
        value = headers.get(name)
        if value:
            return name, value
    return None, None


def _parse_timestamp(value: str | None) -> datetime | None:
    if not value:
        return None

    raw_value = value.strip()
    if not raw_value:
        return None

    try:
        numeric_value = float(raw_value)
        if numeric_value > 10_000_000_000:
            numeric_value = numeric_value / 1000
        return datetime.fromtimestamp(numeric_value, tz=timezone.utc)
    except (OSError, ValueError):
        pass

    try:
        parsed = datetime.fromisoformat(raw_value.replace("Z", "+00:00"))
    except ValueError:
        try:
            parsed = parsedate_to_datetime(raw_value)
        except (TypeError, ValueError):
            return None

    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _normalize_signature_values(value: str) -> list[str]:
    signatures = []
    for part in value.split(","):
        candidate = part.strip()
        if not candidate:
            continue
        if "=" in candidate:
            candidate = candidate.split("=", 1)[1].strip()
        signatures.append(candidate)
    return signatures


def _timestamp_is_fresh(timestamp: datetime, tolerance_seconds: int) -> bool:
    now = datetime.now(timezone.utc)
    age_seconds = abs((now - timestamp).total_seconds())
    return age_seconds <= tolerance_seconds


def verify_mayar_webhook_request(headers: Mapping[str, str], body: bytes) -> dict:
    secret = _webhook_secret()
    timestamp_header, timestamp_value = _get_header(headers, TIMESTAMP_HEADERS)
    signature_header, signature_value = _get_header(headers, SIGNATURE_HEADERS)
    tolerance_seconds = _replay_tolerance_seconds()
    webhook_timestamp = _parse_timestamp(timestamp_value)

    if not webhook_timestamp:
        raise HTTPException(status_code=401, detail="Mayar webhook timestamp is missing or invalid.")
    if not _timestamp_is_fresh(webhook_timestamp, tolerance_seconds):
        raise HTTPException(status_code=401, detail="Mayar webhook timestamp is outside the replay window.")
    if not signature_value:
        raise HTTPException(status_code=401, detail="Mayar webhook signature is missing.")

    signed_payload = timestamp_value.strip().encode("utf-8") + b"." + body
    expected_signature = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    provided_signatures = _normalize_signature_values(signature_value)
    if not any(hmac.compare_digest(expected_signature, signature) for signature in provided_signatures):
        raise HTTPException(status_code=401, detail="Mayar webhook signature is invalid.")

    return {
        "request_body_sha256": hashlib.sha256(body).hexdigest(),
        "webhook_signature_verified": True,
        "webhook_signature_header": signature_header,
        "webhook_timestamp": webhook_timestamp.isoformat(),
        "webhook_timestamp_header": timestamp_header,
        "replay_window_seconds": tolerance_seconds,
    }

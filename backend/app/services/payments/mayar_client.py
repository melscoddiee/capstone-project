from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException


DEFAULT_MAYAR_API_BASE_URL = "https://api.mayar.id/hl/v1"


def _env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def is_mayar_enabled() -> bool:
    return _env_bool("MAYAR_ENABLED") and bool(os.getenv("MAYAR_API_KEY"))


def _payment_redirect_url() -> str:
    configured_url = os.getenv("MAYAR_REDIRECT_URL")
    if configured_url:
        return configured_url

    frontend_url = os.getenv("FRONTEND_APP_URL", "http://localhost:5173").rstrip("/")
    return f"{frontend_url}/customer/dashboard"


def _invoice_expiry_iso() -> str:
    hours = int(os.getenv("MAYAR_INVOICE_EXPIRY_HOURS", "24"))
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat(timespec="milliseconds").replace("+00:00", "Z")


@dataclass(frozen=True)
class MayarInvoiceResult:
    invoice_id: str
    transaction_id: str | None
    checkout_url: str
    expired_at_ms: int | None
    raw_response: dict[str, Any]


class MayarClient:
    def __init__(self) -> None:
        self.base_url = os.getenv("MAYAR_API_BASE_URL", DEFAULT_MAYAR_API_BASE_URL).rstrip("/")
        self.api_key = os.getenv("MAYAR_API_KEY")
        self.timeout_seconds = float(os.getenv("MAYAR_TIMEOUT_SECONDS", "12"))

    def _headers(self) -> dict[str, str]:
        if not self.api_key:
            raise HTTPException(status_code=503, detail="Mayar API key is not configured.")
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

    def create_invoice(self, *, application: dict[str, Any], payment_breakdown: dict[str, Any]) -> MayarInvoiceResult:
        payload = self._build_invoice_payload(application=application, payment_breakdown=payment_breakdown)

        try:
            response = httpx.post(
                f"{self.base_url}/invoice/create",
                headers=self._headers(),
                json=payload,
                timeout=self.timeout_seconds,
            )
            response.raise_for_status()
        except httpx.HTTPStatusError as error:
            raise HTTPException(
                status_code=502,
                detail=f"Mayar invoice creation failed with status {error.response.status_code}.",
            ) from error
        except httpx.HTTPError as error:
            raise HTTPException(status_code=503, detail="Mayar invoice service is temporarily unavailable.") from error

        body = response.json()
        data = body.get("data") or {}
        invoice_id = data.get("id")
        checkout_url = data.get("link") or data.get("paymentUrl")
        if not invoice_id or not checkout_url:
            raise HTTPException(status_code=502, detail="Mayar invoice response is missing invoice id or checkout URL.")

        return MayarInvoiceResult(
            invoice_id=invoice_id,
            transaction_id=data.get("transactionId"),
            checkout_url=checkout_url,
            expired_at_ms=data.get("expiredAt"),
            raw_response=body,
        )

    def get_invoice(self, invoice_id: str) -> dict[str, Any]:
        try:
            response = httpx.get(
                f"{self.base_url}/invoice/{invoice_id}",
                headers=self._headers(),
                timeout=self.timeout_seconds,
            )
            response.raise_for_status()
        except httpx.HTTPStatusError as error:
            raise HTTPException(
                status_code=502,
                detail=f"Mayar invoice status check failed with status {error.response.status_code}.",
            ) from error
        except httpx.HTTPError as error:
            raise HTTPException(status_code=503, detail="Mayar invoice status service is temporarily unavailable.") from error
        return response.json()

    def _build_invoice_payload(self, *, application: dict[str, Any], payment_breakdown: dict[str, Any]) -> dict[str, Any]:
        application_code = application["application_code"]
        subscription_months = int(application.get("subscription_months") or payment_breakdown["subscription_months"])
        subtotal_idr = int(payment_breakdown["subtotal_idr"])
        vat_amount_idr = int(payment_breakdown["vat_amount_idr"])

        items = [
            {
                "quantity": 1,
                "rate": subtotal_idr,
                "description": f"Waste collection subscription - {subscription_months} months",
            }
        ]
        if vat_amount_idr > 0:
            items.append({"quantity": 1, "rate": vat_amount_idr, "description": "VAT 11%"})

        return {
            "name": application["customer_name"],
            "email": application["email"],
            "mobile": application["phone"],
            "redirectUrl": _payment_redirect_url(),
            "description": f"Logistics service subscription {application_code}",
            "expiredAt": _invoice_expiry_iso(),
            "items": items,
            "extraData": {
                "noCustomer": application.get("customer_profile_id") or application["email"],
                "idProd": application_code,
                "applicationId": application["id"],
                "applicationCode": application_code,
            },
        }

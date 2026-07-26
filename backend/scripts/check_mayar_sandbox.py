"""Validate the Mayar sandbox configuration without creating a payment."""

from __future__ import annotations

import os
import sys

import httpx


SANDBOX_BASE_URL = "https://api.mayar.club/hl/v1"


def _env_bool(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes", "on"}


def _fail(message: str) -> int:
    print(f"FAILED: {message}", file=sys.stderr)
    return 1


def main() -> int:
    enabled = _env_bool("MAYAR_ENABLED")
    api_key = os.getenv("MAYAR_API_KEY", "").strip()
    base_url = os.getenv("MAYAR_API_BASE_URL", "").strip().rstrip("/")
    redirect_url = os.getenv("MAYAR_REDIRECT_URL", "").strip()
    timeout_seconds = float(os.getenv("MAYAR_TIMEOUT_SECONDS", "12"))

    print("Mayar sandbox readiness")
    print(f"  enabled: {'yes' if enabled else 'no'}")
    print(f"  API key: {'configured (hidden)' if api_key else 'missing'}")
    print(f"  base URL: {base_url or 'missing'}")
    print(f"  redirect URL: {redirect_url or 'missing'}")

    if not enabled:
        return _fail("MAYAR_ENABLED must be true for the defense demo.")
    if not api_key:
        return _fail("MAYAR_API_KEY is missing.")
    if base_url != SANDBOX_BASE_URL:
        return _fail(f"MAYAR_API_BASE_URL must be {SANDBOX_BASE_URL}.")
    if not redirect_url.startswith(("http://localhost:", "https://")):
        return _fail("MAYAR_REDIRECT_URL must use localhost for local testing or HTTPS on the server.")

    try:
        response = httpx.get(
            f"{base_url}/invoice",
            headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
            timeout=timeout_seconds,
        )
    except httpx.HTTPError as error:
        return _fail(f"sandbox API could not be reached ({type(error).__name__}).")

    print(f"  API probe: HTTP {response.status_code}")
    if response.status_code != 200:
        return _fail("sandbox API rejected the request; verify the Read & Write API key.")

    print("READY: Mayar sandbox is reachable and the configured API key is accepted.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

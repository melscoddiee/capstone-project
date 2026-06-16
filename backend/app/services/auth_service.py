import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, status


JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_DAYS = 1
LEGACY_VENDOR_AUTH_ENV = "ENABLE_LEGACY_VENDOR_AUTH"
_UNSAFE_SECRETS = {"change-me", "changeme", "secret", "your-secret-key"}


def is_legacy_vendor_auth_enabled() -> bool:
    return os.getenv(LEGACY_VENDOR_AUTH_ENV, "false").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def require_legacy_vendor_auth_enabled() -> None:
    if not is_legacy_vendor_auth_enabled():
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Legacy vendor authentication is disabled. Use Supabase Auth instead.",
        )


def _get_jwt_secret() -> str:
    secret = (os.getenv("JWT_SECRET_KEY") or os.getenv("SECRET_KEY") or "").strip()
    if not secret:
        raise RuntimeError(
            "JWT_SECRET_KEY or SECRET_KEY is required when legacy vendor authentication is enabled."
        )

    if secret.lower() in _UNSAFE_SECRETS or len(secret) < 32:
        raise RuntimeError(
            "Legacy vendor JWT secret must be at least 32 characters and not use a default value."
        )

    return secret


def create_access_token(data: dict) -> str:
    require_legacy_vendor_auth_enabled()
    payload = data.copy()
    payload["exp"] = datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def verify_token(token: str) -> dict:
    require_legacy_vendor_auth_enabled()
    try:
        return jwt.decode(token, _get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

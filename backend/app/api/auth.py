import logging
import os
import time

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from app.core.supabase_client import SUPABASE_URL, supabase_admin
from app.core.profile_cache import cache_profile, read_cached_profile
from app.core.rbac import normalize_role
from app.services.resource_service import sync_driver_master_records
from app.services.optimization.common import _execute_with_retry, _is_transient_supabase_error


logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)
_TOKEN_CACHE: dict[str, dict] = {}
_LOCAL_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET")
_LOCAL_JWT_ISSUER = os.getenv("SUPABASE_JWT_ISSUER", f"{SUPABASE_URL}/auth/v1")
_LOCAL_JWT_AUDIENCE = os.getenv("SUPABASE_JWT_AUDIENCE", "authenticated")
_JWKS_URL = f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"
_LOCAL_JWT_JWKS = PyJWKClient(_JWKS_URL)
_HMAC_ALGORITHMS = {"HS256", "HS384", "HS512"}
_ASYMMETRIC_ALGORITHMS = {"RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "EdDSA"}


def _extract_claims(claims_response):
    if isinstance(claims_response, dict):
        if isinstance(claims_response.get("claims"), dict):
            return claims_response["claims"]
        return claims_response
    return getattr(claims_response, "claims", None) or {}


def _read_cached_auth_user(token: str):
    cached = _TOKEN_CACHE.get(token)
    if not cached:
        return None

    expires_at = cached.get("expires_at")
    if expires_at and expires_at <= time.time():
        _TOKEN_CACHE.pop(token, None)
        return None

    return {"id": cached["id"], "claims": cached["claims"]}


def _cache_auth_user(token: str, claims: dict, user_id: str):
    expires_at = claims.get("exp")
    try:
        expires_at = float(expires_at) if expires_at is not None else None
    except (TypeError, ValueError):
        expires_at = None

    _TOKEN_CACHE[token] = {
        "id": user_id,
        "claims": claims,
        "expires_at": expires_at,
    }


def _attach_driver_code(profile: dict) -> dict:
    profile_role = normalize_role(profile.get("requested_role") or profile.get("role"))
    if profile_role != "driver":
        return profile

    try:
        drivers = sync_driver_master_records()
    except Exception:
        logger.exception("DRIVER CODE SYNC FAILED FOR PROFILE %s", profile.get("id"))
        return profile

    driver = next(
        (
            item
            for item in drivers
            if str(item.get("profile_id")) == str(profile.get("id"))
        ),
        None,
    )

    if not driver:
        return profile

    return {
        **profile,
        "driver_id": driver.get("driver_code"),
        "driver_code": driver.get("driver_code"),
        "driver_master_id": driver.get("id"),
    }


def _verify_token_locally(token: str):
    try:
        header = jwt.get_unverified_header(token)
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    algorithm = header.get("alg")
    if not algorithm:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    if algorithm in _HMAC_ALGORITHMS:
        if not _LOCAL_JWT_SECRET:
            return None

        try:
            return jwt.decode(
                token,
                _LOCAL_JWT_SECRET,
                algorithms=[algorithm],
                audience=_LOCAL_JWT_AUDIENCE,
                issuer=_LOCAL_JWT_ISSUER,
                options={
                    "require": ["exp", "iat", "iss", "sub"],
                },
            )
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(status_code=401, detail="Invalid or expired token") from exc
        except jwt.InvalidTokenError as exc:
            logger.warning("LOCAL HMAC TOKEN VALIDATION FAILED: %s", exc)
            raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    try:
        if algorithm in _ASYMMETRIC_ALGORITHMS:
            signing_key = _LOCAL_JWT_JWKS.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=[algorithm],
                audience=_LOCAL_JWT_AUDIENCE,
                issuer=_LOCAL_JWT_ISSUER,
                options={
                    "require": ["exp", "iat", "iss", "sub"],
                },
            )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc
    except jwt.InvalidTokenError as exc:
        logger.warning("LOCAL ASYMMETRIC TOKEN VALIDATION FAILED: %s", exc)
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc
    except Exception as exc:
        logger.warning("LOCAL JWKS LOOKUP FAILED: %s", exc)
        return None

    return None


def _get_auth_user(token: str):
    local_claims = _verify_token_locally(token)
    if local_claims:
        user_id = local_claims.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        _cache_auth_user(token, local_claims, user_id)
        return {"id": user_id, "claims": local_claims}

    try:
        claims_response = _execute_with_retry(
            lambda: supabase_admin.auth.get_claims(token),
            attempts=4,
            base_delay_seconds=0.45,
        )
    except Exception as exc:
        logger.warning("TOKEN VALIDATION FAILED: %s", exc)
        if _is_transient_supabase_error(exc):
            cached_auth_user = _read_cached_auth_user(token)
            if cached_auth_user:
                logger.info("AUTH TOKEN CACHE HIT AFTER TRANSIENT AUTH FAILURE")
                return cached_auth_user
            raise HTTPException(
                status_code=503,
                detail="Authentication service is temporarily unavailable. Please try again.",
            ) from exc
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    claims = _extract_claims(claims_response)
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    _cache_auth_user(token, claims, user_id)
    return {"id": user_id, "claims": claims}


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = credentials.credentials
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token")

    auth_user = _get_auth_user(token)
    user_id = auth_user.get("id")

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    # Read-through cache: skip the per-request profile query when a fresh copy is
    # cached. Write paths that change auth-relevant fields (status/role) call
    # invalidate_profile_cache, so approvals surface immediately; the short TTL
    # bounds staleness for any other change.
    cached_profile = read_cached_profile(user_id)
    if cached_profile is not None:
        return cached_profile

    try:
        profile = _execute_with_retry(
            lambda: (
                supabase_admin.table("profiles")
                .select("*")
                .eq("id", user_id)
                # maybe_single() returns data=None for 0 rows instead of raising
                # PGRST116, so a missing profile becomes a clean 401 below rather
                # than a 500 (a stale/valid token without a profiles row).
                .maybe_single()
                .execute()
            )
        )
    except Exception as exc:
        logger.exception("PROFILE LOOKUP FAILED FOR USER %s", user_id)
        if _is_transient_supabase_error(exc):
            stale_profile = read_cached_profile(user_id)
            if stale_profile:
                logger.info("PROFILE CACHE HIT AFTER TRANSIENT PROFILE LOOKUP FAILURE")
                return stale_profile
        raise HTTPException(status_code=500, detail="Failed to load user profile") from exc

    if not getattr(profile, "data", None):
        raise HTTPException(status_code=401, detail="User profile not found")

    enriched_profile = _attach_driver_code(profile.data)
    cache_profile(user_id, enriched_profile)
    return enriched_profile

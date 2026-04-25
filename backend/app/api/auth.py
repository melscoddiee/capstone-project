import logging

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.supabase_client import supabase_admin


logger = logging.getLogger(__name__)
security = HTTPBearer(auto_error=False)


def _get_auth_user(token: str):
    try:
        response = supabase_admin.auth.get_user(token)
    except Exception as exc:
        logger.warning("TOKEN VALIDATION FAILED: %s", exc)
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    auth_user = getattr(response, "user", None)
    if not auth_user:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    return auth_user


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = credentials.credentials
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token")

    auth_user = _get_auth_user(token)
    user_id = getattr(auth_user, "id", None)

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    try:
        profile = (
            supabase_admin.table("profiles")
            .select("*")
            .eq("id", user_id)
            .single()
            .execute()
        )
    except Exception as exc:
        logger.exception("PROFILE LOOKUP FAILED FOR USER %s", user_id)
        raise HTTPException(status_code=500, detail="Failed to load user profile") from exc

    if not profile.data:
        raise HTTPException(status_code=401, detail="User profile not found")

    return profile.data

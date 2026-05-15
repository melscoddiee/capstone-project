from datetime import datetime, timezone

from fastapi import HTTPException
from supabase_auth.errors import AuthApiError

from app.core.rbac import expand_role_aliases, normalize_role
from app.core.supabase_client import supabase_admin
from app.schemas.admin import AdminCreateUserRequest


ALLOWED_ROLES = {"super_admin", "admin_operational", "driver", "vendor", "procurement_staff"}
ALLOWED_ACTIONS = {"accept", "send_back", "reject", "hold"}


def _get_profile_by_id(user_id: str):
    profile = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("id", user_id)
        .single()
        .execute()
    )

    if not profile.data:
        raise HTTPException(status_code=404, detail="Profile not found")

    return profile.data


def _ensure_unique_profile_fields(email: str, username: str, exclude_user_id: str | None = None):
    email_query = supabase_admin.table("profiles").select("id").eq("email", email)
    username_query = supabase_admin.table("profiles").select("id").eq("username", username)

    if exclude_user_id:
        email_query = email_query.neq("id", exclude_user_id)
        username_query = username_query.neq("id", exclude_user_id)

    email_result = email_query.limit(1).execute()
    username_result = username_query.limit(1).execute()

    if email_result.data:
        raise HTTPException(status_code=409, detail="Email is already registered")

    if username_result.data:
        raise HTTPException(status_code=409, detail="Username is already registered")


def create_user_by_admin(payload: AdminCreateUserRequest, created_by: str):
    normalized_role = normalize_role(payload.role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    _ensure_unique_profile_fields(payload.email, payload.username)

    try:
        created_user = supabase_admin.auth.admin.create_user(
            {
                "email": payload.email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {
                    "created_by_admin": True,
                    "requested_role": normalized_role,
                },
            }
        )
    except AuthApiError as exc:
        message = str(exc)

        if "already been registered" in message.lower():
            raise HTTPException(
                status_code=409,
                detail="A user with this email address has already been registered",
            )

        raise HTTPException(status_code=400, detail=message)

    user = getattr(created_user, "user", None)
    if not user:
        raise HTTPException(status_code=500, detail="Failed to create auth user")

    profile_payload = {
        "id": user.id,
        "username": payload.username,
        "full_name": payload.full_name,
        "email": payload.email,
        "phone": payload.phone,
        "role": normalized_role,
        "requested_role": normalized_role,
        "site": payload.site,
        "status": "approved",
    }

    inserted = supabase_admin.table("profiles").insert(profile_payload).execute()

    if not inserted.data:
        try:
            supabase_admin.auth.admin.delete_user(user.id)
        except Exception:
            pass
        raise HTTPException(status_code=500, detail="Failed to insert profile")

    return {
        "message": "User created successfully",
        "created_by": created_by,
        "user": inserted.data[0],
    }


def approve_user_by_admin(user_id: str, role: str):
    normalized_role = normalize_role(role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    existing_profile = _get_profile_by_id(user_id)

    updated = (
        supabase_admin.table("profiles")
        .update(
            {
                "role": normalized_role,
                "requested_role": normalized_role,
                "status": "approved",
            }
        )
        .eq("id", user_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to approve user")

    return {
        "message": "User approved successfully",
        "previous_status": existing_profile.get("status"),
        "user": updated.data[0],
    }


def apply_account_action(user_id: str, role: str, action: str, reason: str | None, reviewer_id: str):
    normalized_role = normalize_role(role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    if action not in ALLOWED_ACTIONS:
        raise HTTPException(status_code=400, detail="Invalid action")

    if action in {"send_back", "reject", "hold"} and not reason:
        raise HTTPException(
            status_code=400,
            detail="Reason is required for send back, reject, or hold action",
        )

    existing_profile = _get_profile_by_id(user_id)

    update_payload = {
        "reviewed_by": reviewer_id,
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
        "review_note": reason,
    }

    if action == "accept":
        update_payload["role"] = normalized_role
        update_payload["requested_role"] = normalized_role
        update_payload["status"] = "approved"
    elif action == "send_back":
        update_payload["status"] = "send_back"
    elif action == "reject":
        update_payload["status"] = "rejected"
    elif action == "hold":
        update_payload["status"] = "on_hold"

    updated = (
        supabase_admin.table("profiles")
        .update(update_payload)
        .eq("id", user_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to apply account action")

    return {
        "message": f"Account action '{action}' applied successfully",
        "previous_status": existing_profile.get("status"),
        "user": updated.data[0],
    }


def list_accounts(role: str):
    normalized_role = normalize_role(role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    role_aliases = list(expand_role_aliases(normalized_role))
    requested_role_result = (
        supabase_admin.table("profiles")
        .select("*")
        .in_("requested_role", role_aliases)
        .execute()
    )
    assigned_role_result = (
        supabase_admin.table("profiles")
        .select("*")
        .in_("role", role_aliases)
        .execute()
    )

    merged_profiles: dict[str, dict] = {}
    for profile in (requested_role_result.data or []) + (assigned_role_result.data or []):
        profile_id = profile.get("id")
        if profile_id:
            merged_profiles[profile_id] = profile

    return list(merged_profiles.values())


def get_account_detail(user_id: str):
    return _get_profile_by_id(user_id)


def update_account_detail(user_id: str, payload: dict):
    if not payload:
        raise HTTPException(status_code=400, detail="No profile fields to update")

    if "email" in payload or "username" in payload:
        current_profile = _get_profile_by_id(user_id)
        _ensure_unique_profile_fields(
            payload.get("email", current_profile["email"]),
            payload.get("username", current_profile["username"]),
            exclude_user_id=user_id,
        )

    updated = (
        supabase_admin.table("profiles")
        .update(payload)
        .eq("id", user_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to update profile")

    return updated.data[0]

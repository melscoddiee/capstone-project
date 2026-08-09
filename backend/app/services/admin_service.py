from datetime import datetime, timezone

from fastapi import HTTPException
from supabase_auth.errors import AuthApiError

from app.core.profile_cache import invalidate_profile_cache
from app.core.rbac import expand_role_aliases, normalize_role
from app.core.supabase_client import supabase_admin
from app.schemas.admin import AdminCreateUserRequest
from app.services.resource_service import sync_driver_master_records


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


def _get_reviewer_profile(reviewer_id: str | None) -> dict | None:
    if not reviewer_id:
        return None

    response = (
        supabase_admin.table("profiles")
        .select("id,full_name,username,email,role,requested_role")
        .eq("id", reviewer_id)
        .limit(1)
        .execute()
    )

    return (response.data or [None])[0]


def _format_reviewer_display_name(reviewer: dict | None, reviewer_id: str | None) -> str | None:
    if not reviewer and not reviewer_id:
        return None

    if reviewer:
        return (
            reviewer.get("full_name")
            or reviewer.get("username")
            or reviewer.get("email")
            or reviewer.get("id")
        )

    return reviewer_id


def _attach_reviewer_detail(profile: dict) -> dict:
    reviewer_id = profile.get("reviewed_by")
    reviewer = _get_reviewer_profile(reviewer_id)

    return {
        **profile,
        "reviewer": reviewer,
        "reviewer_display_name": _format_reviewer_display_name(reviewer, reviewer_id),
        "reviewer_email": reviewer.get("email") if reviewer else None,
        "reviewer_role": reviewer.get("role") or reviewer.get("requested_role") if reviewer else None,
    }


def _attach_driver_codes(profiles: list[dict]) -> list[dict]:
    if not profiles:
        return profiles

    drivers = sync_driver_master_records()
    driver_by_profile_id = {
        str(driver.get("profile_id")): driver
        for driver in drivers
        if driver.get("profile_id")
    }

    enriched_profiles = []
    for profile in profiles:
        driver = driver_by_profile_id.get(str(profile.get("id")))
        enriched_profiles.append(
            {
                **profile,
                "driver_id": driver.get("driver_code") if driver else None,
                "driver_code": driver.get("driver_code") if driver else None,
                "driver_master_id": driver.get("id") if driver else None,
            }
        )

    return enriched_profiles


def _attach_driver_code(profile: dict) -> dict:
    return _attach_driver_codes([profile])[0] if profile else profile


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

    user_profile = inserted.data[0]
    if normalized_role == "driver":
        user_profile = _attach_driver_code(user_profile)

    return {
        "message": "User created successfully",
        "created_by": created_by,
        "user": user_profile,
    }


def approve_user_by_admin(user_id: str, role: str, reviewer_id: str | None = None):
    normalized_role = normalize_role(role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    if normalized_role == "vendor":
        raise HTTPException(
            status_code=409,
            detail="Vendor qualification decisions must use the vendor review workflow.",
        )

    existing_profile = _get_profile_by_id(user_id)

    if normalized_role == "driver":
        from app.services.driver_competency_service import assert_driver_approval_ready

        assert_driver_approval_ready(user_id)

    updated = (
        supabase_admin.table("profiles")
        .update(
            {
                "role": normalized_role,
                "requested_role": normalized_role,
                "status": "approved",
                "reviewed_by": reviewer_id,
                "reviewed_at": datetime.now(timezone.utc).isoformat(),
                "review_note": None,
            }
        )
        .eq("id", user_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to approve user")

    # Approval changes auth-relevant fields; drop the cached profile so the next
    # request (and the user's realtime-triggered refresh) sees "approved" at once.
    invalidate_profile_cache(user_id)

    approved_user = updated.data[0]
    if normalized_role == "driver":
        approved_user = _attach_driver_code(approved_user)
    approved_user = _attach_reviewer_detail(approved_user)

    return {
        "message": "User approved successfully",
        "previous_status": existing_profile.get("status"),
        "user": approved_user,
    }


def apply_account_action(user_id: str, role: str, action: str, reason: str | None, reviewer_id: str):
    normalized_role = normalize_role(role)
    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    if normalized_role == "vendor":
        raise HTTPException(
            status_code=409,
            detail="Vendor qualification decisions must use the vendor review workflow.",
        )

    if action not in ALLOWED_ACTIONS:
        raise HTTPException(status_code=400, detail="Invalid action")

    if action in {"send_back", "reject", "hold"} and not reason:
        raise HTTPException(
            status_code=400,
            detail="Reason is required for send back, reject, or hold action",
        )

    existing_profile = _get_profile_by_id(user_id)

    if normalized_role == "driver" and action == "accept":
        from app.services.driver_competency_service import assert_driver_approval_ready

        assert_driver_approval_ready(user_id)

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

    invalidate_profile_cache(user_id)

    updated_user = updated.data[0]
    if normalized_role == "driver" and action == "accept":
        updated_user = _attach_driver_code(updated_user)
    updated_user = _attach_reviewer_detail(updated_user)

    return {
        "message": f"Account action '{action}' applied successfully",
        "previous_status": existing_profile.get("status"),
        "user": updated_user,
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

    profiles = list(merged_profiles.values())
    if normalized_role == "driver":
        return _attach_driver_codes(profiles)

    return profiles


def get_account_detail(user_id: str):
    profile = _get_profile_by_id(user_id)
    profile_role = normalize_role(profile.get("requested_role") or profile.get("role"))
    if profile_role == "driver":
        profile = _attach_driver_code(profile)

        try:
            from app.services.driver_competency_service import get_driver_competency_summary

            profile = {
                **profile,
                "competency": get_driver_competency_summary(user_id),
            }
        except Exception as error:
            # Keep account review usable while a deployment is between the API
            # release and migration 035. Approval itself remains fail-closed.
            profile = {
                **profile,
                "competency": None,
                "competency_setup_error": str(error),
            }

    return _attach_reviewer_detail(profile)


def update_account_detail(user_id: str, payload: dict):
    if not payload:
        raise HTTPException(status_code=400, detail="No profile fields to update")

    current_profile = None
    if "email" in payload or "username" in payload:
        current_profile = _get_profile_by_id(user_id)
        _ensure_unique_profile_fields(
            payload.get("email", current_profile["email"]),
            payload.get("username", current_profile["username"]),
            exclude_user_id=user_id,
        )

    # Email is the login identity. Change it in Supabase Auth as well, otherwise
    # profiles.email drifts from the real auth credential and password reset /
    # login-by-username resolve to the wrong (or a non-existent) auth user.
    if payload.get("email"):
        new_email = payload["email"].strip().lower()
        payload = {**payload, "email": new_email}
        # Always push the email to Supabase Auth (not just when it differs from
        # profiles.email) so an already-desynced account gets repaired too.
        try:
            supabase_admin.auth.admin.update_user_by_id(
                user_id, {"email": new_email, "email_confirm": True}
            )
        except AuthApiError as exc:
            message = str(exc).lower()
            if (
                "already been registered" in message
                or "already exists" in message
                or "email_exists" in message
                or "error updating user" in message
            ):
                raise HTTPException(
                    status_code=409,
                    detail="This email is already used by another account. Please use a different email.",
                ) from exc
            raise HTTPException(status_code=400, detail=f"Failed to update email: {exc}") from exc

    updated = (
        supabase_admin.table("profiles")
        .update(payload)
        .eq("id", user_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to update profile")

    invalidate_profile_cache(user_id)
    return updated.data[0]

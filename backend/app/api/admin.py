from fastapi import APIRouter, Depends, HTTPException
from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.admin import (
    AdminAccountActionRequest,
    AdminApproveUserRequest,
    AdminCreateUserRequest,
    AdminUpdateProfileRequest,
)
from app.services.admin_service import (
    apply_account_action,
    approve_user_by_admin,
    create_user_by_admin,
    get_account_detail,
    list_accounts,
    update_account_detail,
)

router = APIRouter()


def super_admin_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


def account_admin_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


def _ensure_account_scope(user: dict, role: str | None):
    normalized_role = (role or "").strip()

    if has_assigned_role(user, "super_admin"):
        return normalized_role

    if has_assigned_role(user, "admin_operational") and normalized_role == "driver":
        return normalized_role

    raise HTTPException(status_code=403, detail="Forbidden")


@router.post("/users")
def create_user(payload: AdminCreateUserRequest, user=Depends(super_admin_only)):
    return create_user_by_admin(payload, created_by=user["id"])


@router.put("/approve/{user_id}")
def approve_user(
    user_id: str,
    payload: AdminApproveUserRequest,
    user=Depends(super_admin_only),
):
    return approve_user_by_admin(user_id, payload.role, reviewer_id=user["id"])


@router.put("/accounts/{user_id}/action")
def account_action(
    user_id: str,
    payload: AdminAccountActionRequest,
    user=Depends(account_admin_only),
):
    _ensure_account_scope(user, payload.role)
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))

    return apply_account_action(
        user_id=user_id,
        role=payload.role,
        action=payload.action,
        reason=payload.reason,
        reviewer_id=user["id"],
    )


@router.get("/accounts/{role}")
def get_accounts(role: str, user=Depends(account_admin_only)):
    _ensure_account_scope(user, role)
    return {"data": list_accounts(role)}


@router.get("/accounts/{user_id}/detail")
def get_account(user_id: str, user=Depends(account_admin_only)):
    detail = get_account_detail(user_id)
    _ensure_account_scope(user, detail.get("role") or detail.get("requested_role"))
    return {"data": detail}


@router.put("/accounts/{user_id}")
def update_account(
    user_id: str,
    payload: AdminUpdateProfileRequest,
    user=Depends(account_admin_only),
):
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))

    if hasattr(payload, "model_dump"):
        cleaned_payload = payload.model_dump(exclude_none=True)
    else:
        cleaned_payload = payload.dict(exclude_none=True)

    return {"data": update_account_detail(user_id, cleaned_payload)}

# from fastapi import APIRouter, Depends, HTTPException
# from app.api.auth import get_current_user

# router = APIRouter()

# def admin_only(user=Depends(get_current_user)):
#     if user.get("role") != "admin":
#         raise HTTPException(status_code=403, detail="Forbidden")
#     return user

# @router.put("/approve/{user_id}")
# def approve_user(user_id: str, role: str, user=Depends(admin_only)):
#     return {"message": "User approved"}


# from fastapi import APIRouter

# router = APIRouter()

# @router.put("/approve/{user_id}")
# def approve_user(user_id: str, role: str):
#     # update role dari pending ke role asli
#     return {"message": "User approved"}

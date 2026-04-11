from fastapi import APIRouter, Depends, HTTPException
from app.api.auth import get_current_user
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


def admin_only(user=Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.post("/users")
def create_user(payload: AdminCreateUserRequest, user=Depends(admin_only)):
    return create_user_by_admin(payload, created_by=user["id"])


@router.put("/approve/{user_id}")
def approve_user(
    user_id: str,
    payload: AdminApproveUserRequest,
    user=Depends(admin_only),
):
    return approve_user_by_admin(user_id, payload.role)


@router.put("/accounts/{user_id}/action")
def account_action(
    user_id: str,
    payload: AdminAccountActionRequest,
    user=Depends(admin_only),
):
    return apply_account_action(
        user_id=user_id,
        role=payload.role,
        action=payload.action,
        reason=payload.reason,
        reviewer_id=user["id"],
    )


@router.get("/accounts/{role}")
def get_accounts(role: str, user=Depends(admin_only)):
    return {"data": list_accounts(role)}


@router.get("/accounts/{user_id}/detail")
def get_account(user_id: str, user=Depends(admin_only)):
    return {"data": get_account_detail(user_id)}


@router.put("/accounts/{user_id}")
def update_account(
    user_id: str,
    payload: AdminUpdateProfileRequest,
    user=Depends(admin_only),
):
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

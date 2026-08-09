from fastapi import APIRouter, Depends, HTTPException
from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.admin import (
    AdminCompetencyResultRequest,
    AdminCompetencyScheduleRequest,
    AdminAccountActionRequest,
    AdminApproveUserRequest,
    AdminCreateUserRequest,
    AdminSimVerificationRequest,
    AdminUpdateProfileRequest,
    SimOcrResultRequest,
)
from app.services.driver_competency_service import (
    get_driver_competency_summary,
    list_competency_monitoring,
    record_competency_test_result,
    review_driver_sim,
    save_driver_sim_ocr,
    schedule_competency_test,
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


@router.get("/driver-competency/monitoring")
def competency_monitoring(user=Depends(account_admin_only)):
    return {"data": list_competency_monitoring()}


@router.get("/accounts/{user_id}/competency")
def account_competency(user_id: str, user=Depends(account_admin_only)):
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))
    return {"data": get_driver_competency_summary(user_id)}


@router.post("/accounts/{user_id}/sim-ocr")
def account_sim_ocr(user_id: str, payload: SimOcrResultRequest, user=Depends(account_admin_only)):
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))
    values = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return {"data": save_driver_sim_ocr(user_id, **values)}


@router.put("/accounts/{user_id}/sim-verification")
def account_sim_verification(
    user_id: str,
    payload: AdminSimVerificationRequest,
    user=Depends(account_admin_only),
):
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))
    values = payload.model_dump(mode="json") if hasattr(payload, "model_dump") else payload.dict()
    return {"data": review_driver_sim(user_id, values, user["id"])}


@router.post("/accounts/{user_id}/competency-tests")
def create_competency_test(
    user_id: str,
    payload: AdminCompetencyScheduleRequest,
    user=Depends(account_admin_only),
):
    existing_profile = get_account_detail(user_id)
    _ensure_account_scope(user, existing_profile.get("role") or existing_profile.get("requested_role"))
    values = payload.model_dump(mode="json") if hasattr(payload, "model_dump") else payload.dict()
    return {"data": schedule_competency_test(user_id, values, user["id"])}


@router.put("/competency-tests/{test_id}")
def update_competency_test(
    test_id: str,
    payload: AdminCompetencyResultRequest,
    user=Depends(account_admin_only),
):
    values = payload.model_dump(mode="json") if hasattr(payload, "model_dump") else payload.dict()
    return {"data": record_competency_test_result(test_id, values, user["id"])}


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

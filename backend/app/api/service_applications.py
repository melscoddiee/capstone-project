import json

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.service_application import ServiceApplicationAdminAction, ServiceApplicationCreate, ServiceApplicationResponse
from app.services.service_application_service import (
    approve_service_application_for_admin,
    confirm_service_application_manual_payment,
    create_customer_mayar_payment,
    create_service_application,
    get_service_application_for_admin,
    get_customer_service_overview,
    handle_mayar_webhook,
    list_service_applications_for_admin,
    reject_service_application_for_admin,
    retry_service_application_mayar_invoice,
    verify_customer_mayar_payment,
)
from app.services.payments.mayar_webhook import verify_mayar_webhook_request


router = APIRouter()


@router.post("", response_model=ServiceApplicationResponse)
def post_service_application(payload: ServiceApplicationCreate):
    return create_service_application(payload)


@router.post("/customer", response_model=ServiceApplicationResponse)
def post_customer_service_application(payload: ServiceApplicationCreate, user=Depends(get_current_user)):
    if not has_assigned_role(user, "customer"):
        raise HTTPException(status_code=403, detail="Customer account is required")

    return create_service_application(payload, customer_profile_id=user["id"])


@router.get("/customer/me")
def get_customer_service_application(user=Depends(get_current_user)):
    if not has_assigned_role(user, "customer"):
        raise HTTPException(status_code=403, detail="Customer account is required")

    return get_customer_service_overview(user["id"])


@router.post("/customer/me/payment", response_model=ServiceApplicationResponse)
def post_customer_service_payment(user=Depends(get_current_user)):
    if not has_assigned_role(user, "customer"):
        raise HTTPException(status_code=403, detail="Customer account is required")

    return create_customer_mayar_payment(user["id"])


@router.post("/customer/me/payment/verify")
def post_customer_service_payment_verify(user=Depends(get_current_user)):
    if not has_assigned_role(user, "customer"):
        raise HTTPException(status_code=403, detail="Customer account is required")

    return verify_customer_mayar_payment(user["id"])


def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/admin")
def get_admin_service_applications(user=Depends(operations_only)):
    applications = list_service_applications_for_admin()
    return {
        "data": applications,
        "meta": {
            "total": len(applications),
        },
    }


@router.get("/admin/{application_id}")
def get_admin_service_application_detail(application_id: str, user=Depends(operations_only)):
    return {"data": get_service_application_for_admin(application_id)}


@router.post("/admin/{application_id}/approve")
def post_admin_approve_service_application(application_id: str, payload: ServiceApplicationAdminAction, user=Depends(operations_only)):
    return {"data": approve_service_application_for_admin(application_id, user["id"], payload.note)}


@router.post("/admin/{application_id}/reject")
def post_admin_reject_service_application(application_id: str, payload: ServiceApplicationAdminAction, user=Depends(operations_only)):
    return {"data": reject_service_application_for_admin(application_id, user["id"], payload.note)}


@router.post("/admin/{application_id}/confirm-manual-payment")
def post_admin_confirm_manual_payment(application_id: str, payload: ServiceApplicationAdminAction, user=Depends(operations_only)):
    return {"data": confirm_service_application_manual_payment(application_id, user["id"], payload.note)}


@router.post("/admin/{application_id}/retry-mayar-invoice")
def post_admin_retry_mayar_invoice(application_id: str, user=Depends(operations_only)):
    return {"data": retry_service_application_mayar_invoice(application_id)}


@router.post("/payments/mayar/webhook")
async def post_mayar_payment_webhook(request: Request):
    body = await request.body()
    webhook_context = verify_mayar_webhook_request(request.headers, body)
    try:
        payload = json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid Mayar webhook JSON payload.") from exc

    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Invalid Mayar webhook payload.")

    return handle_mayar_webhook(payload, webhook_context=webhook_context)

from fastapi import APIRouter, Depends, HTTPException

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.pickup import (
    GenerateBatchRequest,
    RegenerateBatchRequest,
    ResetBatchRequest,
    SendToOptimizationRequest,
    ValidateBatchRequest,
)
from app.services.pickup_generation_service import (
    generate_pickup_jobs_for_date,
    regenerate_pickup_jobs_for_date,
)
from app.services.pickup_service import (
    get_pickup_job_detail,
    list_pickup_jobs,
    queue_pickup_jobs,
    reset_pickup_batch,
    validate_pickup_batch,
)


router = APIRouter()


def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/jobs")
def get_pickup_jobs(user=Depends(operations_only)):
    jobs = list_pickup_jobs()
    return {
        "data": jobs,
        "meta": {
            "total": len(jobs),
            "page": 1,
            "page_size": len(jobs),
        },
    }


@router.get("/jobs/{job_code}")
def get_pickup_job(job_code: str, user=Depends(operations_only)):
    return {"data": get_pickup_job_detail(job_code)}


@router.post("/jobs/send-to-optimization")
def send_pickup_jobs_to_optimization(
    payload: SendToOptimizationRequest,
    user=Depends(operations_only),
):
    return {"data": queue_pickup_jobs(payload.job_codes)}


@router.post("/jobs/reset-batch")
def reset_batch(
    payload: ResetBatchRequest,
    user=Depends(operations_only),
):
    return {
        "data": reset_pickup_batch(
            payload.service_date,
            reason=payload.reason,
            actor=user["id"],
        )
    }


@router.post("/jobs/validate-batch")
def validate_batch(
    payload: ValidateBatchRequest,
    user=Depends(operations_only),
):
    return {"data": validate_pickup_batch(payload.service_date)}


@router.post("/jobs/generate-batch")
def generate_batch(
    payload: GenerateBatchRequest,
    user=Depends(operations_only),
):
    return {"data": generate_pickup_jobs_for_date(payload.service_date, write=True)}


@router.post("/jobs/regenerate-batch")
def regenerate_batch(
    payload: RegenerateBatchRequest,
    user=Depends(operations_only),
):
    return {
        "data": regenerate_pickup_jobs_for_date(
            payload.service_date,
            dry_run=payload.dry_run,
            reason=payload.reason,
            actor=user["id"],
        )
    }

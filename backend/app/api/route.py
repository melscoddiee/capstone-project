from fastapi import APIRouter, Depends, HTTPException
from typing import Optional

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.route import AdjustClusterRequest, AssignDriverRequest, OptimizationRunRequest
from app.services.optimization_service import (
    adjust_cluster,
    create_optimization_run,
    get_latest_optimization_run_for_service_date,
    generate_clusters_for_run,
    get_optimization_run,
    get_optimization_status,
    get_route_detail,
    optimize_run,
)
from app.services.route_service import assign_route_to_driver
from app.services.route_service import create_route_evidence_signed_url
from app.services.route_service import get_route_history
from app.services.route_service import get_route_issues
from app.services.route_service import get_route_monitoring
from app.services.route_service import get_route_driver_recommendations


router = APIRouter()


def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/optimization/status")
def optimization_status(user=Depends(operations_only)):
    return {"data": get_optimization_status()}


@router.post("/optimization/run")
def run_optimization(
    payload: OptimizationRunRequest,
    user=Depends(operations_only),
):
    return {
        "data": create_optimization_run(
            service_date=payload.service_date,
            trigger_type=payload.trigger_type,
            job_codes=payload.job_codes,
            force_run=payload.force_run,
        )
    }


@router.get("/optimization/runs/{run_id}")
def get_run_detail(run_id: str, user=Depends(operations_only)):
    return {"data": get_optimization_run(run_id)}


@router.get("/optimization/runs/by-date/{service_date}")
def get_latest_run_for_service_date(service_date: str, user=Depends(operations_only)):
    return {"data": get_latest_optimization_run_for_service_date(service_date)}


@router.post("/optimization/runs/{run_id}/clusters/generate")
def generate_clusters(run_id: str, user=Depends(operations_only)):
    return {"data": generate_clusters_for_run(run_id)}


@router.post("/optimization/runs/{run_id}/optimize")
def execute_optimization(run_id: str, user=Depends(operations_only)):
    return {"data": optimize_run(run_id)}


@router.post("/clusters/{cluster_id}/adjust")
def update_cluster(
    cluster_id: str,
    payload: AdjustClusterRequest,
    user=Depends(operations_only),
):
    return {
        "data": adjust_cluster(
            cluster_id=cluster_id,
            action=payload.action,
            vehicle_code=payload.vehicle_code,
            split_label_a=payload.split_label_a,
            split_label_b=payload.split_label_b,
            reason=payload.reason,
        )
    }


@router.get("/routes/{route_id}")
def get_route(route_id: str, user=Depends(operations_only)):
    return {"data": get_route_detail(route_id)}


@router.post("/routes/{route_id}/assign-driver")
def assign_driver(route_id: str, payload: AssignDriverRequest, user=Depends(operations_only)):
    return {
        "data": assign_route_to_driver(
            route_id,
            payload.driver_id,
            override_reason=payload.override_reason,
            assigned_by=user.get("id"),
        )
    }


@router.get("/routes/{route_id}/driver-recommendations")
def route_driver_recommendations(route_id: str, user=Depends(operations_only)):
    return {"data": get_route_driver_recommendations(route_id)}


@router.get("/monitoring")
def route_monitoring(service_date: Optional[str] = None, user=Depends(operations_only)):
    return {"data": get_route_monitoring(service_date)}


@router.get("/history")
def route_history(service_date: Optional[str] = None, user=Depends(operations_only)):
    return {"data": get_route_history(service_date)}


@router.get("/issues")
def route_issues(service_date: Optional[str] = None, user=Depends(operations_only)):
    return {"data": get_route_issues(service_date)}


@router.post("/issues/evidence-url")
def route_issue_evidence_url(payload: dict, user=Depends(operations_only)):
    file_reference = str(payload.get("file_reference") or "").strip()
    if not file_reference:
        raise HTTPException(status_code=422, detail="file_reference is required")
    return {"data": create_route_evidence_signed_url(file_reference)}

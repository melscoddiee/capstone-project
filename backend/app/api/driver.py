from fastapi import APIRouter, Depends, HTTPException

from app.api.auth import get_current_user
from app.schemas.route import CompleteStopRequest, DriverLocationUpdateRequest, DriverRouteIssueRequest
from app.services.route_service import (
    complete_driver_stop,
    get_driver_dashboard,
    interrupt_driver_route,
    reject_driver_route,
    start_driver_route,
    update_driver_location,
)


router = APIRouter()


def driver_only(user=Depends(get_current_user)):
    if user.get("role") != "driver":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/me/dashboard")
def get_dashboard(service_date: str | None = None, user=Depends(driver_only)):
    return {"data": get_driver_dashboard(user["id"], service_date=service_date)}


@router.post("/me/routes/{route_id}/start")
def start_route(route_id: str, user=Depends(driver_only)):
    return {"data": start_driver_route(user["id"], route_id)}


@router.post("/me/routes/{route_id}/reject")
def reject_route(route_id: str, payload: DriverRouteIssueRequest, user=Depends(driver_only)):
    return {
        "data": reject_driver_route(
            user["id"],
            route_id,
            reason=payload.reason,
            issue_type=payload.issue_type,
        )
    }


@router.post("/me/routes/{route_id}/interrupt")
def interrupt_route(route_id: str, payload: DriverRouteIssueRequest, user=Depends(driver_only)):
    return {
        "data": interrupt_driver_route(
            user["id"],
            route_id,
            reason=payload.reason,
            issue_type=payload.issue_type,
        )
    }


@router.post("/me/routes/{route_id}/stops/{stop_id}/complete")
def complete_stop(route_id: str, stop_id: str, payload: CompleteStopRequest, user=Depends(driver_only)):
    return {
        "data": complete_driver_stop(
            user["id"],
            route_id,
            stop_id,
            actual_bag_count=payload.actual_bag_count,
            issue_note=payload.issue_note,
        )
    }


@router.post("/me/routes/{route_id}/location")
def push_driver_location(route_id: str, payload: DriverLocationUpdateRequest, user=Depends(driver_only)):
    return {
        "data": update_driver_location(
            user["id"],
            route_id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            heading=payload.heading,
            speed_kph=payload.speed_kph,
            source=payload.source or "driver_device",
        )
    }

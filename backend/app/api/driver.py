from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from app.api.auth import get_current_user
from app.dependencies.auth import get_engine
from app.schemas.driver import DriverProfileUpdateRequest, DriverSimOcrResultRequest
from app.services.driver_competency_service import (
    get_driver_competency_summary,
    save_driver_sim_ocr,
)
from app.schemas.route import (
    CompleteStopRequest,
    DriverLocationUpdateRequest,
    DriverRouteIssueRequest,
    DriverUnavailabilityRequest,
)
from app.services.driver_service import update_driver_profile
from app.services.route_service import (
    cancel_driver_unavailability_for_profile,
    close_driver_route,
    complete_driver_stop,
    get_driver_dashboard,
    interrupt_driver_route,
    list_driver_unavailability_for_profile,
    reject_driver_route,
    report_driver_unavailability,
    start_driver_route,
    update_driver_location,
)


router = APIRouter()


def init_driver_route_tables() -> None:
    engine = get_engine()

    if engine.dialect.name != "postgresql":
        return

    statements = [
        "ALTER TABLE stop_executions ADD COLUMN IF NOT EXISTS actual_bag_count INTEGER",
        "ALTER TABLE stop_executions ADD COLUMN IF NOT EXISTS issue_note TEXT",
        "ALTER TABLE stop_executions ADD COLUMN IF NOT EXISTS proof_photo_url TEXT",
        "ALTER TABLE issues ADD COLUMN IF NOT EXISTS evidence_photo_urls TEXT",
        """
        DO $$
        BEGIN
            IF to_regclass('public.vehicles') IS NOT NULL AND to_regclass('public.vendors') IS NOT NULL THEN
                ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS vendor_id uuid;
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_constraint
                    WHERE conname = 'vehicles_vendor_id_fkey'
                ) THEN
                    ALTER TABLE public.vehicles
                        ADD CONSTRAINT vehicles_vendor_id_fkey
                        FOREIGN KEY (vendor_id) REFERENCES public.vendors(id) ON DELETE SET NULL;
                END IF;
                CREATE INDEX IF NOT EXISTS idx_vehicles_vendor_id ON public.vehicles(vendor_id);
            END IF;
        END $$;
        """,
    ]

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


def driver_only(user=Depends(get_current_user)):
    if user.get("role") != "driver":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


def driver_account_only(user=Depends(get_current_user)):
    if user.get("role") != "driver" and user.get("requested_role") != "driver":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/me/dashboard")
def get_dashboard(service_date: str | None = None, user=Depends(driver_only)):
    return {"data": get_driver_dashboard(user["id"], service_date=service_date)}


@router.put("/me/profile")
def update_profile(payload: DriverProfileUpdateRequest, user=Depends(driver_only)):
    if hasattr(payload, "model_dump"):
        cleaned_payload = payload.model_dump(exclude_none=True)
    else:
        cleaned_payload = payload.dict(exclude_none=True)

    return {"data": update_driver_profile(user["id"], cleaned_payload)}


@router.get("/me/competency")
def get_my_competency(user=Depends(driver_account_only)):
    return {"data": get_driver_competency_summary(user["id"])}


@router.post("/me/sim-ocr")
def post_my_sim_ocr(payload: DriverSimOcrResultRequest, user=Depends(driver_account_only)):
    values = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return {"data": save_driver_sim_ocr(user["id"], **values)}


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
            evidence_photo_urls=payload.evidence_photo_urls,
            also_unavailable=payload.also_unavailable,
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
            evidence_photo_urls=payload.evidence_photo_urls,
            also_unavailable=payload.also_unavailable,
        )
    }


@router.post("/me/routes/{route_id}/close")
def close_route(route_id: str, user=Depends(driver_only)):
    return {"data": close_driver_route(user["id"], route_id)}


@router.get("/me/unavailability")
def get_my_unavailability(user=Depends(driver_only)):
    return {"data": list_driver_unavailability_for_profile(user["id"])}


@router.post("/me/unavailability")
def post_my_unavailability(payload: DriverUnavailabilityRequest, user=Depends(driver_only)):
    return {
        "data": report_driver_unavailability(
            user["id"],
            payload.unavailable_date,
            reason_type=payload.reason_type,
            reason_note=payload.reason_note,
        )
    }


@router.delete("/me/unavailability/{unavailability_id}")
def delete_my_unavailability(unavailability_id: str, user=Depends(driver_only)):
    return {"data": cancel_driver_unavailability_for_profile(user["id"], unavailability_id)}


@router.post("/me/routes/{route_id}/stops/{stop_id}/complete")
def complete_stop(route_id: str, stop_id: str, payload: CompleteStopRequest, user=Depends(driver_only)):
    return {
        "data": complete_driver_stop(
            user["id"],
            route_id,
            stop_id,
            actual_bag_count=payload.actual_bag_count,
            issue_note=payload.issue_note,
            proof_photo_url=payload.proof_photo_url,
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

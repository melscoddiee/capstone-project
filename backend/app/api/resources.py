from fastapi import APIRouter, Body, Depends, HTTPException

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.services.resource_service import (
    create_depot,
    create_pickup_node,
    create_pickup_schedule,
    create_vehicle,
    get_depot_options,
    get_pickup_node_options,
    get_vehicle_options,
    list_depots,
    list_drivers,
    list_pickup_nodes,
    list_pickup_schedules,
    list_vehicles,
    toggle_depot_active,
    toggle_driver_status,
    toggle_pickup_node_active,
    toggle_pickup_schedule_active,
    toggle_vehicle_active,
    update_depot,
    update_driver,
    update_pickup_node,
    update_pickup_schedule,
    update_vehicle,
)


router = APIRouter()


def admin_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/depots")
def get_depots(user=Depends(admin_only)):
    return {"data": list_depots()}


@router.post("/depots")
def post_depot(payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": create_depot(payload)}


@router.put("/depots/{row_id}")
def put_depot(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_depot(row_id, payload)}


@router.put("/depots/{row_id}/toggle-active")
def put_depot_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_depot_active(row_id)}


@router.get("/vehicles")
def get_vehicles(user=Depends(admin_only)):
    return {"data": list_vehicles()}


@router.post("/vehicles")
def post_vehicle(payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": create_vehicle(payload)}


@router.put("/vehicles/{row_id}")
def put_vehicle(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_vehicle(row_id, payload)}


@router.put("/vehicles/{row_id}/toggle-active")
def put_vehicle_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_vehicle_active(row_id)}


@router.get("/drivers")
def get_drivers(user=Depends(admin_only)):
    return {"data": list_drivers()}


@router.put("/drivers/{row_id}")
def put_driver(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_driver(row_id, payload)}


@router.put("/drivers/{row_id}/toggle-active")
def put_driver_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_driver_status(row_id)}


@router.get("/pickup-nodes")
def get_pickup_nodes(user=Depends(admin_only)):
    return {"data": list_pickup_nodes()}


@router.post("/pickup-nodes")
def post_pickup_node(payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": create_pickup_node(payload)}


@router.put("/pickup-nodes/{row_id}")
def put_pickup_node(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_pickup_node(row_id, payload)}


@router.put("/pickup-nodes/{row_id}/toggle-active")
def put_pickup_node_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_pickup_node_active(row_id)}


@router.get("/pickup-schedules")
def get_pickup_schedules(user=Depends(admin_only)):
    return {"data": list_pickup_schedules()}


@router.post("/pickup-schedules")
def post_pickup_schedule(payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": create_pickup_schedule(payload)}


@router.put("/pickup-schedules/{row_id}")
def put_pickup_schedule(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_pickup_schedule(row_id, payload)}


@router.put("/pickup-schedules/{row_id}/toggle-active")
def put_pickup_schedule_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_pickup_schedule_active(row_id)}


@router.get("/options/pickup-nodes")
def pickup_node_options(user=Depends(admin_only)):
    return {"data": get_pickup_node_options()}


@router.get("/options/vehicles")
def vehicle_options(user=Depends(admin_only)):
    return {"data": get_vehicle_options()}


@router.get("/options/depots")
def depot_options(user=Depends(admin_only)):
    return {"data": get_depot_options()}

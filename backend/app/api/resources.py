from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role
from app.schemas.resource import (
    DepotCreate,
    DepotUpdate,
    DriverResourceUpdate,
    DriverUnavailabilityCreate,
    PickupNodeCreate,
    PickupNodeUpdate,
    PickupScheduleCreate,
    PickupScheduleUpdate,
    VehicleCreate,
    VehicleUpdate,
)
from app.services.route_service import (
    admin_cancel_driver_unavailability,
    admin_create_driver_unavailability,
    admin_list_driver_unavailability,
)
from app.services.resource_service import (
    create_depot,
    create_pickup_node,
    create_pickup_schedule,
    create_vehicle,
    get_depot_options,
    get_pickup_node_options,
    get_vendor_provider_options,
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


def resource_payload(payload, *, exclude_unset: bool = False):
    return jsonable_encoder(payload, exclude_unset=exclude_unset)


@router.get("/depots")
def get_depots(user=Depends(admin_only)):
    return {"data": list_depots()}


@router.post("/depots")
def post_depot(payload: DepotCreate, user=Depends(admin_only)):
    return {"data": create_depot(resource_payload(payload))}


@router.put("/depots/{row_id}")
def put_depot(row_id: str, payload: DepotUpdate, user=Depends(admin_only)):
    return {"data": update_depot(row_id, resource_payload(payload, exclude_unset=True))}


@router.put("/depots/{row_id}/toggle-active")
def put_depot_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_depot_active(row_id)}


@router.get("/vehicles")
def get_vehicles(user=Depends(admin_only)):
    return {"data": list_vehicles()}


@router.post("/vehicles")
def post_vehicle(payload: VehicleCreate, user=Depends(admin_only)):
    return {"data": create_vehicle(resource_payload(payload))}


@router.put("/vehicles/{row_id}")
def put_vehicle(row_id: str, payload: VehicleUpdate, user=Depends(admin_only)):
    return {"data": update_vehicle(row_id, resource_payload(payload, exclude_unset=True))}


@router.put("/vehicles/{row_id}/toggle-active")
def put_vehicle_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_vehicle_active(row_id)}


@router.get("/drivers")
def get_drivers(availability_date: str | None = None, user=Depends(admin_only)):
    return {"data": list_drivers(reference_date=availability_date)}


@router.put("/drivers/{row_id}")
def put_driver(row_id: str, payload: DriverResourceUpdate, user=Depends(admin_only)):
    return {"data": update_driver(row_id, resource_payload(payload, exclude_unset=True))}


@router.put("/drivers/{row_id}/toggle-active")
def put_driver_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_driver_status(row_id)}


@router.get("/driver-unavailability")
def get_driver_unavailability(user=Depends(admin_only)):
    return {"data": admin_list_driver_unavailability()}


@router.post("/driver-unavailability")
def post_driver_unavailability(payload: DriverUnavailabilityCreate, user=Depends(admin_only)):
    return {
        "data": admin_create_driver_unavailability(
            str(payload.driver_id),
            payload.unavailable_date.isoformat(),
            reason_type=payload.reason_type,
            reason_note=payload.reason_note,
            created_by=user.get("id"),
        )
    }


@router.delete("/driver-unavailability/{unavailability_id}")
def delete_driver_unavailability(unavailability_id: str, user=Depends(admin_only)):
    return {"data": admin_cancel_driver_unavailability(unavailability_id)}


@router.get("/pickup-nodes")
def get_pickup_nodes(user=Depends(admin_only)):
    return {"data": list_pickup_nodes()}


@router.post("/pickup-nodes")
def post_pickup_node(payload: PickupNodeCreate, user=Depends(admin_only)):
    return {"data": create_pickup_node(resource_payload(payload))}


@router.put("/pickup-nodes/{row_id}")
def put_pickup_node(row_id: str, payload: PickupNodeUpdate, user=Depends(admin_only)):
    return {"data": update_pickup_node(row_id, resource_payload(payload, exclude_unset=True))}


@router.put("/pickup-nodes/{row_id}/toggle-active")
def put_pickup_node_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_pickup_node_active(row_id)}


@router.get("/pickup-schedules")
def get_pickup_schedules(user=Depends(admin_only)):
    return {"data": list_pickup_schedules()}


@router.post("/pickup-schedules")
def post_pickup_schedule(payload: PickupScheduleCreate, user=Depends(admin_only)):
    return {"data": create_pickup_schedule(resource_payload(payload))}


@router.put("/pickup-schedules/{row_id}")
def put_pickup_schedule(row_id: str, payload: PickupScheduleUpdate, user=Depends(admin_only)):
    return {"data": update_pickup_schedule(row_id, resource_payload(payload, exclude_unset=True))}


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


@router.get("/options/vendor-providers")
def vendor_provider_options(user=Depends(admin_only)):
    return {"data": get_vendor_provider_options()}

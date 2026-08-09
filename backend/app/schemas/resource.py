from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, root_validator, validator


VehicleType = Literal["pickup", "motor", "truck", "van"]
VehicleStatus = Literal["available", "in_use", "maintenance", "inactive"]
SimClass = Literal["SIM A", "SIM A UMUM", "SIM B1", "SIM B1 UMUM", "SIM B2", "SIM B2 UMUM", "SIM C"]
DriverStatus = Literal["active", "inactive"]
ContainerSizeType = Literal["S", "M", "L"]
PickupServiceType = Literal["anorganic", "organic", "mixed"]
PickupDay = Literal["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


class StrictResourceModel(BaseModel):
    class Config:
        extra = "forbid"
        anystr_strip_whitespace = True

    @validator("*", pre=True)
    def empty_string_to_none(cls, value):
        if isinstance(value, str) and value.strip() == "":
            return None
        return value


class DepotCreate(StrictResourceModel):
    depot_code: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=255)
    address: str = Field(..., min_length=1, max_length=1000)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    active: bool = True

    @root_validator(skip_on_failure=True)
    def reject_zero_coordinate_pair(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")
        return values


class DepotUpdate(StrictResourceModel):
    depot_code: str | None = Field(default=None, min_length=1, max_length=50)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    address: str | None = Field(default=None, min_length=1, max_length=1000)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    active: bool | None = None

    @root_validator(skip_on_failure=True)
    def reject_zero_coordinate_pair(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")
        return values


class VehicleCreate(StrictResourceModel):
    vehicle_code: str = Field(..., min_length=1, max_length=50)
    legacy_vehicle_id: str | None = Field(default=None, max_length=100)
    vehicle_type: VehicleType
    required_sim_class: SimClass = "SIM A"
    capacity_bag: int = Field(..., ge=0, le=100000)
    plate_number: str | None = Field(default=None, max_length=50)
    depot_id: UUID
    vendor_id: UUID | None = None
    status: VehicleStatus = "available"
    fuel_type: str | None = Field(default=None, max_length=50)
    fuel_efficiency_kmpl: float | None = Field(default=None, ge=0, le=1000)
    active: bool = True


class VehicleUpdate(StrictResourceModel):
    vehicle_code: str | None = Field(default=None, min_length=1, max_length=50)
    legacy_vehicle_id: str | None = Field(default=None, max_length=100)
    vehicle_type: VehicleType | None = None
    required_sim_class: SimClass | None = None
    capacity_bag: int | None = Field(default=None, ge=0, le=100000)
    plate_number: str | None = Field(default=None, max_length=50)
    depot_id: UUID | None = None
    vendor_id: UUID | None = None
    status: VehicleStatus | None = None
    fuel_type: str | None = Field(default=None, max_length=50)
    fuel_efficiency_kmpl: float | None = Field(default=None, ge=0, le=1000)
    active: bool | None = None


class DriverResourceUpdate(StrictResourceModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    phone: str | None = Field(
        default=None,
        min_length=8,
        max_length=15,
        pattern=r"^\d{8,15}$",
    )
    status: DriverStatus | None = None
    default_vehicle_id: UUID | None = None


class DriverUnavailabilityCreate(StrictResourceModel):
    driver_id: UUID
    unavailable_date: date
    reason_type: str = Field(default="other", max_length=50)
    reason_note: str | None = Field(default=None, max_length=500)


class PickupNodeCreate(StrictResourceModel):
    node_code: str = Field(..., min_length=1, max_length=50)
    legacy_node_id: str | None = Field(default=None, max_length=100)
    node_name: str = Field(..., min_length=1, max_length=255)
    address: str = Field(..., min_length=1, max_length=1000)
    village: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    city_regency: str | None = Field(default=None, max_length=120)
    service_area: str | None = Field(default=None, max_length=120)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    container_count: int | None = Field(default=None, ge=0, le=100000)
    container_size_type: ContainerSizeType | None = None
    capacity_equivalent_m: int | None = Field(default=None, ge=0, le=100000)
    service_type: PickupServiceType | None = None
    active: bool = True

    @root_validator(skip_on_failure=True)
    def reject_zero_coordinate_pair(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")
        return values


class PickupNodeUpdate(StrictResourceModel):
    node_code: str | None = Field(default=None, min_length=1, max_length=50)
    legacy_node_id: str | None = Field(default=None, max_length=100)
    node_name: str | None = Field(default=None, min_length=1, max_length=255)
    address: str | None = Field(default=None, min_length=1, max_length=1000)
    village: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    city_regency: str | None = Field(default=None, max_length=120)
    service_area: str | None = Field(default=None, max_length=120)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    container_count: int | None = Field(default=None, ge=0, le=100000)
    container_size_type: ContainerSizeType | None = None
    capacity_equivalent_m: int | None = Field(default=None, ge=0, le=100000)
    service_type: PickupServiceType | None = None
    active: bool | None = None

    @root_validator(skip_on_failure=True)
    def reject_zero_coordinate_pair(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")
        return values


class PickupScheduleCreate(StrictResourceModel):
    pickup_node_id: UUID
    pickup_day: PickupDay
    frequency_per_week: int = Field(default=1, ge=1, le=7)
    effective_start_date: date | None = None
    effective_end_date: date | None = None
    active: bool = True

    @root_validator(skip_on_failure=True)
    def validate_date_range(cls, values):
        start_date = values.get("effective_start_date")
        end_date = values.get("effective_end_date")
        if start_date and end_date and end_date < start_date:
            raise ValueError("effective_end_date cannot be earlier than effective_start_date")
        return values


class PickupScheduleUpdate(StrictResourceModel):
    pickup_node_id: UUID | None = None
    pickup_day: PickupDay | None = None
    frequency_per_week: int | None = Field(default=None, ge=1, le=7)
    effective_start_date: date | None = None
    effective_end_date: date | None = None
    active: bool | None = None

    @root_validator(skip_on_failure=True)
    def validate_date_range(cls, values):
        start_date = values.get("effective_start_date")
        end_date = values.get("effective_end_date")
        if start_date and end_date and end_date < start_date:
            raise ValueError("effective_end_date cannot be earlier than effective_start_date")
        return values

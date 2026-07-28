from typing import Literal, Optional

from pydantic import BaseModel, Field, root_validator, validator


RunStatus = Literal["queued", "clustering", "clustered", "optimizing", "running", "success", "partial_success", "failed", "cancelled", "superseded"]
ClusterStatus = Literal["draft", "adjusted", "optimized"]
RouteStatus = Literal[
    "optimized",
    "pending_driver_confirmation",
    "confirmed",
    "in_progress",
    "completed",
    "cancelled",
]
AdjustmentAction = Literal["reassign_vehicle", "split_cluster"]


class OptimizationStatusResponse(BaseModel):
    batch_window_minutes: int
    next_run_at: str
    run_status: Literal["idle", "queued", "clustering", "optimizing", "running"]
    pending_jobs: int
    optimization_running: bool


class OptimizationRunRequest(BaseModel):
    service_date: str
    trigger_type: Literal["manual", "batch"] = "manual"
    job_codes: list[str] = Field(default_factory=list)
    force_run: bool = False


class ClusterSummary(BaseModel):
    cluster_id: str
    cluster_code: str
    area_label: str
    vehicle_code: Optional[str] = None
    total_jobs: int
    total_bag_count: int
    estimated_capacity_usage: float
    cluster_status: ClusterStatus


class RouteSummary(BaseModel):
    route_id: str
    route_code: str
    vehicle_code: Optional[str] = None
    driver_code: Optional[str] = None
    total_distance_km: float
    estimated_duration_min: int
    estimated_fuel_l: float
    route_status: RouteStatus


class OptimizationRunDetail(BaseModel):
    run_id: str
    run_code: str
    status: RunStatus
    trigger_type: str
    service_date: str
    total_jobs: int
    total_clusters: int
    total_routes: int
    clusters: list[ClusterSummary]
    routes: list[RouteSummary]


class AdjustClusterRequest(BaseModel):
    action: AdjustmentAction
    vehicle_code: Optional[str] = None
    split_label_a: Optional[str] = None
    split_label_b: Optional[str] = None
    reason: Optional[str] = None


class AssignDriverRequest(BaseModel):
    driver_id: str
    override_reason: Optional[str] = Field(default=None, max_length=500)


class DriverUnavailabilityRequest(BaseModel):
    unavailable_date: str
    reason_type: Optional[str] = Field(default="other", max_length=50)
    reason_note: Optional[str] = Field(default=None, max_length=500)


class CompleteStopRequest(BaseModel):
    actual_bag_count: Optional[int] = Field(default=None, ge=0, le=100000)
    issue_note: Optional[str] = Field(default=None, max_length=1000)
    proof_photo_url: Optional[str] = Field(default=None, max_length=2000)

    @validator("proof_photo_url")
    def validate_proof_photo_url(cls, value):
        if value and "driver-route-evidence/" not in value:
            raise ValueError("proof_photo_url must reference internal driver route evidence storage")
        return value


class DriverLocationUpdateRequest(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    heading: Optional[float] = Field(default=None, ge=0, le=360)
    speed_kph: Optional[float] = Field(default=None, ge=0, le=300)
    source: Optional[str] = "driver_device"

    @root_validator(skip_on_failure=True)
    def reject_zero_coordinate_pair(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")
        return values


class DriverRouteIssueRequest(BaseModel):
    reason: str = Field(..., min_length=1, max_length=1000)
    issue_type: Optional[str] = Field(default=None, max_length=100)
    evidence_photo_urls: list[str] = Field(default_factory=list, max_items=6)
    also_unavailable: Optional[bool] = Field(default=False)

    @validator("evidence_photo_urls", each_item=True)
    def validate_evidence_photo_url(cls, value):
        if value and "driver-route-evidence/" not in value:
            raise ValueError("evidence_photo_urls must reference internal driver route evidence storage")
        return value


class RouteStopDetail(BaseModel):
    stop_id: str
    stop_order: int
    job_code: str
    node_code: str
    node_name: str
    customer_name: Optional[str] = None
    location: str
    arrival_eta: str
    distance_from_prev_km: float
    travel_time_from_prev_min: int
    stop_status: str
    house_number: Optional[str] = None
    customer_phone: Optional[str] = None
    address_note: Optional[str] = None
    waste_placement_instruction: Optional[str] = None
    pickup_point_photo_url: Optional[str] = None
    pickup_point_photo_signed_url: Optional[str] = None


class RouteOperationalBreakdown(BaseModel):
    total_stops: int
    distance_through_last_stop_km: float
    return_to_depot_distance_km: float
    total_route_distance_km: float
    travel_through_last_stop_duration_min: int
    return_to_depot_duration_min: int
    driving_duration_min: int
    service_duration_min: int
    service_minutes_per_stop: int
    total_estimated_duration_min: int


class RouteDetail(BaseModel):
    route_id: str
    route_code: str
    cluster_code: str
    depot_code: str
    vehicle_code: str
    driver_code: Optional[str] = None
    route_status: RouteStatus
    total_distance_km: float
    estimated_duration_min: int
    estimated_fuel_l: float
    stops: list[RouteStopDetail]
    operational_breakdown: RouteOperationalBreakdown

from typing import Literal, Optional

from pydantic import BaseModel, Field


RunStatus = Literal["queued", "clustering", "clustered", "optimizing", "running", "success", "partial_success", "failed", "cancelled"]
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


class CompleteStopRequest(BaseModel):
    actual_bag_count: Optional[int] = None
    issue_note: Optional[str] = None
    proof_photo_url: Optional[str] = None


class DriverLocationUpdateRequest(BaseModel):
    latitude: float
    longitude: float
    heading: Optional[float] = None
    speed_kph: Optional[float] = None
    source: Optional[str] = "driver_device"


class DriverRouteIssueRequest(BaseModel):
    reason: str
    issue_type: Optional[str] = None
    evidence_photo_urls: list[str] = Field(default_factory=list)


class RouteStopDetail(BaseModel):
    stop_id: str
    stop_order: int
    job_code: str
    node_code: str
    node_name: str
    location: str
    arrival_eta: str
    distance_from_prev_km: float
    travel_time_from_prev_min: int
    stop_status: str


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

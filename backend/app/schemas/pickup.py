from typing import Literal, Optional

from pydantic import BaseModel, Field


PickupRequestStatus = Literal["draft", "validated", "cancelled"]
PickupOptimizationStatus = Literal[
    "waiting",
    "processing",
    "clustered",
    "optimized",
    "assigned",
    "dispatched",
    "completed",
    "failed",
]
PickupPriority = Literal["low", "normal", "high", "urgent"]


class PickupJobListItem(BaseModel):
    id: str
    job_code: str
    node_code: str
    node_name: str
    location: str
    service_area: Optional[str] = None
    service_date: str
    estimated_bag_count: int
    request_status: PickupRequestStatus
    optimization_status: PickupOptimizationStatus
    priority: PickupPriority
    created_at: str


class PickupJobDetail(PickupJobListItem):
    notes: Optional[str] = None
    latitude: float
    longitude: float


class SendToOptimizationRequest(BaseModel):
    job_codes: list[str] = Field(min_length=1)
    reason: Optional[str] = None


class ResetBatchRequest(BaseModel):
    service_date: str
    reason: str = Field(min_length=1, max_length=1000)


class ValidateBatchRequest(BaseModel):
    service_date: str
    reason: Optional[str] = None


class GenerateBatchRequest(BaseModel):
    service_date: str
    reason: Optional[str] = None


class RegenerateBatchRequest(BaseModel):
    service_date: str
    dry_run: bool = True
    reason: Optional[str] = None


class PickupJobActionResponse(BaseModel):
    message: str
    queued_job_codes: list[str]
    total_queued: int

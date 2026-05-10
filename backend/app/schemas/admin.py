from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


RoleType = Literal[
    "super_admin",
    "admin_operational",
    "driver",
    "vendor",
    "procurement_staff",
    "admin",
    "procurement",
]
SiteType = Literal["ecobali", "jakarta", "surabaya", "all"]
AccountActionType = Literal["accept", "reject", "hold"]


class AdminCreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    full_name: str = Field(min_length=3, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=30)
    password: str = Field(min_length=8, max_length=128)
    role: RoleType
    site: SiteType


class AdminApproveUserRequest(BaseModel):
    role: RoleType


class AdminAccountActionRequest(BaseModel):
    role: RoleType
    action: AccountActionType
    reason: Optional[str] = None


class AdminUpdateProfileRequest(BaseModel):
    username: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    site: Optional[SiteType] = None
    plate: Optional[str] = None
    vehicle_type: Optional[str] = None
    company_name: Optional[str] = None
    nib: Optional[str] = None
    fleet_size: Optional[str] = None
    capacity: Optional[str] = None
    review_note: Optional[str] = None

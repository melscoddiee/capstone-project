from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator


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
AccountActionType = Literal["accept", "send_back", "reject", "hold"]


def _validate_full_name_no_numbers(value: str) -> str:
    if any(character.isdigit() for character in value):
        raise ValueError("Full name must not contain numbers")
    return value


class AdminCreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    full_name: str = Field(min_length=3, max_length=100)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=30)
    password: str = Field(min_length=8, max_length=128)
    role: RoleType
    site: SiteType

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        return _validate_full_name_no_numbers(value)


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
    date_of_birth: Optional[str] = None
    address: Optional[str] = None
    address_province: Optional[str] = None
    address_city_regency: Optional[str] = None
    address_district: Optional[str] = None
    address_detail: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    plate: Optional[str] = None
    vehicle_type: Optional[str] = None
    fuel_type: Optional[str] = None
    capacity_bag: Optional[int] = None
    fuel_efficiency_kmpl: Optional[float] = None
    ktp_url: Optional[str] = None
    stnk_url: Optional[str] = None
    vehicle_photo_url: Optional[str] = None
    company_name: Optional[str] = None
    nib: Optional[str] = None
    fleet_size: Optional[str] = None
    capacity: Optional[str] = None
    review_note: Optional[str] = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        return _validate_full_name_no_numbers(value)

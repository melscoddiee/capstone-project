from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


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
SimValidationStatus = Literal["pending", "valid", "invalid", "revision_needed", "manual_review"]
SimFinalDecisionStatus = Literal["valid", "invalid", "revision_needed"]
CompetencyResultStatus = Literal["passed", "retest_required", "failed", "under_review", "suspended", "cancelled"]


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


class SimOcrResultRequest(BaseModel):
    raw_text: str = Field(default="", max_length=10000)
    confidence: Optional[float] = Field(default=None, ge=0, le=100)
    document_url: Optional[str] = Field(default=None, max_length=2000)


class AdminSimManualChecks(BaseModel):
    document_is_sim: bool
    number_matches: bool
    class_matches: bool
    expiry_matches: bool
    sim_not_expired: bool


class AdminSimVerificationRequest(BaseModel):
    sim_number: Optional[str] = Field(default=None, min_length=1, max_length=80)
    sim_class: Optional[str] = Field(default=None, min_length=1, max_length=30)
    expiry_date: Optional[date] = None
    validation_status: SimFinalDecisionStatus
    validation_notes: str = Field(min_length=1, max_length=1000)
    manual_checks: AdminSimManualChecks

    @field_validator("sim_number", "sim_class", "validation_notes")
    @classmethod
    def reject_blank_sim_fields(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This SIM decision field is required")
        return cleaned

    @model_validator(mode="after")
    def require_complete_manual_verification_for_valid_decision(self):
        if self.validation_status != "valid":
            return self
        if not self.sim_number or not self.sim_class or not self.expiry_date:
            raise ValueError("SIM number, class, and expiry date are required to verify a SIM")
        if not all(self.manual_checks.model_dump().values()):
            raise ValueError("All manual verification checks are required to verify a SIM")
        return self


class AdminCompetencyScheduleRequest(BaseModel):
    vehicle_type: str = Field(min_length=2, max_length=80)
    scheduled_at: datetime
    test_location: str = Field(min_length=3, max_length=500)
    assessor_name: str = Field(min_length=2, max_length=150)
    contact_phone: str = Field(min_length=8, max_length=30)
    notes: str = Field(min_length=3, max_length=1000)

    @field_validator("vehicle_type", "test_location", "assessor_name", "contact_phone", "notes")
    @classmethod
    def reject_blank_schedule_fields(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("All competency schedule fields are required")
        return cleaned

    @field_validator("contact_phone")
    @classmethod
    def validate_contact_phone(cls, value: str) -> str:
        if any(not character.isdigit() and character not in " +()-" for character in value):
            raise ValueError("Contact phone contains unsupported characters")
        if value.count("+") > 1 or ("+" in value and not value.startswith("+")):
            raise ValueError("Contact phone may only use one leading +")
        digit_count = sum(character.isdigit() for character in value)
        if digit_count < 8 or digit_count > 15:
            raise ValueError("Contact phone must contain 8 to 15 digits")
        return value


class AdminCompetencyResultRequest(BaseModel):
    status: CompetencyResultStatus
    test_date: Optional[date] = None
    score: Optional[float] = Field(default=None, ge=0, le=100)
    valid_until: Optional[date] = None
    notes: Optional[str] = Field(default=None, max_length=1000)
    evidence_urls: list[str] = Field(default_factory=list, max_length=10)

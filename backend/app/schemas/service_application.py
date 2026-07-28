from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, root_validator, validator


CustomerType = Literal["household"]
NonOrganicPackage = Literal["none", "medium_40l", "large_120l", "extra_large_200l"]
OrganicPackage = Literal["none", "bucket_1", "bucket_2", "bucket_3", "bucket_4", "bucket_5", "other"]
PickupDay = Literal["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
DiscoverySource = Literal[
    "referral",
    "instagram",
    "facebook",
    "truck",
    "school_poster",
    "website",
    "event",
    "other",
]


class ServiceApplicationCreate(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    phone: str = Field(..., min_length=6, max_length=50)
    customer_type: CustomerType
    business_name: str | None = Field(default=None, max_length=255)
    address: str = Field(..., min_length=5, max_length=1000)
    house_number: str = Field(..., min_length=1, max_length=120)
    address_note: str = Field(..., min_length=5, max_length=1000)
    waste_placement_instruction: str = Field(..., min_length=5, max_length=1000)
    pickup_point_photo_url: str = Field(..., min_length=10, max_length=2000)
    village: str | None = Field(default=None, max_length=120)
    district: str = Field(..., min_length=2, max_length=120)
    city_regency: str = Field(..., min_length=2, max_length=120)
    service_area: str | None = Field(default=None, max_length=120)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    non_organic_package: NonOrganicPackage = "none"
    organic_package: OrganicPackage = "none"
    pickup_day: PickupDay
    pickup_day_preferences: list[PickupDay] | None = None
    frequency_per_week: int = Field(default=1, ge=1, le=7)
    subscription_months: int = Field(default=6, ge=6, le=36)
    preferred_start_date: date | None = None
    referral_code: str | None = Field(default=None, max_length=120)
    discovery_source: DiscoverySource | None = None
    tax_invoice_required: bool = False
    tax_information: str | None = Field(default=None, max_length=1000)
    interest_reason: str | None = Field(default=None, max_length=1000)
    additional_note: str | None = Field(default=None, max_length=1000)

    class Config:
        extra = "forbid"
        anystr_strip_whitespace = True

    @validator("*", pre=True)
    def empty_string_to_none(cls, value):
        if isinstance(value, str) and value.strip() == "":
            return None
        return value

    @root_validator(skip_on_failure=True)
    def validate_service_request(cls, values):
        if values.get("latitude") == 0 and values.get("longitude") == 0:
            raise ValueError("latitude and longitude cannot both be 0")

        if values.get("tax_invoice_required") and not values.get("tax_information"):
            raise ValueError("tax_information is required when tax_invoice_required is true")

        if values.get("non_organic_package") == "none":
            raise ValueError("a non-organic service package must be selected")

        if values.get("organic_package") != "none":
            raise ValueError("organic service is outside the current household registration scope")

        preferences = values.get("pickup_day_preferences") or [values.get("pickup_day")]
        unique_preferences = list(dict.fromkeys(preferences))
        if not unique_preferences:
            raise ValueError("at least one pickup day preference must be selected")
        values["pickup_day_preferences"] = unique_preferences
        values["pickup_day"] = unique_preferences[0]

        return values

    @validator("phone")
    def validate_whatsapp_phone(cls, value):
        digits = "".join(character for character in value if character.isdigit())
        if not 9 <= len(digits) <= 15:
            raise ValueError("WhatsApp phone number must contain 9 to 15 digits")
        return value

    @validator("pickup_point_photo_url")
    def validate_pickup_point_photo_reference(cls, value):
        normalized = str(value or "").lstrip("/")
        if not normalized.startswith("profiles/") or "/customer-pickup-points/" not in normalized:
            raise ValueError("pickup_point_photo_url must reference a private customer pickup-point upload")
        return normalized


class ServiceApplicationResponse(BaseModel):
    application_code: str
    status: str
    auto_validation_status: str
    pickup_node_id: str | None = None
    pickup_schedule_id: str | None = None
    payment_provider: str | None = None
    payment_status: str | None = None
    subscription_status: str | None = None
    payment_amount_idr: int | None = None
    payment_currency: str | None = None
    payment_checkout_url: str | None = None
    message: str


class ServiceApplicationAdminAction(BaseModel):
    note: str | None = Field(default=None, max_length=1000)

    class Config:
        extra = "forbid"
        anystr_strip_whitespace = True

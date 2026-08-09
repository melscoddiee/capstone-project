from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class DriverProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=3, max_length=100)
    username: Optional[str] = Field(default=None, min_length=3, max_length=50)
    phone: Optional[str] = Field(default=None, min_length=6, max_length=30)
    date_of_birth: Optional[str] = None
    address: Optional[str] = Field(default=None, min_length=5, max_length=255)
    address_province: Optional[str] = Field(default=None, min_length=2, max_length=100)
    address_city_regency: Optional[str] = Field(default=None, min_length=2, max_length=100)
    address_district: Optional[str] = Field(default=None, min_length=2, max_length=100)
    address_detail: Optional[str] = Field(default=None, min_length=5, max_length=255)
    emergency_contact_name: Optional[str] = Field(default=None, min_length=3, max_length=100)
    emergency_contact_phone: Optional[str] = Field(default=None, min_length=6, max_length=30)
    plate: Optional[str] = Field(default=None, min_length=3, max_length=30)
    vehicle_type: Optional[str] = Field(default=None, min_length=2, max_length=80)
    fuel_type: Optional[str] = Field(default=None, min_length=2, max_length=50)
    capacity_bag: Optional[int] = None
    fuel_efficiency_kmpl: Optional[float] = None
    ktp_url: Optional[str] = None
    sim_url: Optional[str] = None
    stnk_url: Optional[str] = None
    vehicle_photo_url: Optional[str] = None
    photo_url: Optional[str] = None


class DriverSimOcrResultRequest(BaseModel):
    raw_text: str = Field(default="", max_length=10000)
    confidence: Optional[float] = Field(default=None, ge=0, le=100)
    document_url: Optional[str] = Field(default=None, max_length=2000)

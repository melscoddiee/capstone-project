from __future__ import annotations

from fastapi import HTTPException

from app.core.supabase_client import supabase_admin
from app.services.resource_service import sync_driver_master_records


ALLOWED_DRIVER_PROFILE_FIELDS = {
    "full_name",
    "username",
    "phone",
    "date_of_birth",
    "address",
    "address_province",
    "address_city_regency",
    "address_district",
    "address_detail",
    "emergency_contact_name",
    "emergency_contact_phone",
    "vehicle_name",
    "plate",
    "vehicle_type",
    "fuel_type",
    "capacity_bag",
    "fuel_efficiency_kmpl",
    "ktp_url",
    "sim_url",
    "stnk_url",
    "vehicle_photo_url",
    "photo_url",
}


def _get_profile_by_id(profile_id: str) -> dict:
    response = (
        supabase_admin.table("profiles")
        .select("*")
        .eq("id", profile_id)
        .single()
        .execute()
    )

    if not response.data:
        raise HTTPException(status_code=404, detail="Driver profile not found")

    return response.data


def _ensure_driver_profile(profile: dict) -> None:
    effective_role = profile.get("role") or profile.get("requested_role")
    if effective_role != "driver":
        raise HTTPException(status_code=403, detail="This account is not registered as a driver")


def _ensure_unique_username(username: str, *, exclude_profile_id: str) -> None:
    response = (
        supabase_admin.table("profiles")
        .select("id")
        .eq("username", username)
        .neq("id", exclude_profile_id)
        .limit(1)
        .execute()
    )

    if response.data:
        raise HTTPException(status_code=409, detail="Username is already registered")


def _clean_driver_profile_payload(payload: dict) -> dict:
    cleaned = {}

    for key, value in payload.items():
        if key not in ALLOWED_DRIVER_PROFILE_FIELDS:
            continue

        if value is None:
            cleaned[key] = None
            continue

        if isinstance(value, str):
            trimmed = value.strip()
            cleaned[key] = trimmed if trimmed else None
            continue

        cleaned[key] = value

    return cleaned


def _validate_driver_profile_payload(payload: dict, *, profile_id: str) -> None:
    full_name = payload.get("full_name")
    username = payload.get("username")
    phone = payload.get("phone")
    address = payload.get("address")
    address_province = payload.get("address_province")
    address_city_regency = payload.get("address_city_regency")
    address_district = payload.get("address_district")
    address_detail = payload.get("address_detail")
    emergency_contact_name = payload.get("emergency_contact_name")
    emergency_contact_phone = payload.get("emergency_contact_phone")
    vehicle_name = payload.get("vehicle_name")
    plate = payload.get("plate")
    vehicle_type = payload.get("vehicle_type")
    fuel_type = payload.get("fuel_type")
    capacity_bag = payload.get("capacity_bag")
    fuel_efficiency_kmpl = payload.get("fuel_efficiency_kmpl")

    if full_name is not None and len(full_name) < 3:
        raise HTTPException(status_code=422, detail="full_name must be at least 3 characters")

    if username is not None:
        if len(username) < 3:
            raise HTTPException(status_code=422, detail="username must be at least 3 characters")
        _ensure_unique_username(username, exclude_profile_id=profile_id)

    if phone is not None and len(phone) < 6:
        raise HTTPException(status_code=422, detail="phone must be at least 6 characters")

    if address is not None and len(address) < 5:
        raise HTTPException(status_code=422, detail="address must be at least 5 characters")

    if address_province is not None and len(address_province) < 2:
        raise HTTPException(status_code=422, detail="address_province must be at least 2 characters")

    if address_city_regency is not None and len(address_city_regency) < 2:
        raise HTTPException(status_code=422, detail="address_city_regency must be at least 2 characters")

    if address_district is not None and len(address_district) < 2:
        raise HTTPException(status_code=422, detail="address_district must be at least 2 characters")

    if address_detail is not None and len(address_detail) < 5:
        raise HTTPException(status_code=422, detail="address_detail must be at least 5 characters")

    if emergency_contact_name is not None and len(emergency_contact_name) < 3:
        raise HTTPException(status_code=422, detail="emergency_contact_name must be at least 3 characters")

    if emergency_contact_phone is not None and len(emergency_contact_phone) < 6:
        raise HTTPException(status_code=422, detail="emergency_contact_phone must be at least 6 characters")

    if vehicle_name is not None and len(vehicle_name) < 2:
        raise HTTPException(status_code=422, detail="vehicle_name must be at least 2 characters")

    if plate is not None and len(plate) < 3:
        raise HTTPException(status_code=422, detail="plate must be at least 3 characters")

    if vehicle_type is not None and len(vehicle_type) < 2:
        raise HTTPException(status_code=422, detail="vehicle_type must be at least 2 characters")

    if fuel_type is not None and len(fuel_type) < 2:
        raise HTTPException(status_code=422, detail="fuel_type must be at least 2 characters")

    if capacity_bag is not None:
        try:
            if int(capacity_bag) <= 0:
                raise HTTPException(status_code=422, detail="capacity_bag must be greater than 0")
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="capacity_bag must be a valid number")

    if fuel_efficiency_kmpl is not None:
        try:
            if float(fuel_efficiency_kmpl) <= 0:
                raise HTTPException(status_code=422, detail="fuel_efficiency_kmpl must be greater than 0")
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="fuel_efficiency_kmpl must be a valid number")


def _sync_driver_master_profile(profile_id: str, payload: dict) -> None:
    response = (
        supabase_admin.table("drivers")
        .select("id,full_name,phone")
        .eq("profile_id", profile_id)
        .limit(1)
        .execute()
    )
    driver = (response.data or [None])[0]

    if not driver:
        sync_driver_master_records()
        return

    driver_payload = {}
    if "full_name" in payload:
        driver_payload["full_name"] = payload.get("full_name")
    if "phone" in payload:
        driver_payload["phone"] = payload.get("phone")

    if not driver_payload:
        return

    (
        supabase_admin.table("drivers")
        .update(driver_payload)
        .eq("id", driver["id"])
        .execute()
    )


def update_driver_profile(profile_id: str, payload: dict) -> dict:
    profile = _get_profile_by_id(profile_id)
    _ensure_driver_profile(profile)

    cleaned_payload = _clean_driver_profile_payload(payload)
    if not cleaned_payload:
        raise HTTPException(status_code=400, detail="No driver profile fields to update")

    _validate_driver_profile_payload(cleaned_payload, profile_id=profile_id)

    updated = (
        supabase_admin.table("profiles")
        .update(cleaned_payload)
        .eq("id", profile_id)
        .execute()
    )

    if not updated.data:
        raise HTTPException(status_code=500, detail="Failed to update driver profile")

    _sync_driver_master_profile(profile_id, cleaned_payload)
    return updated.data[0]

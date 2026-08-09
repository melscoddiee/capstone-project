from __future__ import annotations

import time
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException

from app.core.supabase_client import supabase_admin


PAGE_SIZE = 1000
QUERY_RETRY_ATTEMPTS = 3
QUERY_RETRY_DELAY_SECONDS = 0.35
DEFAULT_DRIVER_SITE_CODE = "ECO"
DRIVER_SITE_CODES = {
    "ecobali": "ECO",
    "eco_bali": "ECO",
    "eco-bali": "ECO",
    "jakarta": "JKT",
    "surabaya": "SBY",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_date_filter(value: str | None) -> str | None:
    if not value:
        return None

    cleaned = str(value).strip()
    try:
        return datetime.strptime(cleaned[:10], "%Y-%m-%d").date().isoformat()
    except ValueError:
        return None


def _execute_with_retry(query, action_label: str):
    last_error = None

    for attempt in range(1, QUERY_RETRY_ATTEMPTS + 1):
        try:
            return query.execute()
        except (httpx.HTTPError, TimeoutError) as error:
            last_error = error
            if attempt == QUERY_RETRY_ATTEMPTS:
                break
            time.sleep(QUERY_RETRY_DELAY_SECONDS * attempt)

    raise HTTPException(
        status_code=503,
        detail=f"Temporary data service issue while {action_label}. Please try again.",
    ) from last_error


def _fetch_all_rows(table_name: str, select_query: str = "*", order_by: str | None = None, ascending: bool = True):
    rows = []
    start = 0

    while True:
        query = supabase_admin.table(table_name).select(select_query).range(start, start + PAGE_SIZE - 1)

        if order_by:
            query = query.order(order_by, desc=not ascending)

        response = _execute_with_retry(query, f"fetching rows from {table_name}")
        batch = response.data or []
        rows.extend(batch)

        if len(batch) < PAGE_SIZE:
            break

        start += PAGE_SIZE

    return rows


def _fetch_vehicle_rows_with_provider(select_query: str = "*", order_by: str | None = None):
    try:
        return _fetch_all_rows("vehicles", select_query, order_by=order_by)
    except Exception as error:
        if "vendor_id" not in str(error):
            raise
        fallback_select = ",".join(
            part.strip()
            for part in select_query.split(",")
            if part.strip() and part.strip() != "vendor_id"
        ) or "*"
        rows = _fetch_all_rows("vehicles", fallback_select, order_by=order_by)
        return [{**row, "vendor_id": None} for row in rows]


def _get_single_row(table_name: str, row_id: str):
    query = (
        supabase_admin.table(table_name)
        .select("*")
        .eq("id", row_id)
        .single()
    )
    response = _execute_with_retry(query, f"fetching a row from {table_name}")

    if not response.data:
        raise HTTPException(status_code=404, detail=f"{table_name} row not found")

    return response.data


def _clean_payload(payload: dict):
    cleaned = {}

    for key, value in payload.items():
        if value is None:
            cleaned[key] = None
            continue

        if isinstance(value, str):
            trimmed = value.strip()
            cleaned[key] = trimmed if trimmed != "" else None
            continue

        cleaned[key] = value

    return cleaned


def _extract_driver_code_number(driver_code: str | None) -> int:
    if not driver_code:
        return 0

    digits = "".join(char for char in str(driver_code) if char.isdigit())
    return int(digits) if digits else 0


def _driver_code_prefix(site: str | None) -> str:
    normalized_site = str(site or "").strip().lower()
    site_code = DRIVER_SITE_CODES.get(normalized_site, DEFAULT_DRIVER_SITE_CODE)
    return f"DRV-{site_code}"


def _format_driver_code(site: str | None, number: int) -> str:
    return f"{_driver_code_prefix(site)}-{number:03d}"


def _driver_code_matches_site(driver_code: str | None, site: str | None) -> bool:
    if not driver_code:
        return False
    return str(driver_code).upper().startswith(f"{_driver_code_prefix(site)}-")


def _insert_row(table_name: str, payload: dict):
    query = (
        supabase_admin.table(table_name)
        .insert(_clean_payload(payload))
    )
    response = _execute_with_retry(query, f"inserting into {table_name}")

    if not response.data:
        raise HTTPException(status_code=500, detail=f"Failed to insert into {table_name}")

    return response.data[0]


def _update_row(table_name: str, row_id: str, payload: dict):
    query = (
        supabase_admin.table(table_name)
        .update(_clean_payload({**payload, "updated_at": _now_iso()}))
        .eq("id", row_id)
    )
    response = _execute_with_retry(query, f"updating {table_name}")

    if not response.data:
        raise HTTPException(status_code=500, detail=f"Failed to update {table_name}")

    return response.data[0]


def sync_driver_master_records():
    profiles = _fetch_all_rows(
        "profiles",
        "id,full_name,phone,role,requested_role,status,site",
        order_by="full_name",
    )
    driver_profiles = [
        profile
        for profile in profiles
        if (profile.get("requested_role") == "driver" or profile.get("role") == "driver")
        and profile.get("status") == "approved"
    ]
    existing_drivers = _fetch_all_rows("drivers", "id,profile_id,driver_code,full_name,phone,status,default_vehicle_id")
    driver_by_profile_id = {
        str(driver["profile_id"]): driver
        for driver in existing_drivers
        if driver.get("profile_id")
    }
    profile_site_by_id = {
        str(profile["id"]): profile.get("site")
        for profile in driver_profiles
    }
    next_driver_number_by_prefix = {}
    used_driver_codes = {
        str(driver.get("driver_code")).upper()
        for driver in existing_drivers
        if driver.get("driver_code")
    }

    for driver in existing_drivers:
        driver_code = driver.get("driver_code")
        profile_id = str(driver.get("profile_id") or "")
        prefix = _driver_code_prefix(profile_site_by_id.get(profile_id))
        number = _extract_driver_code_number(driver_code)
        next_driver_number_by_prefix[prefix] = max(next_driver_number_by_prefix.get(prefix, 0), number)

    new_rows = []

    def next_driver_code(site: str | None, preferred_number: int | None = None) -> str:
        prefix = _driver_code_prefix(site)
        number = preferred_number or next_driver_number_by_prefix.get(prefix, 0) + 1

        while True:
            candidate = _format_driver_code(site, number)
            if candidate.upper() not in used_driver_codes:
                next_driver_number_by_prefix[prefix] = max(next_driver_number_by_prefix.get(prefix, 0), number)
                used_driver_codes.add(candidate.upper())
                return candidate
            number += 1

    for profile in driver_profiles:
        profile_id = str(profile["id"])
        existing_driver = driver_by_profile_id.get(profile_id)
        profile_site = profile.get("site")

        if existing_driver:
            update_payload = {}
            if existing_driver.get("full_name") != profile.get("full_name"):
                update_payload["full_name"] = profile.get("full_name")
            if existing_driver.get("phone") != profile.get("phone"):
                update_payload["phone"] = profile.get("phone")
            if not _driver_code_matches_site(existing_driver.get("driver_code"), profile_site):
                preferred_number = _extract_driver_code_number(existing_driver.get("driver_code")) or None
                update_payload["driver_code"] = next_driver_code(profile_site, preferred_number)

            if update_payload:
                _update_row("drivers", existing_driver["id"], update_payload)
            continue

        driver_code = next_driver_code(profile_site)
        new_rows.append(
            {
                "driver_code": driver_code,
                "profile_id": profile["id"],
                "full_name": profile.get("full_name") or f"Driver {_extract_driver_code_number(driver_code)}",
                "phone": profile.get("phone"),
                "status": "active",
                "default_vehicle_id": None,
            }
        )

    if new_rows:
        response = (
            supabase_admin.table("drivers")
            .insert(new_rows)
            .execute()
        )
        if not response.data:
            raise HTTPException(status_code=500, detail="Failed to sync approved driver accounts into drivers table")

    return _fetch_all_rows("drivers", order_by="created_at", ascending=False)


def list_depots():
    return _fetch_all_rows("depots", order_by="created_at", ascending=False)


def create_depot(payload: dict):
    return _insert_row("depots", payload)


def update_depot(row_id: str, payload: dict):
    return _update_row("depots", row_id, payload)


def toggle_depot_active(row_id: str):
    row = _get_single_row("depots", row_id)
    return _update_row("depots", row_id, {"active": not bool(row.get("active"))})


def list_vehicles():
    vehicles = _fetch_all_rows("vehicles", order_by="vehicle_code")
    depots = _fetch_all_rows("depots", "id,depot_code,name")
    depot_map = {item["id"]: item for item in depots}
    vendor_ids = sorted({item.get("vendor_id") for item in vehicles if item.get("vendor_id")})
    vendors = (
        _fetch_all_rows(
            "vendors",
            "id,name,company_name,status,qualification_status,selection_status",
            order_by="company_name",
        )
        if vendor_ids
        else []
    )
    vendor_map = {item["id"]: item for item in vendors}

    serialized = []
    for item in vehicles:
        depot = depot_map.get(item.get("depot_id"))
        vendor = vendor_map.get(item.get("vendor_id"))
        vendor_name = (vendor.get("company_name") or vendor.get("name")) if vendor else None
        serialized.append(
            {
                **item,
                "depot_name": depot["name"] if depot else "-",
                "depot_code_ref": depot["depot_code"] if depot else "-",
                "vendor_provider_name": vendor_name or "-",
                "vendor_provider_status": vendor.get("status") if vendor else None,
                "vendor_provider_selection_status": vendor.get("selection_status") if vendor else None,
            }
        )

    return serialized


def create_vehicle(payload: dict):
    return _insert_row("vehicles", payload)


def update_vehicle(row_id: str, payload: dict):
    return _update_row("vehicles", row_id, payload)


def toggle_vehicle_active(row_id: str):
    row = _get_single_row("vehicles", row_id)
    return _update_row("vehicles", row_id, {"active": not bool(row.get("active"))})


def list_drivers(reference_date: str | None = None):
    # Local import avoids a circular dependency: route_service already imports
    # sync_driver_master_records from this module at load time.
    from app.services.route_service import (
        compute_driver_workload,
        derive_availability,
        get_unavailable_driver_ids,
        _operational_today_iso,
    )

    drivers = sync_driver_master_records()
    try:
        from app.services.driver_competency_service import list_competency_monitoring

        competency_by_profile_id = {
            str(item.get("profile_id")): item
            for item in list_competency_monitoring()
            if item.get("profile_id")
        }
    except Exception:
        competency_by_profile_id = {}
    vehicles = _fetch_vehicle_rows_with_provider("id,vehicle_code,vendor_id")
    vehicle_map = {item["id"]: item for item in vehicles}
    driver_vendor_ids = sorted({item.get("vendor_id") for item in vehicles if item.get("vendor_id")})
    driver_vendors = (
        _fetch_all_rows("vendors", "id,name,company_name", order_by="company_name")
        if driver_vendor_ids
        else []
    )
    driver_vendor_map = {item["id"]: item for item in driver_vendors}

    today = _normalize_date_filter(reference_date) or _operational_today_iso()
    try:
        workload = compute_driver_workload(reference_date=today)
    except Exception:
        workload = {}
    unavailable_ids = get_unavailable_driver_ids(today)
    try:
        unavailable_rows = (
            supabase_admin.table("driver_unavailability")
            .select("driver_id,reason_type,reason_note,source")
            .eq("unavailable_date", today)
            .eq("status", "active")
            .execute()
            .data
            or []
        )
    except Exception:
        unavailable_rows = []
    unavailable_by_driver_id = {
        row.get("driver_id"): row
        for row in unavailable_rows
        if row.get("driver_id")
    }

    enriched = []
    for item in drivers:
        competency = competency_by_profile_id.get(str(item.get("profile_id")), {})
        latest_tests = competency.get("latest_tests") or []
        current_test = next(
            (test for test in latest_tests if test.get("effective_status") == "passed"),
            latest_tests[0] if latest_tests else {},
        )
        sim_verification = competency.get("sim_verification") or {}
        default_vehicle = vehicle_map.get(item.get("default_vehicle_id"), {})
        default_vendor = driver_vendor_map.get(default_vehicle.get("vendor_id"))
        default_vendor_name = (default_vendor.get("company_name") or default_vendor.get("name")) if default_vendor else None
        driver_workload = workload.get(item.get("id"), {})
        active_route_count = driver_workload.get("active_route_count", 0)
        today_route_count = driver_workload.get("date_route_count", 0)
        selected_date_active_route_count = driver_workload.get("selected_date_active_route_count", 0)
        is_unavailable = item.get("id") in unavailable_ids
        unavailability = unavailable_by_driver_id.get(item.get("id"), {})
        enriched.append(
            {
                **item,
                "default_vehicle_code": default_vehicle.get("vehicle_code") or "-",
                "vendor_provider_name": default_vendor_name or "-",
                "availability_date": today,
                "active_route_count": active_route_count,
                "selected_date_active_route_count": selected_date_active_route_count,
                "today_route_count": today_route_count,
                "active_route_code": driver_workload.get("active_route_code"),
                "availability": derive_availability(
                    selected_date_active_route_count,
                    today_route_count,
                    is_unavailable,
                    driver_status=item.get("status"),
                ),
                "unavailability_reason_type": unavailability.get("reason_type"),
                "unavailability_reason_note": unavailability.get("reason_note"),
                "unavailability_source": unavailability.get("source"),
                "sim_status": sim_verification.get("validation_status") or "pending",
                "sim_class": sim_verification.get("sim_class"),
                "sim_expiry_date": sim_verification.get("expiry_date"),
                "competency_status": current_test.get("effective_status") or "not_scheduled",
                "competency_vehicle_type": current_test.get("vehicle_type"),
                "competency_valid_until": current_test.get("valid_until"),
                "eligible_vehicle_types": competency.get("eligible_vehicle_types") or [],
                "competency_ready": bool(competency.get("approval_ready")),
                "competency_blockers": competency.get("blockers") or [],
                "performance": competency.get("performance") or {},
            }
        )
    return enriched


def update_driver(row_id: str, payload: dict):
    profile_payload = {
        key: payload[key]
        for key in ("full_name", "phone")
        if key in payload
    }
    if profile_payload:
        driver = _get_single_row("drivers", row_id)
        profile_id = driver.get("profile_id")
        if profile_id:
            response = _execute_with_retry(
                supabase_admin.table("profiles")
                .update(_clean_payload(profile_payload))
                .eq("id", profile_id),
                "updating the linked driver profile",
            )
            if not response.data:
                raise HTTPException(
                    status_code=500,
                    detail="Failed to update the linked driver profile",
                )
    return _update_row("drivers", row_id, payload)


def toggle_driver_status(row_id: str):
    row = _get_single_row("drivers", row_id)
    next_status = "inactive" if row.get("status") == "active" else "active"
    return _update_row("drivers", row_id, {"status": next_status})


def list_pickup_nodes():
    return _fetch_all_rows("pickup_nodes", order_by="node_code")


def create_pickup_node(payload: dict):
    return _insert_row("pickup_nodes", payload)


def update_pickup_node(row_id: str, payload: dict):
    return _update_row("pickup_nodes", row_id, payload)


def toggle_pickup_node_active(row_id: str):
    row = _get_single_row("pickup_nodes", row_id)
    return _update_row("pickup_nodes", row_id, {"active": not bool(row.get("active"))})


def list_pickup_schedules():
    schedules = _fetch_all_rows("pickup_node_schedules", order_by="created_at", ascending=False)
    nodes = _fetch_all_rows("pickup_nodes", "id,node_code,node_name,service_area")
    applications = _fetch_all_rows(
        "service_applications",
        (
            "id,application_code,pickup_node_id,customer_name,payment_status,"
            "subscription_status,source_channel,non_organic_package,organic_package"
        ),
        order_by="submitted_at",
        ascending=False,
    )
    node_map = {str(item["id"]): item for item in nodes}
    application_map = {}
    for application in applications:
        pickup_node_id = application.get("pickup_node_id")
        if pickup_node_id and str(pickup_node_id) not in application_map:
            application_map[str(pickup_node_id)] = application

    serialized = []
    for item in schedules:
        node = node_map.get(str(item.get("pickup_node_id")))
        application = application_map.get(str(item.get("pickup_node_id")))
        serialized.append(
            {
                **item,
                "node_code": node["node_code"] if node else "-",
                "node_name": node["node_name"] if node else "-",
                "service_area": node["service_area"] if node else "-",
                "application_id": application["id"] if application else None,
                "application_code": application["application_code"] if application else "-",
                "customer_name": application["customer_name"] if application else "-",
                "payment_status": application["payment_status"] if application else "-",
                "subscription_status": application["subscription_status"] if application else "-",
                "source_channel": application["source_channel"] if application else "-",
                "package_summary": (
                    f"Non-organic: {application.get('non_organic_package') or 'none'} | "
                    f"Organic: {application.get('organic_package') or 'none'}"
                    if application
                    else "-"
                ),
            }
        )

    return serialized


def create_pickup_schedule(payload: dict):
    return _insert_row("pickup_node_schedules", payload)


def update_pickup_schedule(row_id: str, payload: dict):
    return _update_row("pickup_node_schedules", row_id, payload)


def toggle_pickup_schedule_active(row_id: str):
    row = _get_single_row("pickup_node_schedules", row_id)
    return _update_row("pickup_node_schedules", row_id, {"active": not bool(row.get("active"))})


def get_pickup_node_options():
    rows = _fetch_all_rows("pickup_nodes", "id,node_code,node_name", order_by="node_code")
    return [{"value": item["id"], "label": f"{item['node_code']} - {item['node_name']}"} for item in rows]


def get_vehicle_options():
    rows = _fetch_all_rows("vehicles", "id,vehicle_code", order_by="vehicle_code")
    return [{"value": item["id"], "label": item["vehicle_code"]} for item in rows]


def get_depot_options():
    rows = _fetch_all_rows("depots", "id,depot_code,name", order_by="depot_code")
    return [{"value": item["id"], "label": f"{item['depot_code']} - {item['name']}"} for item in rows]


def get_vendor_provider_options():
    rows = _fetch_all_rows(
        "vendors",
        "id,name,company_name,status,qualification_status,selection_status",
        order_by="company_name",
    )
    eligible_rows = [
        item
        for item in rows
        if item.get("status") == "approved"
        or item.get("qualification_status") in {"qualified", "qualified_with_note"}
        or item.get("selection_status") in {"preferred", "backup"}
    ]

    return [
        {
            "value": item["id"],
            "label": item.get("company_name") or item.get("name") or str(item["id"]),
        }
        for item in eligible_rows
    ]

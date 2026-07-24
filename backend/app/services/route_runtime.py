from __future__ import annotations

import os
from typing import Iterable
from urllib.parse import quote

import httpx

from app.services.optimization.common import _haversine_distance_km, _safe_float
from app.services.optimization.constants import AVERAGE_SPEED_KMPH, STOP_SERVICE_MINUTES


ROUTE_GEOMETRY_MODE = os.getenv("ROUTE_GEOMETRY_MODE", "mock").lower()
OSRM_BASE_URL = os.getenv("OSRM_BASE_URL", "").rstrip("/")
OSRM_PROFILE = os.getenv("OSRM_PROFILE", "driving")
OSRM_TIMEOUT_SECONDS = float(os.getenv("OSRM_TIMEOUT_SECONDS", "12"))
ROUTE_TRAVEL_MATRIX_MODE = os.getenv(
    "ROUTE_TRAVEL_MATRIX_MODE",
    "osrm" if ROUTE_GEOMETRY_MODE == "osrm" else "haversine",
).lower()
DRIVER_TRACKING_MODE = os.getenv("DRIVER_TRACKING_MODE", "mock").lower()
DRIVER_TRACKING_INTERVAL_SECONDS = int(os.getenv("DRIVER_TRACKING_INTERVAL_SECONDS", "30"))
DRIVER_TRACKING_DISTANCE_THRESHOLD_METERS = int(os.getenv("DRIVER_TRACKING_DISTANCE_THRESHOLD_METERS", "75"))


def get_tracking_runtime_config():
    return {
        "mode": DRIVER_TRACKING_MODE,
        "interval_seconds": DRIVER_TRACKING_INTERVAL_SECONDS,
        "distance_threshold_meters": DRIVER_TRACKING_DISTANCE_THRESHOLD_METERS,
        "realtime_enabled": DRIVER_TRACKING_MODE in {"lite", "live"},
        "dev_mode": DRIVER_TRACKING_MODE in {"mock", "lite"},
    }


def build_route_operational_breakdown(
    total_distance_km: float | int | None,
    estimated_duration_min: float | int | None,
    stops: list[dict],
):
    total_distance = max(_safe_float(total_distance_km), 0.0)
    total_duration = max(int(round(_safe_float(estimated_duration_min))), 0)
    service_duration = len(stops) * STOP_SERVICE_MINUTES
    driving_duration = max(total_duration - service_duration, 0)

    distance_through_last_stop = min(
        sum(max(_safe_float(stop.get("distance_from_prev_km")), 0.0) for stop in stops),
        total_distance,
    )
    travel_through_last_stop = min(
        sum(max(int(round(_safe_float(stop.get("travel_time_from_prev_min")))), 0) for stop in stops),
        driving_duration,
    )

    return {
        "total_stops": len(stops),
        "distance_through_last_stop_km": round(distance_through_last_stop, 1),
        "return_to_depot_distance_km": round(max(total_distance - distance_through_last_stop, 0.0), 1),
        "total_route_distance_km": round(total_distance, 1),
        "travel_through_last_stop_duration_min": travel_through_last_stop,
        "return_to_depot_duration_min": max(driving_duration - travel_through_last_stop, 0),
        "driving_duration_min": driving_duration,
        "service_duration_min": service_duration,
        "service_minutes_per_stop": STOP_SERVICE_MINUTES,
        "total_estimated_duration_min": total_duration,
    }


def _valid_coordinate(latitude: float | int | None, longitude: float | int | None) -> bool:
    if latitude is None or longitude is None:
        return False
    latitude = float(latitude)
    longitude = float(longitude)
    return -90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0 and not (
        abs(latitude) < 1e-9 and abs(longitude) < 1e-9
    )


def _to_point(latitude: float | int, longitude: float | int, point_type: str = "path", **extra):
    return {
        "type": point_type,
        "latitude": round(float(latitude), 6),
        "longitude": round(float(longitude), 6),
        **extra,
    }


def build_navigation_url(latitude: float | int | None, longitude: float | int | None) -> str | None:
    if not _valid_coordinate(latitude, longitude):
        return None
    return f"https://www.google.com/maps/dir/?api=1&destination={quote(f'{float(latitude)},{float(longitude)}')}&travelmode=driving"


def _build_fallback_geometry(stops: Iterable[dict], depot: dict):
    path_points = []
    if _valid_coordinate(depot.get("latitude"), depot.get("longitude")):
        path_points.append(_to_point(depot["latitude"], depot["longitude"], "depot"))

    for stop in stops:
        if _valid_coordinate(stop.get("latitude"), stop.get("longitude")):
            path_points.append(
                _to_point(
                    stop["latitude"],
                    stop["longitude"],
                    "stop",
                    job_code=stop.get("job_code"),
                )
            )

    if _valid_coordinate(depot.get("latitude"), depot.get("longitude")):
        path_points.append(_to_point(depot["latitude"], depot["longitude"], "depot"))

    total_distance_km = 0.0
    for index in range(len(path_points) - 1):
        total_distance_km += _haversine_distance_km(
            path_points[index]["latitude"],
            path_points[index]["longitude"],
            path_points[index + 1]["latitude"],
            path_points[index + 1]["longitude"],
        )

    return {
        "source": "mock_straight_line",
        "profile": "straight_line",
        "distance_km": round(total_distance_km, 2),
        "duration_min": None,
        "points": path_points,
        "supports_live_navigation": False,
    }


def _build_haversine_travel_matrices(depot: dict, jobs: list[dict]):
    # NOTE:
    # The straight-line / haversine path is intentionally retained as a readable
    # fallback and baseline. We no longer want to depend on it as the primary
    # optimization metric when OSRM is available, but we keep it to avoid
    # hard-coupling route optimization to the road-network service.
    locations = [
        {
            "latitude": depot["latitude"],
            "longitude": depot["longitude"],
        },
        *[
            {
                "latitude": job["latitude"],
                "longitude": job["longitude"],
            }
            for job in jobs
        ],
    ]

    distance_matrix = [[0.0 for _ in locations] for _ in locations]
    duration_matrix = [[0.0 for _ in locations] for _ in locations]

    for row_index in range(len(locations)):
        for column_index in range(row_index + 1, len(locations)):
            distance_km = _haversine_distance_km(
                locations[row_index]["latitude"],
                locations[row_index]["longitude"],
                locations[column_index]["latitude"],
                locations[column_index]["longitude"],
            )
            distance_matrix[row_index][column_index] = distance_km
            distance_matrix[column_index][row_index] = distance_km

            duration_min = (distance_km / AVERAGE_SPEED_KMPH) * 60 if distance_km and AVERAGE_SPEED_KMPH else 0.0
            duration_matrix[row_index][column_index] = duration_min
            duration_matrix[column_index][row_index] = duration_min

    return {
        "source": "haversine",
        "objective": "distance_km",
        "distance_matrix": distance_matrix,
        "duration_matrix": duration_matrix,
        "objective_matrix": distance_matrix,
        "supports_road_network": False,
    }


def build_travel_matrices(depot: dict, jobs: list[dict]):
    fallback = _build_haversine_travel_matrices(depot, jobs)

    if ROUTE_TRAVEL_MATRIX_MODE != "osrm" or not OSRM_BASE_URL:
        return fallback

    coordinate_pairs = [
        f"{point['longitude']},{point['latitude']}"
        for point in [
            {
                "latitude": depot["latitude"],
                "longitude": depot["longitude"],
            },
            *[
                {
                    "latitude": job["latitude"],
                    "longitude": job["longitude"],
                }
                for job in jobs
            ],
        ]
        if _valid_coordinate(point.get("latitude"), point.get("longitude"))
    ]

    if len(coordinate_pairs) < 2:
        return fallback

    table_url = (
        f"{OSRM_BASE_URL}/table/v1/{OSRM_PROFILE}/{';'.join(coordinate_pairs)}"
        "?annotations=distance,duration"
    )

    try:
        with httpx.Client(timeout=OSRM_TIMEOUT_SECONDS) as client:
            response = client.get(table_url)
            response.raise_for_status()
            payload = response.json()
    except Exception:
        return fallback

    raw_distances = payload.get("distances") or []
    raw_durations = payload.get("durations") or []
    if not raw_distances or not raw_durations:
        return fallback
    if any(value is None for row in raw_distances for value in row) or any(
        value is None for row in raw_durations for value in row
    ):
        return fallback

    distance_matrix = [
        [round(_safe_float(value) / 1000, 4) for value in row]
        for row in raw_distances
    ]
    duration_matrix = [
        [round(_safe_float(value) / 60, 4) for value in row]
        for row in raw_durations
    ]

    return {
        "source": "osrm_table",
        "objective": "duration_min",
        "distance_matrix": distance_matrix,
        "duration_matrix": duration_matrix,
        "objective_matrix": duration_matrix,
        "supports_road_network": True,
    }


def build_route_geometry(stops: list[dict], depot: dict):
    fallback = _build_fallback_geometry(stops, depot)

    if ROUTE_GEOMETRY_MODE != "osrm" or not OSRM_BASE_URL:
        return fallback

    coordinate_pairs = [
        f"{point['longitude']},{point['latitude']}"
        for point in fallback["points"]
        if _valid_coordinate(point.get("latitude"), point.get("longitude"))
    ]
    if len(coordinate_pairs) < 2:
        return fallback

    route_url = (
        f"{OSRM_BASE_URL}/route/v1/{OSRM_PROFILE}/{';'.join(coordinate_pairs)}"
        "?overview=full&geometries=geojson&steps=false"
    )

    try:
        with httpx.Client(timeout=OSRM_TIMEOUT_SECONDS) as client:
            response = client.get(route_url)
            response.raise_for_status()
            payload = response.json()
    except Exception:
        return fallback

    routes = payload.get("routes") or []
    route = routes[0] if routes else None
    geometry = (route or {}).get("geometry") or {}
    coordinates = geometry.get("coordinates") or []
    if not coordinates:
        return fallback

    return {
        "source": "osrm",
        "profile": OSRM_PROFILE,
        "distance_km": round(_safe_float((route or {}).get("distance")) / 1000, 2),
        "duration_min": int(round(_safe_float((route or {}).get("duration")) / 60)) if route else None,
        "points": [
            _to_point(latitude=coordinate[1], longitude=coordinate[0], point_type="road")
            for coordinate in coordinates
            if len(coordinate) >= 2
        ],
        "supports_live_navigation": True,
    }

"""Reset the reusable DEMODRIVER2 defense flow without recreating the account.

Safety model:

* The username is hard-coded and must resolve to exactly one driver profile.
* Only routes currently assigned to that driver's master ID are targeted.
* The default mode is dry-run; changes require the explicit ``--apply`` flag.
* A JSON archive is written before an applied reset.
* A maximum route guard stops unexpectedly broad resets.

Examples (run from the repository root):

    docker compose exec -T backend \
      python -m scripts.reset_defense_demo_driver

    docker compose exec -T backend \
      python -m scripts.reset_defense_demo_driver --apply

Optionally restrict the reset to one service date:

    docker compose exec -T backend \
      python -m scripts.reset_defense_demo_driver \
      --service-date 2026-07-27 --apply
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import bindparam, create_engine, text

from app.core.supabase_client import supabase_admin


DEMO_USERNAME = "DEMODRIVER2"
DEMO_REQUESTED_ROLE = "driver"
DEFAULT_MAX_ROUTES = 10
BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ARCHIVE_DIR = BACKEND_ROOT / "archives" / "defense_demo_reset"


def get_engine():
    """Build a CLI-safe engine without importing the full API dependency graph."""

    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL environment variable is required.")
    return create_engine(
        database_url,
        connect_args={"sslmode": "require"} if "postgresql" in database_url else {},
        pool_pre_ping=True,
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Reset approval, assignment, and execution state only for "
            f"{DEMO_USERNAME}. Dry-run is the default."
        )
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply the reset. Without this flag, only the target plan is printed.",
    )
    parser.add_argument(
        "--service-date",
        type=date.fromisoformat,
        help="Optionally limit targeted routes to one YYYY-MM-DD service date.",
    )
    parser.add_argument(
        "--max-routes",
        type=int,
        default=DEFAULT_MAX_ROUTES,
        help=f"Abort if more than this many routes match (default: {DEFAULT_MAX_ROUTES}).",
    )
    parser.add_argument(
        "--archive-dir",
        type=Path,
        default=DEFAULT_ARCHIVE_DIR,
        help="Directory for the pre-reset JSON archive.",
    )
    return parser.parse_args()


def _rows(connection, sql: str, params: dict | None = None) -> list[dict]:
    result = connection.execute(text(sql), params or {})
    return [dict(row._mapping) for row in result.fetchall()]


def _one(connection, sql: str, params: dict | None = None) -> dict | None:
    rows = _rows(connection, sql, params)
    if len(rows) > 1:
        raise RuntimeError("Safety check failed: expected at most one row.")
    return rows[0] if rows else None


def _route_bound(sql: str):
    return text(sql).bindparams(bindparam("route_ids", expanding=True))


def _stop_bound(sql: str):
    return text(sql).bindparams(bindparam("stop_ids", expanding=True))


def _serialize(value: Any):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return str(value)


def build_reset_plan(connection, service_date: date | None, max_routes: int) -> dict:
    if max_routes < 1:
        raise RuntimeError("--max-routes must be at least 1.")

    profiles = _rows(
        connection,
        """
        select *
        from profiles
        where username = :username
        """,
        {"username": DEMO_USERNAME},
    )
    if len(profiles) != 1:
        raise RuntimeError(
            f"Safety check failed: {DEMO_USERNAME} must resolve to exactly one profile; "
            f"found {len(profiles)}."
        )

    profile = profiles[0]
    effective_requested_role = profile.get("requested_role") or profile.get("role")
    if effective_requested_role != DEMO_REQUESTED_ROLE:
        raise RuntimeError(
            "Safety check failed: the exact demo profile is not a driver account."
        )

    drivers = _rows(
        connection,
        """
        select *
        from drivers
        where profile_id = :profile_id
        """,
        {"profile_id": profile["id"]},
    )
    if len(drivers) > 1:
        raise RuntimeError(
            "Safety check failed: more than one driver master row belongs to DEMODRIVER2."
        )
    driver = drivers[0] if drivers else None

    routes: list[dict] = []
    if driver:
        route_sql = """
            select
                routes.*,
                optimization_runs.service_date,
                optimization_runs.run_code
            from routes
            join optimization_runs
              on optimization_runs.id = routes.optimization_run_id
            where routes.driver_id = :driver_id
        """
        route_params: dict[str, Any] = {"driver_id": driver["id"]}
        if service_date:
            route_sql += " and optimization_runs.service_date = :service_date"
            route_params["service_date"] = service_date
        route_sql += " order by optimization_runs.service_date, routes.route_code"
        routes = _rows(connection, route_sql, route_params)

    if len(routes) > max_routes:
        raise RuntimeError(
            f"Safety check failed: {len(routes)} assigned routes exceed --max-routes={max_routes}."
        )

    route_ids = [route["id"] for route in routes]
    route_stops = (
        [
            dict(row._mapping)
            for row in connection.execute(
                _route_bound(
                    """
                    select * from route_stops
                    where route_id in :route_ids
                    order by route_id, stop_order
                    """
                ),
                {"route_ids": route_ids},
            ).fetchall()
        ]
        if route_ids
        else []
    )
    stop_ids = [stop["id"] for stop in route_stops]

    def route_children(table_name: str) -> list[dict]:
        if not route_ids:
            return []
        return [
            dict(row._mapping)
            for row in connection.execute(
                _route_bound(f"select * from {table_name} where route_id in :route_ids"),
                {"route_ids": route_ids},
            ).fetchall()
        ]

    stop_executions = (
        [
            dict(row._mapping)
            for row in connection.execute(
                _stop_bound(
                    "select * from stop_executions where route_stop_id in :stop_ids"
                ),
                {"stop_ids": stop_ids},
            ).fetchall()
        ]
        if stop_ids
        else []
    )

    driver_unavailability = (
        _rows(
            connection,
            "select * from driver_unavailability where driver_id = :driver_id and status = 'active'",
            {"driver_id": driver["id"]},
        )
        if driver
        else []
    )

    return {
        "target": {
            "username": DEMO_USERNAME,
            "profile_id": profile["id"],
            "driver_id": driver.get("id") if driver else None,
            "driver_code": driver.get("driver_code") if driver else None,
            "service_date": service_date.isoformat() if service_date else None,
        },
        "profile": profile,
        "driver": driver,
        "routes": routes,
        "route_stops": route_stops,
        "driver_confirmations": route_children("driver_confirmations"),
        "route_executions": route_children("route_executions"),
        "stop_executions": stop_executions,
        "driver_locations": route_children("driver_locations"),
        "issues": route_children("issues"),
        "driver_assignment_decisions": route_children("driver_assignment_decisions"),
        "driver_unavailability": driver_unavailability,
    }


def summarize(plan: dict) -> dict:
    route_codes = [route.get("route_code") for route in plan["routes"]]
    return {
        "username": plan["target"]["username"],
        "profile_id": plan["target"]["profile_id"],
        "driver_id": plan["target"]["driver_id"],
        "driver_code": plan["target"]["driver_code"],
        "service_date_filter": plan["target"]["service_date"],
        "route_codes": route_codes,
        "counts": {
            key: len(plan[key])
            for key in (
                "routes",
                "route_stops",
                "driver_confirmations",
                "route_executions",
                "stop_executions",
                "driver_locations",
                "issues",
                "driver_assignment_decisions",
                "driver_unavailability",
            )
        },
        "before": {
            "profile_role": plan["profile"].get("role"),
            "profile_requested_role": plan["profile"].get("requested_role"),
            "profile_status": plan["profile"].get("status"),
            "driver_status": plan["driver"].get("status") if plan["driver"] else None,
        },
        "after": {
            "profile_role": None,
            "profile_requested_role": "driver",
            "profile_status": "submitted",
            "driver_status": "inactive" if plan["driver"] else None,
            "route_status": "optimized",
            "route_driver_id": None,
            "route_stop_status": "pending",
        },
    }


def write_archive(plan: dict, archive_dir: Path) -> Path:
    archive_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    archive_path = archive_dir / f"demodriver2_reset_{timestamp}.json"
    archive_path.write_text(
        json.dumps(plan, indent=2, ensure_ascii=True, default=_serialize),
        encoding="utf-8",
    )
    return archive_path


def apply_reset(connection, plan: dict) -> dict:
    route_ids = [route["id"] for route in plan["routes"]]
    stop_ids = [stop["id"] for stop in plan["route_stops"]]
    driver = plan["driver"]
    counts: dict[str, int] = {}

    if stop_ids:
        result = connection.execute(
            _stop_bound("delete from stop_executions where route_stop_id in :stop_ids"),
            {"stop_ids": stop_ids},
        )
        counts["stop_executions_deleted"] = result.rowcount
    else:
        counts["stop_executions_deleted"] = 0

    for table_name in (
        "driver_locations",
        "driver_confirmations",
        "route_executions",
        "issues",
    ):
        if route_ids:
            result = connection.execute(
                _route_bound(f"delete from {table_name} where route_id in :route_ids"),
                {"route_ids": route_ids},
            )
            counts[f"{table_name}_deleted"] = result.rowcount
        else:
            counts[f"{table_name}_deleted"] = 0

    if route_ids and driver:
        result = connection.execute(
            _route_bound(
                """
                delete from driver_assignment_decisions
                where route_id in :route_ids
                  and chosen_driver_id = :driver_id
                """
            ),
            {"route_ids": route_ids, "driver_id": driver["id"]},
        )
        counts["driver_assignment_decisions_deleted"] = result.rowcount
    else:
        counts["driver_assignment_decisions_deleted"] = 0

    if route_ids:
        result = connection.execute(
            _route_bound(
                """
                update route_stops
                set stop_status = 'pending', updated_at = now()
                where route_id in :route_ids
                """
            ),
            {"route_ids": route_ids},
        )
        counts["route_stops_reset"] = result.rowcount

        result = connection.execute(
            _route_bound(
                """
                update routes
                set driver_id = null,
                    route_status = 'optimized',
                    dispatched_at = null,
                    confirmed_at = null,
                    updated_at = now()
                where id in :route_ids
                """
            ),
            {"route_ids": route_ids},
        )
        counts["routes_reset"] = result.rowcount
    else:
        counts["route_stops_reset"] = 0
        counts["routes_reset"] = 0

    if driver:
        result = connection.execute(
            text(
                """
                update driver_unavailability
                set status = 'cancelled'
                where driver_id = :driver_id and status = 'active'
                """
            ),
            {"driver_id": driver["id"]},
        )
        counts["driver_unavailability_cancelled"] = result.rowcount

        result = connection.execute(
            text(
                """
                update drivers
                set status = 'inactive', updated_at = now()
                where id = :driver_id
                """
            ),
            {"driver_id": driver["id"]},
        )
        counts["driver_master_reset"] = result.rowcount
    else:
        counts["driver_unavailability_cancelled"] = 0
        counts["driver_master_reset"] = 0

    return counts


def reset_profile_via_service_role(plan: dict) -> int:
    """Reset protected profile fields through the supported service-role path.

    The database has a trigger that rejects direct SQL updates to protected
    profile fields when there is no authenticated owner context. PostgREST with
    the configured service-role client is the same privileged path used by the
    application's approval services and still keeps the exact id+username guard.
    """

    response = (
        supabase_admin.table("profiles")
        .update(
            {
                "role": None,
                "requested_role": "driver",
                "status": "submitted",
                "review_note": None,
                "reviewed_at": None,
                "reviewed_by": None,
            }
        )
        .eq("id", str(plan["profile"]["id"]))
        .eq("username", DEMO_USERNAME)
        .execute()
    )
    if len(response.data or []) != 1:
        raise RuntimeError("Safety check failed while resetting the exact demo profile.")
    return 1


def validate_final_state(connection, plan: dict) -> dict:
    profile = _one(
        connection,
        "select id,username,role,requested_role,status from profiles where id = :profile_id",
        {"profile_id": plan["profile"]["id"]},
    )
    if not profile:
        raise RuntimeError("Post-reset validation failed: profile disappeared.")

    driver = None
    remaining_routes: list[dict] = []
    if plan["driver"]:
        driver = _one(
            connection,
            "select id,driver_code,status from drivers where id = :driver_id",
            {"driver_id": plan["driver"]["id"]},
        )
        remaining_routes = _rows(
            connection,
            "select id,route_code,route_status from routes where driver_id = :driver_id",
            {"driver_id": plan["driver"]["id"]},
        )

    expected_profile = (
        profile.get("username") == DEMO_USERNAME
        and profile.get("role") is None
        and profile.get("requested_role") == "driver"
        and profile.get("status") == "submitted"
    )
    expected_driver = not driver or driver.get("status") == "inactive"
    if not expected_profile or not expected_driver or remaining_routes:
        raise RuntimeError(
            "Post-reset validation failed: DEMODRIVER2 did not return to the reusable initial state."
        )

    return {
        "profile": profile,
        "driver": driver,
        "remaining_assigned_routes": remaining_routes,
    }


def main() -> None:
    args = parse_args()
    engine = get_engine()

    with engine.connect() as connection:
        plan = build_reset_plan(connection, args.service_date, args.max_routes)

    summary = summarize(plan)
    print(json.dumps(summary, indent=2, ensure_ascii=True, default=_serialize))

    if not args.apply:
        print("\nDRY RUN ONLY: no data was changed. Re-run with --apply after reviewing this plan.")
        return

    archive_path = write_archive(plan, args.archive_dir)
    with engine.begin() as connection:
        counts = apply_reset(connection, plan)
    counts["profile_reset"] = reset_profile_via_service_role(plan)

    with engine.connect() as connection:
        final_state = validate_final_state(connection, plan)

    print(f"\nArchive: {archive_path}")
    print("Applied reset:")
    print(json.dumps(counts, indent=2, ensure_ascii=True))
    print("Final state:")
    print(json.dumps(final_state, indent=2, ensure_ascii=True, default=_serialize))
    print(
        "\nDEMODRIVER2 is reusable. Restart or reload the backend process before "
        "the next rehearsal if a previously generated route was cached in memory."
    )


if __name__ == "__main__":
    main()

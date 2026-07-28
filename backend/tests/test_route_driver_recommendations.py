import unittest
from unittest.mock import patch

from app.services import route_service


class RouteDriverRecommendationTests(unittest.TestCase):
    @patch.object(route_service, "_fetch_rows")
    def test_assignment_conflict_uses_display_route_code(self, fetch_rows):
        fetch_rows.return_value = [
            {
                "id": "route-active",
                "route_code": "run-1::RTE-001",
                "route_status": "in_progress",
            }
        ]

        with self.assertRaises(route_service.HTTPException) as raised:
            route_service._ensure_driver_has_no_other_active_route(
                "driver-5", "route-new"
            )

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("(RTE-001)", raised.exception.detail)
        self.assertNotIn("run-1::", raised.exception.detail)

    @patch.object(route_service, "_fetch_rows")
    def test_workload_includes_active_route_code_for_selected_date(self, fetch_rows):
        active_route = {
            "id": "route-active",
            "route_code": "run-1::RTE-001",
            "driver_id": "driver-5",
            "optimization_run_id": "run-1",
            "route_status": "in_progress",
        }

        def rows_for(table, filters=None, select_query="*", **_kwargs):
            if (
                table == "routes"
                and select_query == "id,route_code,driver_id,route_status"
            ):
                return [active_route]
            if (
                table == "routes"
                and select_query
                == "id,route_code,driver_id,optimization_run_id,route_status"
            ):
                return [active_route]
            if table == "optimization_runs" and filters == [
                ("eq", "service_date", "2026-07-27")
            ]:
                return [{"id": "run-1"}]
            if table == "optimization_runs":
                return [{"id": "run-1", "service_date": "2026-07-27"}]
            self.fail(f"Unexpected query: {table} {select_query} {filters}")

        fetch_rows.side_effect = rows_for

        workload = route_service.compute_driver_workload(reference_date="2026-07-27")

        self.assertEqual(
            workload["driver-5"]["selected_date_active_route_count"], 1
        )
        self.assertEqual(
            workload["driver-5"]["selected_date_active_route_code"], "RTE-001"
        )
        self.assertEqual(workload["driver-5"]["active_route_code"], "RTE-001")

    def test_active_route_count_marks_driver_busy_even_without_route_code(self):
        route = {
            "id": "route-new",
            "optimization_run_id": "run-1",
            "vehicle_id": None,
            "driver_id": None,
        }
        driver = {
            "id": "driver-5",
            "driver_code": "DRV-ECO-002",
            "full_name": "testdriver5",
            "phone": None,
            "default_vehicle_id": None,
            "status": "active",
        }
        workload = {
            "driver-5": {
                "selected_date_active_route_count": 1,
                "selected_date_active_route_code": None,
                "date_route_count": 1,
            }
        }

        with (
            patch.object(route_service, "_get_route_record", return_value=route),
            patch.object(
                route_service,
                "_fetch_single",
                return_value={"id": "run-1", "service_date": "2026-07-27"},
            ),
            patch.object(
                route_service, "sync_driver_master_records", return_value=[driver]
            ),
            patch.object(route_service, "_fetch_rows", return_value=[]),
            patch.object(route_service, "compute_driver_workload", return_value=workload),
            patch.object(route_service, "get_unavailable_driver_ids", return_value=set()),
        ):
            result = route_service.get_route_driver_recommendations("route-new")

        ranked_driver = result["all_ranked"][0]
        self.assertEqual(result["recommended"], [])
        self.assertEqual(result["busy_driver_count"], 1)
        self.assertEqual(ranked_driver["availability"], "busy")
        self.assertEqual(ranked_driver["score"], -92)
        self.assertEqual(
            ranked_driver["score_breakdown"],
            [
                {"criterion": "busy", "points": -100},
                {"criterion": "same_date_route_load", "points": 8, "count": 1},
            ],
        )
        self.assertNotIn("no_active_route", ranked_driver["reasons"])

    def test_default_vehicle_match_is_informational_only(self):
        route = {
            "id": "route-new",
            "optimization_run_id": "run-1",
            "vehicle_id": "vehicle-1",
            "driver_id": None,
        }
        driver = {
            "id": "driver-10",
            "driver_code": "DRV-ECO-003",
            "full_name": "testdriver10",
            "phone": None,
            "default_vehicle_id": "vehicle-1",
            "status": "active",
        }

        with (
            patch.object(route_service, "_get_route_record", return_value=route),
            patch.object(
                route_service,
                "_fetch_single",
                return_value={"id": "run-1", "service_date": "2026-07-28"},
            ),
            patch.object(
                route_service, "sync_driver_master_records", return_value=[driver]
            ),
            patch.object(
                route_service,
                "_fetch_rows",
                return_value=[{"id": "vehicle-1", "vehicle_code": "TRK-01"}],
            ),
            patch.object(route_service, "compute_driver_workload", return_value={}),
            patch.object(route_service, "get_unavailable_driver_ids", return_value=set()),
        ):
            result = route_service.get_route_driver_recommendations("route-new")

        ranked_driver = result["all_ranked"][0]
        self.assertTrue(ranked_driver["default_vehicle_match"])
        self.assertEqual(ranked_driver["default_vehicle_code"], "TRK-01")
        self.assertEqual(ranked_driver["score"], 58)
        self.assertEqual(
            sum(item["points"] for item in ranked_driver["score_breakdown"]),
            ranked_driver["score"],
        )
        self.assertEqual(
            ranked_driver["score_breakdown"],
            [
                {"criterion": "available", "points": 40},
                {"criterion": "same_date_route_load", "points": 18, "count": 0},
            ],
        )
        self.assertNotIn("default_vehicle_match", ranked_driver["reasons"])
        self.assertNotIn("vehicle_match", ranked_driver["highlights"])


if __name__ == "__main__":
    unittest.main()

import unittest

from app.services.route_runtime import build_route_operational_breakdown


class RouteOperationalBreakdownTests(unittest.TestCase):
    def test_reconciles_stop_legs_return_trip_and_service_time(self):
        stops = [
            {
                "distance_from_prev_km": 85.4 if index == 0 else 0,
                "travel_time_from_prev_min": 124 if index == 0 else 0,
            }
            for index in range(26)
        ]

        breakdown = build_route_operational_breakdown(88.9, 299, stops)

        self.assertEqual(breakdown["distance_through_last_stop_km"], 85.4)
        self.assertEqual(breakdown["return_to_depot_distance_km"], 3.5)
        self.assertEqual(breakdown["travel_through_last_stop_duration_min"], 124)
        self.assertEqual(breakdown["return_to_depot_duration_min"], 19)
        self.assertEqual(breakdown["service_duration_min"], 156)
        self.assertEqual(breakdown["total_estimated_duration_min"], 299)


if __name__ == "__main__":
    unittest.main()

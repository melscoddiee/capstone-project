import unittest

from app.services.optimization.balance_ga import (
    _assign_smallest_sufficient_vehicles,
    run_assignment_ga,
)
from app.services.optimization.algorithms import _merge_small_clusters
from app.services.optimization.common import _medoid_coordinate
from app.services.optimization.worker import _decode_task_name, _encode_task_name


def _job(code, bags, matrix_index, latitude=-8.65, longitude=115.17):
    return {
        "job_code": code,
        "estimated_bag_count": bags,
        "matrix_index": matrix_index,
        "has_coordinates": True,
        "latitude": latitude,
        "longitude": longitude,
        "service_area": "Kuta Utara",
    }


class AssignmentGABusinessRuleTests(unittest.TestCase):
    def test_new_queue_task_is_namespaced_away_from_legacy_workers(self):
        encoded = _encode_task_name("clusters")

        self.assertNotEqual(encoded, "clusters")
        self.assertEqual(_decode_task_name(encoded), "clusters")
        self.assertEqual(_decode_task_name("route-opt-v2:optimize"), "optimize")

    def test_four_pickup_cluster_is_included_in_merge_rule(self):
        first = [_job(f"SM-{index}", 1, index, -8.65 + index * 0.0001, 115.17) for index in range(1, 5)]
        second = [_job(f"LG-{index}", 1, index + 4, -8.651 + index * 0.0001, 115.171) for index in range(1, 6)]
        vehicle = {"vehicle_code": "TRK-01", "capacity_bag": 70}
        clusters = [
            {
                "cluster_id": "CL-SMALL",
                "jobs": first,
                "centroid": (-8.64975, 115.17),
                "vehicle": vehicle,
                "area_label": "Kuta Utara",
            },
            {
                "cluster_id": "CL-TARGET",
                "jobs": second,
                "centroid": (-8.6507, 115.171),
                "vehicle": vehicle,
                "area_label": "Kuta Utara",
            },
        ]

        _merge_small_clusters(clusters)

        self.assertEqual(len(clusters), 1)
        self.assertEqual(len(clusters[0]["jobs"]), 9)

    def test_singleton_is_merged_when_capacity_and_duration_are_safe(self):
        jobs = [
            _job(f"PJ-{index:03d}", 1 if index < 7 else 4, index, -8.65 + index * 0.001, 115.17)
            for index in range(1, 8)
        ]
        clusters = [
            {"vehicle_capacity_bag": 70, "jobs": jobs[:6]},
            {"vehicle_capacity_bag": 70, "jobs": jobs[6:]},
        ]
        matrix = [[0 if row == column else 2 for column in range(8)] for row in range(8)]

        result = run_assignment_ga(
            clusters,
            matrix,
            lambda_balance=2.0,
            seed_value="cl004-cl006-regression",
            vehicle_capacities=[70, 70],
            max_route_duration_min=480,
        )

        self.assertEqual(result["used_routes"], 1)
        self.assertEqual(result["small_routes"], 0)
        self.assertEqual(result["capacity_overload_bags"], 0)
        self.assertEqual(result["duration_overrun_min"], 0)

    def test_merge_is_rejected_above_hard_capacity(self):
        jobs = [_job("PJ-001", 60, 1), _job("PJ-002", 20, 2)]
        matrix = [[0, 2, 2], [2, 0, 2], [2, 2, 0]]

        result = run_assignment_ga(
            [
                {"vehicle_capacity_bag": 70, "jobs": [jobs[0]]},
                {"vehicle_capacity_bag": 70, "jobs": [jobs[1]]},
            ],
            matrix,
            lambda_balance=2.0,
            seed_value="hard-capacity",
            vehicle_capacities=[70, 70],
        )

        self.assertEqual(result["used_routes"], 2)
        self.assertEqual(result["capacity_overload_bags"], 0)
        self.assertTrue(
            any("capacity" in audit["reason"] for audit in result["small_route_audit"])
        )

    def test_merge_is_rejected_above_shift_duration(self):
        jobs = [_job("PJ-001", 1, 1), _job("PJ-002", 1, 2)]
        # Each singleton takes 10 + 10 travel + 6 service = 26 minutes.
        # The merged route takes 10 + 40 + 10 travel + 12 service = 72.
        matrix = [[0, 10, 10], [10, 0, 40], [10, 40, 0]]

        result = run_assignment_ga(
            [
                {"vehicle_capacity_bag": 70, "jobs": [jobs[0]]},
                {"vehicle_capacity_bag": 70, "jobs": [jobs[1]]},
            ],
            matrix,
            lambda_balance=2.0,
            seed_value="shift-duration",
            vehicle_capacities=[70, 70],
            max_route_duration_min=50,
        )

        self.assertEqual(result["used_routes"], 2)
        self.assertEqual(result["duration_overrun_min"], 0)
        self.assertTrue(
            any("duration" in audit["reason"] for audit in result["small_route_audit"])
        )

    def test_soft_capacity_prefers_vehicle_with_operational_headroom(self):
        selected = _assign_smallest_sufficient_vehicles(
            [64],
            [("TRK-70", 70), ("TRK-150", 150)],
            soft_target_ratio=0.90,
        )
        self.assertEqual(selected, [("TRK-150", 150)])

    def test_map_marker_uses_a_real_pickup_coordinate(self):
        jobs = [
            _job("PJ-001", 1, 1, -8.70, 115.10),
            _job("PJ-002", 1, 2, -8.60, 115.20),
            _job("PJ-003", 1, 3, -8.65, 115.15),
        ]

        medoid = _medoid_coordinate(jobs)

        self.assertIn(medoid, [(job["latitude"], job["longitude"]) for job in jobs])


if __name__ == "__main__":
    unittest.main()

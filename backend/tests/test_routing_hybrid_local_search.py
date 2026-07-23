import unittest
from unittest.mock import patch

from app.services.optimization.algorithms import (
    _hybrid_local_search_sequence,
    _or_opt_improve_sequence,
    _route_cost_for_sequence,
    _two_opt_improve_sequence,
    _window_permutation_improve_sequence,
    run_ga_routing,
)


def _two_opt_trap_matrix():
    """Asymmetric matrix whose improving move is a two-job block relocation."""
    matrix = [
        [0 if row == column else 10 for column in range(5)]
        for row in range(5)
    ]

    # Current route [0, 1, 2, 3] costs 14:
    # depot -> 0 -> 1 -> 2 -> 3 -> depot
    matrix[0][1] = 1
    matrix[1][2] = 1
    matrix[2][3] = 1
    matrix[3][4] = 1

    # Better route [2, 3, 0, 1] costs 5. No single 2-opt reversal
    # reaches it without first accepting a worse intermediate route.
    matrix[0][3] = 1
    matrix[4][1] = 1
    matrix[2][0] = 1
    return matrix


class RoutingHybridLocalSearchTests(unittest.TestCase):
    def test_two_opt_is_trapped_but_or_opt_relocates_the_block(self):
        matrix = _two_opt_trap_matrix()
        current = [0, 1, 2, 3]

        two_opt_sequence, two_opt_cost = _two_opt_improve_sequence(current, matrix)
        improved_sequence, improved_cost, accepted_moves = _or_opt_improve_sequence(
            current,
            matrix,
        )

        self.assertEqual(two_opt_sequence, current)
        self.assertEqual(two_opt_cost, 14)
        self.assertEqual(improved_sequence, [2, 3, 0, 1])
        self.assertEqual(improved_cost, 5)
        self.assertGreaterEqual(accepted_moves, 1)

    def test_window_permutation_escapes_the_same_asymmetric_trap(self):
        matrix = _two_opt_trap_matrix()

        improved_sequence, improved_cost, accepted_windows = (
            _window_permutation_improve_sequence(
                [0, 1, 2, 3],
                matrix,
                window_size=4,
            )
        )

        self.assertEqual(improved_sequence, [2, 3, 0, 1])
        self.assertEqual(improved_cost, 5)
        self.assertGreaterEqual(accepted_windows, 1)

    def test_hybrid_search_is_monotonic_and_preserves_all_jobs(self):
        matrix = _two_opt_trap_matrix()
        current = [0, 1, 2, 3]
        current_cost = _route_cost_for_sequence(current, matrix)

        improved_sequence, improved_cost, stats = _hybrid_local_search_sequence(
            current,
            matrix,
        )

        self.assertCountEqual(improved_sequence, current)
        self.assertLess(improved_cost, current_cost)
        self.assertEqual(improved_cost, stats["final_cost"])
        self.assertAlmostEqual(
            stats["objective_improvement"],
            current_cost - improved_cost,
        )

    @patch("app.services.optimization.algorithms.build_travel_matrices")
    def test_production_routing_reports_the_hybrid_method(self, mocked_matrices):
        matrix = _two_opt_trap_matrix()
        mocked_matrices.return_value = {
            "source": "osrm_table",
            "objective": "duration_min",
            "distance_matrix": matrix,
            "duration_matrix": matrix,
            "objective_matrix": matrix,
            "supports_road_network": True,
        }
        jobs = [
            {
                "id": f"job-{index}",
                "job_code": f"PJ-{index}",
                "has_coordinates": True,
                "latitude": -8.5 + index * 0.001,
                "longitude": 115.2 + index * 0.001,
            }
            for index in range(4)
        ]

        result = run_ga_routing(
            jobs,
            {"latitude": -8.6, "longitude": 115.1},
            "hybrid-routing-regression",
        )

        self.assertEqual(result["selected_method"], "ga_plus_hybrid_local_search")
        self.assertEqual(result["travel_matrix_source"], "osrm_table")
        self.assertEqual(result["objective_metric"], "duration_min")
        self.assertEqual(result["selected_objective_cost"], 5)
        self.assertCountEqual(result["job_sequence"], range(4))


if __name__ == "__main__":
    unittest.main()

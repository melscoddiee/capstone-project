import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from app.services import optimization_service, pickup_service
from app.services.optimization.state import _RUNS


class PickupBatchResetTests(unittest.TestCase):
    def test_reset_requires_an_audit_reason(self):
        with self.assertRaises(HTTPException) as raised:
            pickup_service.reset_pickup_batch(
                "2026-07-28",
                reason="  ",
                actor="admin-1",
            )

        self.assertEqual(raised.exception.status_code, 422)

    @patch.object(pickup_service, "supabase_admin")
    @patch.object(pickup_service, "_execute_with_retry")
    def test_safety_report_detects_active_routes_executions_and_issues(
        self,
        execute_with_retry,
        _supabase_admin,
    ):
        responses = {
            "loading optimization runs for reset safety check": [
                {"id": "run-1", "run_code": "RUN-1", "run_status": "success"}
            ],
            "loading routes for reset safety check": [
                {
                    "id": "route-1",
                    "route_code": "RUN-1::RTE-001",
                    "route_status": "confirmed",
                    "optimization_run_id": "run-1",
                }
            ],
            "loading route executions for reset safety check": [
                {"id": "execution-1", "route_id": "route-1", "execution_status": "in_progress"}
            ],
            "loading route issues for reset safety check": [
                {"id": "issue-1", "route_id": "route-1", "pickup_job_id": None}
            ],
            "loading pickup job issues for reset safety check": [
                {"id": "issue-1", "route_id": "route-1", "pickup_job_id": "job-1"}
            ],
        }
        execute_with_retry.side_effect = lambda _query, label: SimpleNamespace(
            data=responses[label]
        )

        context = pickup_service._load_reset_safety_context(
            "2026-07-28",
            [{"id": "job-1", "job_code": "PJ-001", "optimization_status": "assigned"}],
        )

        blocker_types = {row["type"] for row in context["safety"]["blockers"]}
        self.assertEqual(
            blocker_types,
            {
                "active_or_completed_route",
                "route_execution",
                "assigned_dispatched_or_completed_job",
                "route_or_pickup_issue",
            },
        )
        self.assertEqual(context["safety"]["issues"], 1)

    @patch.object(pickup_service, "_supersede_optimization_runs")
    @patch.object(pickup_service, "_load_reset_safety_context")
    @patch.object(pickup_service, "_execute_with_retry")
    def test_reset_is_blocked_when_route_operations_exist(
        self,
        execute_with_retry,
        load_reset_safety_context,
        supersede_optimization_runs,
    ):
        execute_with_retry.return_value = SimpleNamespace(
            data=[{"id": "job-1", "job_code": "PJ-001", "optimization_status": "optimized"}]
        )
        load_reset_safety_context.return_value = {
            "runs": [{"id": "run-1", "run_code": "RUN-1", "run_status": "success"}],
            "routes": [{"id": "route-1", "route_status": "confirmed"}],
            "safety": {
                "service_date": "2026-07-28",
                "optimization_runs": 1,
                "routes": 1,
                "route_executions": 0,
                "issues": 0,
                "blockers": [{"type": "active_or_completed_route", "count": 1}],
            },
        }

        with self.assertRaises(HTTPException) as raised:
            pickup_service.reset_pickup_batch(
                "2026-07-28",
                reason="Need to rebuild the batch",
                actor="admin-1",
            )

        self.assertEqual(raised.exception.status_code, 409)
        supersede_optimization_runs.assert_not_called()

    @patch.object(pickup_service, "_insert_pickup_reset_audit_log")
    @patch.object(pickup_service, "_cancel_superseded_routes", return_value=1)
    @patch.object(pickup_service, "_supersede_optimization_runs")
    @patch.object(pickup_service, "_load_reset_safety_context")
    @patch.object(pickup_service, "_execute_with_retry")
    def test_reset_requeues_jobs_and_supersedes_previous_run(
        self,
        execute_with_retry,
        load_reset_safety_context,
        supersede_optimization_runs,
        cancel_superseded_routes,
        insert_pickup_reset_audit_log,
    ):
        jobs = [
            {"id": "job-1", "job_code": "PJ-001", "optimization_status": "optimized"},
            {"id": "job-2", "job_code": "PJ-002", "optimization_status": "processing"},
        ]
        run = {"id": "run-1", "run_code": "RUN-1", "run_status": "success"}
        route = {
            "id": "route-1",
            "route_code": "RUN-1::RTE-001",
            "route_status": "optimized",
            "optimization_run_id": "run-1",
        }
        execute_with_retry.side_effect = [
            SimpleNamespace(data=jobs),
            SimpleNamespace(data=jobs),
        ]
        load_reset_safety_context.return_value = {
            "runs": [run],
            "routes": [route],
            "safety": {
                "service_date": "2026-07-28",
                "optimization_runs": 1,
                "routes": 1,
                "route_executions": 0,
                "issues": 0,
                "blockers": [],
            },
        }
        supersede_optimization_runs.return_value = [run]

        result = pickup_service.reset_pickup_batch(
            "2026-07-28",
            reason="Vehicle capacity was corrected",
            actor="admin-1",
        )

        supersede_optimization_runs.assert_called_once()
        self.assertEqual(
            supersede_optimization_runs.call_args.kwargs["reason"],
            "Vehicle capacity was corrected",
        )
        self.assertEqual(supersede_optimization_runs.call_args.kwargs["actor"], "admin-1")
        cancel_superseded_routes.assert_called_once()
        insert_pickup_reset_audit_log.assert_called_once()
        self.assertEqual(
            insert_pickup_reset_audit_log.call_args.kwargs["reason"],
            "Vehicle capacity was corrected",
        )
        self.assertEqual(result["queued_job_codes"], ["PJ-001", "PJ-002"])
        self.assertEqual(result["superseded_run_codes"], ["RUN-1"])
        self.assertEqual(result["cancelled_routes"], 1)

    @patch.object(pickup_service, "_execute_with_retry")
    @patch.object(pickup_service, "supabase_admin")
    def test_supersede_writes_audit_log_and_invalidates_cached_run(
        self,
        supabase_admin,
        execute_with_retry,
    ):
        execute_with_retry.return_value = SimpleNamespace(data=[])
        run = {"id": "run-1", "run_code": "RUN-1", "run_status": "success"}
        _RUNS["RUN-1"] = {"run_id": "RUN-1", "status": "success"}

        try:
            result = pickup_service._supersede_optimization_runs(
                [run],
                service_date="2026-07-28",
                reason="Corrected pickup inputs",
                actor="admin-1",
                reset_at="2026-07-28T10:00:00+00:00",
            )
            self.assertEqual(result, [run])
            self.assertNotIn("RUN-1", _RUNS)
        finally:
            _RUNS.pop("RUN-1", None)

        action_labels = [call.args[1] for call in execute_with_retry.call_args_list]
        self.assertEqual(
            action_labels,
            [
                "superseding optimization runs for batch reset",
                "writing optimization reset audit log",
            ],
        )
        inserted_rows = supabase_admin.table.return_value.insert.call_args.args[0]
        self.assertEqual(inserted_rows[0]["event_type"], "batch_reset_superseded")
        self.assertEqual(inserted_rows[0]["payload_json"]["reason"], "Corrected pickup inputs")


class OptimizationRerunRuleTests(unittest.TestCase):
    @patch.object(optimization_service, "supabase_admin")
    def test_latest_run_lookup_excludes_superseded_and_cancelled_runs(self, supabase_admin):
        query = MagicMock()
        supabase_admin.table.return_value = query
        for method_name in ("select", "eq", "neq", "order", "limit"):
            getattr(query, method_name).return_value = query
        query.execute.return_value = SimpleNamespace(data=[])

        result = optimization_service.get_latest_optimization_run_for_service_date(
            "2026-07-28"
        )

        self.assertIsNone(result)
        query.neq.assert_any_call("run_status", "superseded")
        query.neq.assert_any_call("run_status", "cancelled")

    @patch.object(optimization_service, "_get_run")
    def test_completed_run_requires_cluster_adjustment_before_rerun(self, get_run):
        get_run.return_value = {
            "run_id": "RUN-1",
            "status": "success",
            "clusters": [{"cluster_id": "cluster-1"}],
        }

        with self.assertRaises(HTTPException) as raised:
            optimization_service.optimize_run("RUN-1")

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("Adjust a cluster", raised.exception.detail)

    @patch.object(optimization_service, "_get_run")
    def test_clusters_cannot_be_generated_twice_for_same_run(self, get_run):
        get_run.return_value = {
            "run_id": "RUN-1",
            "status": "clustered",
            "clusters": [{"cluster_id": "cluster-1"}],
        }

        with self.assertRaises(HTTPException) as raised:
            optimization_service.generate_clusters_for_run("RUN-1")

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("already been generated", raised.exception.detail)

    @patch.object(optimization_service, "get_optimization_run")
    @patch.object(optimization_service, "_insert_audit_log")
    @patch.object(optimization_service, "_update_run_status")
    @patch.object(optimization_service, "queue_run_task", return_value=True)
    @patch.object(optimization_service, "_get_run")
    def test_adjusted_cluster_run_can_be_optimized_again(
        self,
        get_run,
        queue_run_task,
        update_run_status,
        insert_audit_log,
        get_optimization_run,
    ):
        run = {
            "db_run_id": "run-1",
            "run_id": "RUN-1",
            "run_code": "RUN-1",
            "status": "partial_success",
            "queued_task": "route-opt-v3:optimize",
            "clusters": [{"cluster_id": "cluster-1", "cluster_status": "adjusted"}],
            "total_clusters": 1,
        }
        get_run.return_value = run
        get_optimization_run.return_value = {**run, "status": "optimizing"}

        result = optimization_service.optimize_run("RUN-1")

        queue_run_task.assert_called_once_with(run, "optimize", "optimizing")
        update_run_status.assert_called_once()
        insert_audit_log.assert_called_once()
        self.assertEqual(result["status"], "optimizing")


if __name__ == "__main__":
    unittest.main()

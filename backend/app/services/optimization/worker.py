from __future__ import annotations

import os
import time
import traceback
from uuid import uuid4

from app.core.supabase_client import supabase_admin
from app.services.optimization.common import _fetch_all_rows, _insert_audit_log, _now, _set_run_failed
from app.services.optimization.constants import (
    OPTIMIZATION_ALGORITHM_VERSION,
    OPTIMIZATION_QUEUE_NAMESPACE,
    WORKER_POLL_INTERVAL_SECONDS,
)

WORKER_ID = f"{os.getenv('HOSTNAME', 'optimization-worker')}:{uuid4()}"


def _encode_task_name(task_name: str) -> str:
    return f"{OPTIMIZATION_QUEUE_NAMESPACE}:{task_name}"


def _decode_task_name(queued_task: str | None) -> str | None:
    current_tasks = {
        _encode_task_name("clusters"): "clusters",
        _encode_task_name("optimize"): "optimize",
    }
    legacy_tasks = {
        "clusters": "clusters",
        "optimize": "optimize",
        "route-opt-v2:clusters": "clusters",
        "route-opt-v2:optimize": "optimize",
    }
    # The current worker may finish an older task that was already queued
    # during deployment. New tasks use v3, so v2 workers cannot claim them.
    return current_tasks.get(queued_task) or legacy_tasks.get(queued_task)


def _fetch_pending_queue_rows():
    rows = _fetch_all_rows(
        "optimization_runs",
        "id,run_code,run_status,queued_task,worker_started_at,worker_heartbeat_at,service_date,created_at",
        order_by="created_at",
    )
    return [row for row in rows if row.get("queued_task")]


def queue_run_task(run: dict, task_name: str, target_status: str):
    encoded_task_name = _encode_task_name(task_name)
    queued_task = run.get("queued_task")
    if queued_task == encoded_task_name:
        return False

    (
        supabase_admin.table("optimization_runs")
        .update(
            {
                "run_status": target_status,
                "queued_task": encoded_task_name,
                "worker_started_at": None,
                "worker_heartbeat_at": None,
            }
        )
        .eq("id", run["db_run_id"])
        .execute()
    )
    run["status"] = target_status
    run["queued_task"] = encoded_task_name
    run["worker_started_at"] = None
    run["worker_heartbeat_at"] = None
    return True


def clear_run_task(db_run_id: str):
    (
        supabase_admin.table("optimization_runs")
        .update(
            {
                "queued_task": None,
                "worker_started_at": None,
                "worker_heartbeat_at": None,
            }
        )
        .eq("id", db_run_id)
        .execute()
    )


def _claim_run_task(run_record: dict):
    heartbeat = _now().isoformat()
    response = (
        supabase_admin.rpc(
            "claim_optimization_run_task",
            {
                "p_run_id": run_record["id"],
                "p_worker_id": WORKER_ID,
                "p_heartbeat_at": heartbeat,
            },
        )
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else None


def run_queued_optimization_jobs_once(load_run, generate_clusters_sync, optimize_run_sync):
    pending_rows = _fetch_pending_queue_rows()
    if not pending_rows:
        return False

    for row in pending_rows:
        run_id = row.get("run_code")
        queued_task = row.get("queued_task")
        task_name = _decode_task_name(queued_task)
        if not run_id or not task_name:
            continue

        claimed_row = _claim_run_task(row)
        if not claimed_row:
            continue
        try:
            _insert_audit_log(
                row["id"],
                "optimization_task_claimed",
                f"Task {task_name} claimed by current optimization worker",
                {
                    "worker_id": WORKER_ID,
                    "algorithm_version": OPTIMIZATION_ALGORITHM_VERSION,
                    "queue_namespace": OPTIMIZATION_QUEUE_NAMESPACE,
                    "queued_task": queued_task,
                },
            )
            if task_name == "clusters":
                generate_clusters_sync(run_id)
            else:
                optimize_run_sync(run_id)
            clear_run_task(row["id"])
        except Exception as exc:  # pragma: no cover - runtime protection
            detail = str(exc) or exc.__class__.__name__
            try:
                run = load_run(run_id)
            except Exception:
                run = None
            if run:
                _set_run_failed(run, detail)
            else:
                _insert_audit_log(row["id"], "optimization_failed", f"Run {run_id} failed", {"detail": detail})
            clear_run_task(row["id"])
            print(f"[optimization-worker] task failed for {run_id}: {detail}")
            traceback.print_exc()
        return True

    return False


def run_optimization_worker_loop(load_run, generate_clusters_sync, optimize_run_sync, poll_interval: int = WORKER_POLL_INTERVAL_SECONDS):
    while True:
        try:
            processed = run_queued_optimization_jobs_once(load_run, generate_clusters_sync, optimize_run_sync)
            if not processed:
                time.sleep(poll_interval)
        except Exception as exc:  # pragma: no cover - runtime protection
            print(f"[optimization-worker] loop error: {exc}")
            traceback.print_exc()
            time.sleep(poll_interval)

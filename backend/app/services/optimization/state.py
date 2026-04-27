_OPTIMIZATION_STATUS = {
    "batch_window_minutes": 30,
    "next_run_at": "2026-04-15T10:30:00Z",
    "run_status": "idle",
    "pending_jobs": 0,
    "optimization_running": False,
}

_RUNS: dict[str, dict] = {}
_ROUTES: dict[str, dict] = {}
ACTIVE_RUN_STATUSES = {
    "queued",
    "clustering",
    "clustered",
    "optimizing",
    "running",
    "partial_success",
}


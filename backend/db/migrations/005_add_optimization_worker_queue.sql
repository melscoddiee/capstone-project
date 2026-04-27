alter table optimization_runs
    add column if not exists queued_task text,
    add column if not exists worker_started_at timestamptz,
    add column if not exists worker_heartbeat_at timestamptz;

create index if not exists idx_optimization_runs_queued_task
    on optimization_runs(queued_task, created_at);

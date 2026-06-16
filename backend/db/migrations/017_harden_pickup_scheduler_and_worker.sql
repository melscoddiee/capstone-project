create table if not exists public.app_job_locks (
    lock_key text primary key,
    locked_until timestamptz not null,
    locked_by text,
    updated_at timestamptz not null default now()
);

create or replace function public.try_acquire_app_job_lock(
    p_lock_key text,
    p_ttl_seconds integer default 300,
    p_locked_by text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    acquired boolean;
begin
    insert into public.app_job_locks (lock_key, locked_until, locked_by, updated_at)
    values (
        p_lock_key,
        now() + make_interval(secs => greatest(coalesce(p_ttl_seconds, 300), 30)),
        p_locked_by,
        now()
    )
    on conflict (lock_key) do update
        set locked_until = excluded.locked_until,
            locked_by = excluded.locked_by,
            updated_at = now()
        where public.app_job_locks.locked_until <= now()
    returning true into acquired;

    return coalesce(acquired, false);
end;
$$;

create or replace function public.release_app_job_lock(
    p_lock_key text,
    p_locked_by text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    released boolean;
begin
    update public.app_job_locks
    set locked_until = now(),
        updated_at = now()
    where lock_key = p_lock_key
      and (p_locked_by is null or locked_by = p_locked_by)
    returning true into released;

    return coalesce(released, false);
end;
$$;

create unique index if not exists pickup_jobs_scheduled_node_service_date_uidx
    on public.pickup_jobs (pickup_node_id, service_date)
    where source_type = 'scheduled';

create table if not exists public.pickup_generation_audit_logs (
    id uuid primary key default gen_random_uuid(),
    service_date date not null,
    action text not null,
    actor text,
    reason text,
    payload_json jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists pickup_generation_audit_logs_service_date_idx
    on public.pickup_generation_audit_logs (service_date, created_at desc);

create or replace function public.claim_optimization_run_task(
    p_run_id uuid,
    p_worker_id text default null,
    p_heartbeat_at timestamptz default now()
)
returns table (
    id uuid,
    run_code text,
    run_status text,
    queued_task text,
    worker_started_at timestamptz,
    worker_heartbeat_at timestamptz,
    service_date date,
    created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
    update public.optimization_runs
    set worker_started_at = coalesce(p_heartbeat_at, now()),
        worker_heartbeat_at = coalesce(p_heartbeat_at, now())
    where id = p_run_id
      and queued_task is not null
      and worker_started_at is null
    returning id, run_code, run_status, queued_task, worker_started_at, worker_heartbeat_at, service_date, created_at
$$;

revoke all on function public.try_acquire_app_job_lock(text, integer, text) from public;
revoke all on function public.release_app_job_lock(text, text) from public;
revoke all on function public.claim_optimization_run_task(uuid, text, timestamptz) from public;

grant execute on function public.try_acquire_app_job_lock(text, integer, text) to service_role;
grant execute on function public.release_app_job_lock(text, text) to service_role;
grant execute on function public.claim_optimization_run_task(uuid, text, timestamptz) to service_role;

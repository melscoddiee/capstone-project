-- Layer 2: accountability log for driver assignment decisions.
-- Records what the system recommended vs. what the operator actually chose,
-- so overrides can be reviewed and (later) evaluated against route outcomes.
-- Writes happen through the backend service role; RLS stays closed by default.

create table if not exists public.driver_assignment_decisions (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null references public.routes(id) on delete cascade,
    route_code text,
    service_date date,

    chosen_driver_id uuid references public.drivers(id) on delete set null,
    chosen_driver_code text,
    chosen_score integer,
    chosen_rank integer,
    chosen_availability text,
    chosen_active_route_count integer not null default 0,
    chosen_today_route_count integer not null default 0,

    recommended_driver_id uuid references public.drivers(id) on delete set null,
    recommended_driver_code text,
    recommended_score integer,

    is_override boolean not null default false,
    score_delta integer,
    override_reason text,

    assigned_by uuid references public.profiles(id) on delete set null,
    created_at timestamptz not null default now()
);

create index if not exists driver_assignment_decisions_route_idx
    on public.driver_assignment_decisions (route_id, created_at desc);

create index if not exists driver_assignment_decisions_created_at_idx
    on public.driver_assignment_decisions (created_at desc);

create index if not exists driver_assignment_decisions_override_idx
    on public.driver_assignment_decisions (is_override, created_at desc);

alter table public.driver_assignment_decisions enable row level security;

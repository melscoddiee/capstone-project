-- Driver unavailability / leave (date-scoped, operational — NOT the master
-- active/inactive flag). A driver stays "active" as an employee but is treated
-- as unavailable for the specific dates recorded here. Written via the backend
-- service role; RLS stays closed by default.

create table if not exists public.driver_unavailability (
    id uuid primary key default gen_random_uuid(),
    driver_id uuid not null references public.drivers(id) on delete cascade,
    unavailable_date date not null,
    reason_type text not null default 'other',
    reason_note text,
    source text not null default 'admin',
    status text not null default 'active',
    released_route_ids jsonb not null default '[]'::jsonb,
    created_by uuid references public.profiles(id) on delete set null,
    created_at timestamptz not null default now()
);

-- One active leave per driver per date (a cancelled row does not block re-adding).
create unique index if not exists driver_unavailability_active_unique_idx
    on public.driver_unavailability (driver_id, unavailable_date)
    where status = 'active';

create index if not exists driver_unavailability_date_idx
    on public.driver_unavailability (unavailable_date, status);

alter table public.driver_unavailability enable row level security;

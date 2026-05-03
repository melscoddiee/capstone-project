alter table routes
    add column if not exists route_geometry_json jsonb,
    add column if not exists route_geometry_source text,
    add column if not exists route_navigation_url text;

create table if not exists driver_locations (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null references routes(id) on delete cascade,
    driver_id uuid not null references drivers(id) on delete cascade,
    latitude double precision not null,
    longitude double precision not null,
    heading double precision,
    speed_kph double precision,
    source text not null default 'driver_device',
    recorded_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (route_id, driver_id)
);

create index if not exists idx_driver_locations_route_id on driver_locations(route_id);
create index if not exists idx_driver_locations_driver_id on driver_locations(driver_id);
create index if not exists idx_driver_locations_recorded_at on driver_locations(recorded_at desc);

alter table driver_locations enable row level security;

do $$
begin
    if not exists (
        select 1
        from pg_policies
        where schemaname = 'public'
          and tablename = 'driver_locations'
          and policyname = 'Operations can read driver locations'
    ) then
        create policy "Operations can read driver locations"
        on driver_locations
        for select
        to authenticated
        using (
            exists (
                select 1
                from profiles
                where profiles.id = auth.uid()
                  and profiles.role in ('admin', 'procurement')
            )
        );
    end if;
end $$;

alter publication supabase_realtime add table driver_locations;

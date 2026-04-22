create extension if not exists pgcrypto;

create table if not exists depots (
    id uuid primary key default gen_random_uuid(),
    depot_code text not null unique,
    name text not null,
    address text not null,
    latitude double precision not null,
    longitude double precision not null,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists vehicles (
    id uuid primary key default gen_random_uuid(),
    vehicle_code text not null unique,
    legacy_vehicle_id text,
    vehicle_type text not null,
    capacity_bag integer not null,
    plate_number text,
    depot_id uuid references depots(id) on delete set null,
    status text not null default 'available',
    fuel_type text,
    fuel_efficiency_kmpl numeric(10,2),
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists drivers (
    id uuid primary key default gen_random_uuid(),
    driver_code text not null unique,
    profile_id uuid references profiles(id) on delete set null,
    full_name text not null,
    phone text,
    status text not null default 'active',
    default_vehicle_id uuid references vehicles(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists pickup_nodes (
    id uuid primary key default gen_random_uuid(),
    node_code text not null unique,
    legacy_node_id text,
    node_name text not null,
    address text not null,
    village text,
    district text,
    city_regency text,
    service_area text,
    latitude double precision not null,
    longitude double precision not null,
    container_count integer,
    container_size_type text,
    capacity_equivalent_m integer,
    service_type text,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists pickup_node_schedules (
    id uuid primary key default gen_random_uuid(),
    pickup_node_id uuid not null references pickup_nodes(id) on delete cascade,
    pickup_day text not null,
    frequency_per_week integer not null default 1,
    effective_start_date date,
    effective_end_date date,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists pickup_jobs (
    id uuid primary key default gen_random_uuid(),
    job_code text not null unique,
    pickup_node_id uuid not null references pickup_nodes(id) on delete restrict,
    service_date date not null,
    source_type text not null default 'scheduled',
    request_status text not null default 'draft',
    optimization_status text not null default 'waiting',
    priority text not null default 'normal',
    estimated_bag_count integer not null default 0,
    notes text,
    locked_by_run_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists optimization_runs (
    id uuid primary key default gen_random_uuid(),
    run_code text not null unique,
    trigger_type text not null,
    run_status text not null default 'queued',
    batch_window_start timestamptz,
    batch_window_end timestamptz,
    service_date date not null,
    total_jobs integer not null default 0,
    total_clusters integer not null default 0,
    total_routes integer not null default 0,
    started_at timestamptz,
    finished_at timestamptz,
    triggered_by text,
    config_snapshot_json jsonb,
    error_summary text,
    created_at timestamptz not null default now()
);

alter table pickup_jobs
    add constraint pickup_jobs_locked_by_run_fk
    foreign key (locked_by_run_id) references optimization_runs(id) on delete set null;

create table if not exists optimization_run_jobs (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    pickup_job_id uuid not null references pickup_jobs(id) on delete cascade,
    created_at timestamptz not null default now(),
    unique (optimization_run_id, pickup_job_id)
);

create table if not exists clusters (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    cluster_code text not null unique,
    area_label text,
    vehicle_id uuid references vehicles(id) on delete set null,
    centroid_lat double precision,
    centroid_lng double precision,
    total_jobs integer not null default 0,
    total_bag_count integer not null default 0,
    estimated_capacity_usage numeric(10,2),
    cluster_status text not null default 'draft',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists cluster_jobs (
    id uuid primary key default gen_random_uuid(),
    cluster_id uuid not null references clusters(id) on delete cascade,
    pickup_job_id uuid not null references pickup_jobs(id) on delete cascade,
    stop_sequence_before_ga integer,
    stop_sequence_after_ga integer,
    created_at timestamptz not null default now(),
    unique (cluster_id, pickup_job_id)
);

create table if not exists routes (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    cluster_id uuid references clusters(id) on delete set null,
    route_code text not null unique,
    depot_id uuid references depots(id) on delete set null,
    vehicle_id uuid references vehicles(id) on delete set null,
    driver_id uuid references drivers(id) on delete set null,
    route_status text not null default 'optimized',
    total_distance_km numeric(10,2),
    estimated_duration_min integer,
    estimated_fuel_l numeric(10,2),
    optimized_at timestamptz,
    dispatched_at timestamptz,
    confirmed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists route_stops (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null references routes(id) on delete cascade,
    pickup_job_id uuid not null references pickup_jobs(id) on delete cascade,
    stop_order integer not null,
    arrival_eta timestamptz,
    distance_from_prev_km numeric(10,2),
    travel_time_from_prev_min integer,
    stop_status text not null default 'pending',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (route_id, stop_order)
);

create table if not exists driver_confirmations (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null references routes(id) on delete cascade,
    driver_id uuid not null references drivers(id) on delete cascade,
    confirmation_status text not null default 'pending',
    confirmed_at timestamptz,
    rejection_reason text,
    created_at timestamptz not null default now()
);

create table if not exists route_executions (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null unique references routes(id) on delete cascade,
    execution_status text not null default 'pending',
    started_at timestamptz,
    finished_at timestamptz,
    actual_distance_km numeric(10,2),
    actual_duration_min integer,
    actual_fuel_l numeric(10,2),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists stop_executions (
    id uuid primary key default gen_random_uuid(),
    route_stop_id uuid not null references route_stops(id) on delete cascade,
    arrival_at timestamptz,
    pickup_completed_at timestamptz,
    actual_bag_count integer,
    issue_note text,
    photo_url text,
    gps_lat double precision,
    gps_lng double precision,
    execution_status text not null default 'pending',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists issues (
    id uuid primary key default gen_random_uuid(),
    route_id uuid references routes(id) on delete set null,
    pickup_job_id uuid references pickup_jobs(id) on delete set null,
    issue_type text not null,
    severity text not null,
    note text not null,
    reported_by text,
    reported_at timestamptz not null default now()
);

create table if not exists optimization_audit_logs (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    event_type text not null,
    message text not null,
    payload_json jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_pickup_jobs_service_date on pickup_jobs(service_date);
create index if not exists idx_pickup_jobs_optimization_status on pickup_jobs(optimization_status);
create index if not exists idx_pickup_nodes_service_area on pickup_nodes(service_area);
create index if not exists idx_routes_route_status on routes(route_status);
create index if not exists idx_clusters_optimization_run_id on clusters(optimization_run_id);

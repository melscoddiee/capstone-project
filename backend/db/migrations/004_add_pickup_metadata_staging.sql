create table if not exists pickup_node_metadata (
    id uuid primary key default gen_random_uuid(),
    pickup_node_id uuid not null unique references pickup_nodes(id) on delete cascade,
    legacy_node_id text not null,
    client_code text,
    subscription_frequency text,
    subscription_start_date date,
    subscription_due_date date,
    derived_subscription_end_date date,
    subscription_package_months integer,
    trayek_1 text,
    trayek_2 text,
    trayek_3 text,
    trayek_4 text,
    trayek_5 text,
    trayek_6 text,
    merah_l integer,
    hijau_l integer,
    merah_m integer,
    hijau_m integer,
    hitam_xl integer,
    bucket_20l integer,
    estimated_bag_count_default integer,
    service_type_source text,
    source_file_name text,
    source_row_number integer,
    raw_master_payload_json jsonb,
    source_last_synced_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists pickup_node_metadata_legacy_node_id_idx
    on pickup_node_metadata (legacy_node_id);

create index if not exists pickup_node_metadata_subscription_dates_idx
    on pickup_node_metadata (subscription_start_date, derived_subscription_end_date);

create table if not exists stg_client_master_data (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid not null default gen_random_uuid(),
    source_file_name text not null,
    source_row_number integer not null,
    client_code text,
    legacy_node_id text,
    customer_name text,
    frequency_per_period text,
    trayek_1 text,
    trayek_2 text,
    trayek_3 text,
    trayek_4 text,
    trayek_5 text,
    trayek_6 text,
    latitude text,
    longitude text,
    start_date_raw text,
    due_date_raw text,
    subscription_package_months_raw text,
    merah_l_raw text,
    hijau_l_raw text,
    merah_m_raw text,
    hijau_m_raw text,
    hitam_xl_raw text,
    bucket_20l_raw text,
    service_raw text,
    raw_payload_json jsonb,
    imported_at timestamptz not null default now()
);

create index if not exists stg_client_master_data_batch_idx
    on stg_client_master_data (import_batch_id);

create index if not exists stg_client_master_data_legacy_node_id_idx
    on stg_client_master_data (legacy_node_id);

create table if not exists stg_client_pickup_schedules (
    id uuid primary key default gen_random_uuid(),
    import_batch_id uuid not null default gen_random_uuid(),
    source_file_name text not null,
    source_row_number integer not null,
    legacy_node_id text,
    node_code text,
    pickup_day_raw text,
    pickup_day_normalized text,
    active_raw text,
    raw_payload_json jsonb,
    imported_at timestamptz not null default now()
);

create index if not exists stg_client_pickup_schedules_batch_idx
    on stg_client_pickup_schedules (import_batch_id);

create index if not exists stg_client_pickup_schedules_legacy_node_id_idx
    on stg_client_pickup_schedules (legacy_node_id);

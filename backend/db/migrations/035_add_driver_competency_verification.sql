-- Driver licence verification and vehicle-specific competency workflow.
--
-- OCR is intentionally advisory: the extracted fields are stored separately
-- from the administrator's final verification decision. Route assignment uses
-- only a valid administrator-reviewed SIM and a current passed competency test.

alter table public.vehicles
    add column if not exists required_sim_class text;

update public.vehicles
set required_sim_class = case lower(coalesce(vehicle_type, ''))
    when 'motor' then 'SIM C'
    when 'truck' then 'SIM B1'
    else 'SIM A'
end
where required_sim_class is null;

alter table public.vehicles
    alter column required_sim_class set default 'SIM A';

comment on column public.vehicles.required_sim_class is
    'Minimum SIM class configured by operations for this company-provided vehicle.';

create table if not exists public.driver_sim_verifications (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null unique references public.profiles(id) on delete cascade,
    sim_document_url text,
    ocr_status text not null default 'pending'
        check (ocr_status in ('pending', 'processing', 'completed', 'failed', 'manual_review')),
    ocr_raw_text text,
    ocr_confidence numeric(5,2),
    sim_number text,
    sim_class text,
    expiry_date date,
    validation_status text not null default 'pending'
        check (validation_status in ('pending', 'valid', 'invalid', 'manual_review')),
    validation_notes text,
    verified_by uuid references public.profiles(id) on delete set null,
    verified_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists driver_sim_verifications_status_idx
    on public.driver_sim_verifications (validation_status, expiry_date);

create table if not exists public.driver_competency_tests (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles(id) on delete cascade,
    driver_id uuid references public.drivers(id) on delete set null,
    vehicle_type text not null,
    status text not null default 'scheduled'
        check (status in (
            'scheduled', 'passed', 'retest_required', 'failed',
            'expired', 'under_review', 'suspended', 'cancelled'
        )),
    scheduled_at timestamptz,
    test_location text,
    assessor_name text,
    assessor_id uuid references public.profiles(id) on delete set null,
    test_date date,
    score numeric(5,2),
    valid_until date,
    notes text,
    evidence_urls jsonb not null default '[]'::jsonb,
    reviewed_by uuid references public.profiles(id) on delete set null,
    reviewed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists driver_competency_tests_profile_vehicle_idx
    on public.driver_competency_tests (profile_id, vehicle_type, created_at desc);

create index if not exists driver_competency_tests_status_validity_idx
    on public.driver_competency_tests (status, valid_until);

alter table public.driver_sim_verifications enable row level security;
alter table public.driver_competency_tests enable row level security;

comment on table public.driver_sim_verifications is
    'Semi-automatic OCR output and the separate final administrator SIM decision.';

comment on table public.driver_competency_tests is
    'Vehicle-specific driving assessments used by approval and route-assignment gates.';

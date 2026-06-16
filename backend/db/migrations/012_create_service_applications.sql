create extension if not exists pgcrypto;

create table if not exists service_applications (
    id uuid primary key default gen_random_uuid(),
    application_code text not null unique,
    status text not null default 'received'
        check (status in ('received', 'auto_approved', 'needs_review', 'rejected')),
    auto_validation_status text not null default 'pending'
        check (auto_validation_status in ('pending', 'passed', 'failed')),
    auto_validation_result_json jsonb,
    customer_profile_id uuid references profiles(id) on delete set null,
    pickup_node_id uuid references pickup_nodes(id) on delete set null,
    pickup_schedule_id uuid references pickup_node_schedules(id) on delete set null,
    payment_status text not null default 'unpaid'
        check (payment_status in ('unpaid', 'pending_confirmation', 'paid', 'waived')),
    subscription_status text not null default 'pending_application'
        check (subscription_status in ('pending_application', 'pending_payment', 'active', 'paused', 'cancelled')),
    activated_at timestamptz,
    payment_provider text,
    payment_channel text,
    payment_invoice_id text,
    payment_checkout_url text,
    payment_reference text,
    payment_external_status text,
    payment_amount_idr integer,
    monthly_amount_idr integer,
    vat_amount_idr integer,
    payment_currency char(3) not null default 'IDR',
    subscription_months integer not null default 6,
    payment_due_at timestamptz,
    paid_at timestamptz,
    payment_webhook_payload_json jsonb,
    payment_metadata_json jsonb,
    payment_breakdown_json jsonb not null default '{}'::jsonb,
    payment_attempt_count integer not null default 0,
    payment_last_error text,
    payment_confirmed_by uuid references profiles(id) on delete set null,
    payment_confirmed_at timestamptz,
    payment_note text,
    customer_name text not null,
    email text not null,
    phone text not null,
    customer_type text not null check (customer_type in ('household', 'business')),
    business_name text,
    address text not null,
    address_note text,
    village text,
    district text,
    city_regency text,
    service_area text,
    latitude double precision not null,
    longitude double precision not null,
    non_organic_package text not null default 'none'
        check (non_organic_package in ('none', 'medium_40l', 'large_120l', 'extra_large_200l', 'already_subscribed', 'other')),
    organic_package text not null default 'none'
        check (organic_package in ('none', 'bucket_1', 'bucket_2', 'bucket_3', 'bucket_4', 'bucket_5', 'other')),
    service_type text not null check (service_type in ('anorganic', 'organic', 'mixed')),
    pickup_day text not null check (pickup_day in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')),
    pickup_day_preferences jsonb not null default '[]'::jsonb,
    frequency_per_week integer not null default 1 check (frequency_per_week between 1 and 7),
    preferred_start_date date,
    referral_code text,
    discovery_source text
        check (discovery_source is null or discovery_source in ('referral', 'instagram', 'facebook', 'truck', 'school_poster', 'website', 'event', 'other')),
    tax_invoice_required boolean not null default false,
    tax_information text,
    interest_reason text,
    additional_note text,
    source_channel text not null default 'customer_portal'
        check (source_channel in ('customer_portal', 'admin_entry', 'legacy_import', 'api_import')),
    raw_payload_json jsonb,
    submitted_at timestamptz not null default now(),
    reviewed_by uuid references profiles(id) on delete set null,
    reviewed_at timestamptz,
    review_note text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (latitude between -90 and 90),
    check (longitude between -180 and 180),
    check (not (latitude = 0 and longitude = 0)),
    check (non_organic_package <> 'none' or organic_package <> 'none'),
    check (customer_type <> 'business' or nullif(trim(coalesce(business_name, '')), '') is not null),
    check (tax_invoice_required = false or nullif(trim(coalesce(tax_information, '')), '') is not null),
    check (payment_provider is null or payment_provider in ('manual', 'midtrans', 'xendit', 'stripe', 'other')),
    check (payment_amount_idr is null or payment_amount_idr >= 0),
    check (monthly_amount_idr is null or monthly_amount_idr >= 0),
    check (vat_amount_idr is null or vat_amount_idr >= 0),
    check (subscription_months >= 6),
    check (payment_attempt_count >= 0)
);

alter table service_applications
    add column if not exists payment_provider text,
    add column if not exists payment_channel text,
    add column if not exists payment_invoice_id text,
    add column if not exists payment_checkout_url text,
    add column if not exists payment_reference text,
    add column if not exists payment_external_status text,
    add column if not exists payment_amount_idr integer,
    add column if not exists monthly_amount_idr integer,
    add column if not exists vat_amount_idr integer,
    add column if not exists payment_currency char(3) not null default 'IDR',
    add column if not exists subscription_months integer not null default 6,
    add column if not exists payment_due_at timestamptz,
    add column if not exists paid_at timestamptz,
    add column if not exists payment_webhook_payload_json jsonb,
    add column if not exists payment_metadata_json jsonb,
    add column if not exists payment_breakdown_json jsonb not null default '{}'::jsonb,
    add column if not exists payment_attempt_count integer not null default 0,
    add column if not exists payment_last_error text,
    add column if not exists pickup_day_preferences jsonb not null default '[]'::jsonb,
    add column if not exists source_channel text not null default 'customer_portal';

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_service_type_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_service_type_check
            check (service_type in ('anorganic', 'organic', 'mixed'));
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_pickup_day_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_pickup_day_check
            check (pickup_day in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'));
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_frequency_per_week_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_frequency_per_week_check
            check (frequency_per_week between 1 and 7);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_pickup_day_preferences_array_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_pickup_day_preferences_array_check
            check (jsonb_typeof(pickup_day_preferences) = 'array');
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_coordinates_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_coordinates_check
            check (
                latitude between -90 and 90
                and longitude between -180 and 180
                and not (latitude = 0 and longitude = 0)
            );
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_package_required_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_package_required_check
            check (non_organic_package <> 'none' or organic_package <> 'none');
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_business_name_required_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_business_name_required_check
            check (customer_type <> 'business' or nullif(trim(coalesce(business_name, '')), '') is not null);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_tax_information_required_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_tax_information_required_check
            check (tax_invoice_required = false or nullif(trim(coalesce(tax_information, '')), '') is not null);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_payment_provider_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_payment_provider_check
            check (payment_provider is null or payment_provider in ('manual', 'midtrans', 'xendit', 'stripe', 'other'));
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_payment_amount_idr_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_payment_amount_idr_check
            check (payment_amount_idr is null or payment_amount_idr >= 0);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_monthly_amount_idr_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_monthly_amount_idr_check
            check (monthly_amount_idr is null or monthly_amount_idr >= 0);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_vat_amount_idr_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_vat_amount_idr_check
            check (vat_amount_idr is null or vat_amount_idr >= 0);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_subscription_months_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_subscription_months_check
            check (subscription_months >= 6);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_payment_breakdown_json_object_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_payment_breakdown_json_object_check
            check (jsonb_typeof(payment_breakdown_json) = 'object');
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_payment_attempt_count_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_payment_attempt_count_check
            check (payment_attempt_count >= 0);
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_source_channel_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_source_channel_check
            check (source_channel in ('customer_portal', 'admin_entry', 'legacy_import', 'api_import'));
    end if;
end $$;

create index if not exists service_applications_status_idx
    on service_applications (status, submitted_at desc);

create index if not exists service_applications_contact_idx
    on service_applications (email, phone);

create index if not exists service_applications_customer_profile_idx
    on service_applications (customer_profile_id, submitted_at desc);

create index if not exists service_applications_pickup_node_idx
    on service_applications (pickup_node_id);

create unique index if not exists service_applications_payment_invoice_uidx
    on service_applications (payment_provider, payment_invoice_id)
    where payment_provider is not null and payment_invoice_id is not null;

create index if not exists service_applications_payment_status_idx
    on service_applications (payment_status, subscription_status, submitted_at desc);

create table if not exists service_application_payment_events (
    id uuid primary key default gen_random_uuid(),
    service_application_id uuid not null references service_applications(id) on delete cascade,
    provider text not null check (provider in ('manual', 'midtrans', 'xendit', 'stripe', 'other')),
    event_type text not null,
    external_event_id text,
    payment_invoice_id text,
    payment_reference text,
    external_status text,
    amount_idr integer check (amount_idr is null or amount_idr >= 0),
    currency char(3) not null default 'IDR',
    payload_json jsonb not null default '{}'::jsonb,
    processing_status text not null default 'received'
        check (processing_status in ('received', 'processed', 'ignored', 'failed')),
    processing_error text,
    received_at timestamptz not null default now(),
    processed_at timestamptz,
    created_at timestamptz not null default now()
);

create unique index if not exists service_application_payment_events_external_uidx
    on service_application_payment_events (provider, external_event_id)
    where external_event_id is not null;

create index if not exists service_application_payment_events_application_idx
    on service_application_payment_events (service_application_id, received_at desc);

alter table service_application_payment_events enable row level security;

alter table service_applications enable row level security;

create or replace function public.set_service_applications_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists set_service_applications_updated_at on public.service_applications;
create trigger set_service_applications_updated_at
before update on public.service_applications
for each row
execute function public.set_service_applications_updated_at();

create or replace function public.current_user_has_service_application_review_access()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and status = 'approved'
      and role in ('super_admin', 'admin_operational')
  )
$$;

revoke all on function public.current_user_has_service_application_review_access() from public;
grant execute on function public.current_user_has_service_application_review_access() to authenticated;

create or replace function public.prevent_service_application_client_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text := coalesce(auth.role(), '');
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or caller_role = 'service_role'
     or public.current_user_has_service_application_review_access() then
    return new;
  end if;

  raise exception 'Service application changes must be processed through the backend.';
end;
$$;

drop trigger if exists prevent_service_application_client_update on public.service_applications;
create trigger prevent_service_application_client_update
before update on public.service_applications
for each row
execute function public.prevent_service_application_client_update();

drop policy if exists "Service applications are readable by owner" on public.service_applications;
create policy "Service applications are readable by owner"
on public.service_applications
for select
to authenticated
using (
    customer_profile_id = auth.uid()
    or public.current_user_has_service_application_review_access()
);

drop policy if exists "Customers can insert own service applications" on public.service_applications;
create policy "Customers can insert own service applications"
on public.service_applications
for insert
to authenticated
with check (
    customer_profile_id = auth.uid()
    and status = 'received'
    and auto_validation_status = 'pending'
    and pickup_node_id is null
    and pickup_schedule_id is null
    and payment_status = 'unpaid'
    and subscription_status = 'pending_application'
    and activated_at is null
    and payment_confirmed_by is null
    and payment_confirmed_at is null
    and reviewed_by is null
    and reviewed_at is null
);

drop policy if exists "Service applications are reviewed by operations" on public.service_applications;
create policy "Service applications are reviewed by operations"
on public.service_applications
for update
to authenticated
using (public.current_user_has_service_application_review_access())
with check (public.current_user_has_service_application_review_access());

drop policy if exists "Payment events are readable by operations" on public.service_application_payment_events;
create policy "Payment events are readable by operations"
on public.service_application_payment_events
for select
to authenticated
using (public.current_user_has_service_application_review_access());

-- Make vendor qualification transitions auditable, concurrency-safe, and
-- reproducible from an immutable submission snapshot.

begin;

alter table public.vendors
    add column if not exists revision_updated_at timestamptz,
    add column if not exists submission_snapshot_json jsonb,
    add column if not exists pre_compliance_qualification_status varchar(40),
    add column if not exists pre_compliance_operational_status varchar(40),
    add column if not exists workflow_version integer not null default 1;

create table if not exists public.vendor_review_logs (
    id uuid primary key default gen_random_uuid(),
    vendor_id varchar(36) not null,
    entity_type varchar(30) not null,
    entity_id varchar(64) not null,
    action varchar(30) not null,
    from_status varchar(30),
    to_status varchar(30),
    reviewer_id varchar(36),
    actor_role varchar(40),
    review_note text,
    reject_reason text,
    evidence_status varchar(30),
    snapshot_json jsonb,
    created_at timestamptz not null default now()
);

alter table public.vendor_review_logs
    add column if not exists actor_role varchar(40),
    add column if not exists snapshot_json jsonb;

-- Audit entries can contain reviewer notes and a submission snapshot. Browser
-- clients may only read them when the signed-in profile has review access.
-- There are intentionally no client INSERT/UPDATE/DELETE policies: audit rows
-- are written only by the backend's trusted database connection.
alter table public.vendor_review_logs enable row level security;

drop policy if exists "Reviewers can read vendor review logs"
    on public.vendor_review_logs;
create policy "Reviewers can read vendor review logs"
on public.vendor_review_logs
for select
to authenticated
using (public.current_user_has_document_review_access());

revoke all on table public.vendor_review_logs from anon;
revoke insert, update, delete, truncate, references, trigger
    on table public.vendor_review_logs from authenticated;
grant select on table public.vendor_review_logs to authenticated;

create index if not exists ix_vendor_review_logs_vendor_id
    on public.vendor_review_logs (vendor_id);
create index if not exists ix_vendor_review_logs_entity_id
    on public.vendor_review_logs (entity_id);
create index if not exists ix_vendor_review_logs_action
    on public.vendor_review_logs (action);
create index if not exists ix_vendor_review_logs_created_at
    on public.vendor_review_logs (created_at desc);

create or replace function public.prevent_vendor_review_log_mutation()
returns trigger
language plpgsql
as $$
begin
    raise exception 'vendor_review_logs is append-only';
end;
$$;

-- Do not drop/recreate the trigger on reruns. The trigger keeps referring to
-- the replaced function above, so this remains idempotent without briefly
-- removing append-only protection.
do $$
begin
    if not exists (
        select 1
        from pg_trigger
        where tgrelid = 'public.vendor_review_logs'::regclass
          and tgname = 'vendor_review_logs_append_only'
          and not tgisinternal
    ) then
        create trigger vendor_review_logs_append_only
        before update or delete on public.vendor_review_logs
        for each row execute function public.prevent_vendor_review_log_mutation();
    end if;
end;
$$;

comment on column public.vendors.workflow_version is
    'Optimistic-lock version incremented on each vendor workflow mutation.';
comment on column public.vendors.submission_snapshot_json is
    'Immutable profile and document snapshot captured at the latest explicit submission.';
comment on table public.vendor_review_logs is
    'Append-only audit trail for vendor profile, document, submission, qualification, and selection events.';

commit;

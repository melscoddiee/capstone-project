-- Harden browser access to account profiles and identity documents.
-- Apply this in Supabase before deploying the frontend changes that rely on signed URLs.

create or replace function public.resolve_login_email(identifier text)
returns text
language sql
security definer
set search_path = public
as $$
  select email
  from public.profiles
  where lower(username) = lower(trim(identifier))
     or lower(email) = lower(trim(identifier))
  order by created_at desc nulls last
  limit 1
$$;

revoke all on function public.resolve_login_email(text) from public;
grant execute on function public.resolve_login_email(text) to anon, authenticated;

create or replace function public.is_profile_username_available(
  candidate_username text,
  current_profile_id uuid default null
)
returns boolean
language sql
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from public.profiles
    where lower(username) = lower(trim(candidate_username))
      and (
        current_profile_id is null
        or id <> current_profile_id
      )
  )
$$;

revoke all on function public.is_profile_username_available(text, uuid) from public;
grant execute on function public.is_profile_username_available(text, uuid) to authenticated;

alter table public.profiles enable row level security;

drop policy if exists "Profiles are readable by owner" on public.profiles;
create policy "Profiles are readable by owner"
on public.profiles
for select
to authenticated
using (id = auth.uid());

drop policy if exists "Profiles can be inserted by owner as draft" on public.profiles;
create policy "Profiles can be inserted by owner as draft"
on public.profiles
for insert
to authenticated
with check (
  id = auth.uid()
  and (
    (
      role is null
      and requested_role in ('driver', 'vendor')
      and status = 'draft'
    )
    or (
      role = 'customer'
      and requested_role = 'customer'
      and status = 'approved'
    )
  )
  and reviewed_by is null
  and reviewed_at is null
  and review_note is null
);

drop policy if exists "Profiles can be updated by owner" on public.profiles;
create policy "Profiles can be updated by owner"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create or replace function public.prevent_profile_client_protected_field_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid := auth.uid();
  caller_role text := coalesce(auth.role(), '');
begin
  if caller_role = 'service_role' then
    return new;
  end if;

  if actor_id is null or old.id is distinct from actor_id or new.id is distinct from old.id then
    raise exception 'Profile can only be updated by its owner.';
  end if;

  if new.role is distinct from old.role
     or new.requested_role is distinct from old.requested_role
     or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at
     or new.review_note is distinct from old.review_note then
    raise exception 'Protected profile review fields must be changed through the backend.';
  end if;

  if new.status is distinct from old.status and new.status not in ('draft', 'submitted') then
    raise exception 'Profile status changes must be reviewed through the backend.';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_profile_client_protected_field_update on public.profiles;
create trigger prevent_profile_client_protected_field_update
before update on public.profiles
for each row
execute function public.prevent_profile_client_protected_field_update();

create or replace function public.current_user_has_document_review_access()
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
      and role in (
        'super_admin',
        'admin_operational',
        'procurement_staff'
      )
  )
$$;

create or replace function public.current_user_owns_vendor_document(object_name text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.vendors
    where user_id = auth.uid()::text
      and object_name like ('vendor-documents/' || id::text || '/%')
  )
$$;

revoke all on function public.current_user_has_document_review_access() from public;
revoke all on function public.current_user_owns_vendor_document(text) from public;
grant execute on function public.current_user_has_document_review_access() to authenticated;
grant execute on function public.current_user_owns_vendor_document(text) to authenticated;

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do update set public = false;

-- Supabase owns and manages RLS on storage.objects. Do not ALTER this table
-- from project SQL Editor; just define the bucket policies below.

drop policy if exists "Authenticated users can read documents" on storage.objects;
create policy "Authenticated users can read documents"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'documents'
  and (
    public.current_user_has_document_review_access()
    or name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
    or name like 'driver-route-evidence/%'
  )
);

drop policy if exists "Authenticated users can upload documents" on storage.objects;
create policy "Authenticated users can upload documents"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'documents'
  and (
    name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
    or name like 'driver-route-evidence/%'
  )
);

drop policy if exists "Authenticated users can update documents" on storage.objects;
create policy "Authenticated users can update documents"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'documents'
  and (
    public.current_user_has_document_review_access()
    or name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
    or name like 'driver-route-evidence/%'
  )
)
with check (
  bucket_id = 'documents'
  and (
    public.current_user_has_document_review_access()
    or name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
    or name like 'driver-route-evidence/%'
  )
);

drop policy if exists "Authenticated users can delete documents" on storage.objects;
create policy "Authenticated users can delete documents"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'documents'
  and (
    public.current_user_has_document_review_access()
    or name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
  )
);

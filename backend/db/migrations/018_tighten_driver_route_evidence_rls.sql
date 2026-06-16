create or replace function public.current_user_owns_driver_route_evidence(object_name text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.routes r
    join public.drivers d on d.id = r.driver_id
    where d.profile_id = auth.uid()
      and split_part(object_name, '/', 1) = 'driver-route-evidence'
      and split_part(object_name, '/', 2) = r.id::text
  )
$$;

revoke all on function public.current_user_owns_driver_route_evidence(text) from public;
grant execute on function public.current_user_owns_driver_route_evidence(text) to authenticated;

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
    or public.current_user_owns_driver_route_evidence(name)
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
    or public.current_user_owns_driver_route_evidence(name)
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
    or public.current_user_owns_driver_route_evidence(name)
  )
)
with check (
  bucket_id = 'documents'
  and (
    public.current_user_has_document_review_access()
    or name like ('profiles/' || auth.uid()::text || '/%')
    or public.current_user_owns_vendor_document(name)
    or public.current_user_owns_driver_route_evidence(name)
  )
);

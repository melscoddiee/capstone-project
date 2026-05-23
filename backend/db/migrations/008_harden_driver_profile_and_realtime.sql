alter table public.profiles
add column if not exists plate text,
add column if not exists vehicle_type text,
add column if not exists sim_url text,
add column if not exists photo_url text;

drop policy if exists "Operations can read driver locations" on public.driver_locations;

create policy "Operations can read driver locations"
on public.driver_locations
for select
to authenticated
using (
    exists (
        select 1
        from public.profiles
        where profiles.id = auth.uid()
          and coalesce(profiles.role, profiles.requested_role) in (
              'super_admin',
              'admin_operational',
              'procurement_staff'
          )
    )
);

do $$
begin
    begin
        alter publication supabase_realtime add table public.driver_locations;
    exception
        when duplicate_object then
            null;
    end;
end $$;

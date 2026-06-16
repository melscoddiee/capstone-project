alter table public.service_applications
    add column if not exists pickup_day_preferences jsonb not null default '[]'::jsonb;

update public.service_applications
set pickup_day_preferences = jsonb_build_array(pickup_day)
where pickup_day_preferences = '[]'::jsonb
  and pickup_day is not null;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'service_applications_pickup_day_preferences_array_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_pickup_day_preferences_array_check
            check (jsonb_typeof(pickup_day_preferences) = 'array');
    end if;
end $$;

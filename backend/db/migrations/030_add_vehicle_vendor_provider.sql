-- Bridge procurement vendors to operational fleet records.
--
-- This keeps route optimization stable: routes still use vehicles, and vehicles
-- may now identify the vendor that provides the fleet unit.

alter table public.vehicles
    add column if not exists vendor_id uuid references public.vendors(id) on delete set null;

create index if not exists idx_vehicles_vendor_id on public.vehicles(vendor_id);

comment on column public.vehicles.vendor_id is
    'Optional procurement vendor that provides or owns this operational vehicle.';

with provider as (
    select id
    from public.vendors
    where upper(coalesce(company_name, name)) in ('TESTVENDORBALI', 'TESTVENDOR')
       or upper(name) in ('TESTVENDORBALI', 'TESTVENDOR')
       or upper(company_name) in ('TESTVENDORBALI', 'TESTVENDOR')
    order by case
        when upper(coalesce(company_name, name)) = 'TESTVENDORBALI' then 0
        else 1
    end,
    created_at desc
    limit 1
)
update public.vehicles
set vendor_id = provider.id
from provider
where vehicle_code in ('TRK-01', 'TRK-02', 'TRK-03', 'TRK-04', 'TRK-05', 'TRK-06', 'TRK-07');

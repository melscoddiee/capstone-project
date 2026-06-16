alter table public.service_applications
    add column if not exists subscription_months integer not null default 6,
    add column if not exists monthly_amount_idr integer,
    add column if not exists vat_amount_idr integer,
    add column if not exists payment_breakdown_json jsonb not null default '{}'::jsonb;

update public.service_applications
set
    subscription_months = greatest(coalesce(subscription_months, 6), 6),
    monthly_amount_idr = coalesce(monthly_amount_idr, payment_amount_idr),
    vat_amount_idr = coalesce(vat_amount_idr, 0),
    payment_breakdown_json = case
        when payment_breakdown_json = '{}'::jsonb then jsonb_build_object(
            'currency', coalesce(payment_currency, 'IDR'),
            'monthly_amount_idr', coalesce(monthly_amount_idr, payment_amount_idr, 0),
            'subscription_months', greatest(coalesce(subscription_months, 6), 6),
            'subtotal_idr', coalesce(monthly_amount_idr, payment_amount_idr, 0) * greatest(coalesce(subscription_months, 6), 6),
            'vat_rate_percent', 11,
            'vat_amount_idr', coalesce(vat_amount_idr, 0),
            'total_amount_idr', coalesce(payment_amount_idr, 0),
            'payment_mode', coalesce(payment_provider, 'manual')
        )
        else payment_breakdown_json
    end;

do $$
begin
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
        where conname = 'service_applications_payment_breakdown_json_object_check'
          and conrelid = 'public.service_applications'::regclass
    ) then
        alter table public.service_applications
            add constraint service_applications_payment_breakdown_json_object_check
            check (jsonb_typeof(payment_breakdown_json) = 'object');
    end if;
end $$;

alter table public.service_applications
    drop constraint if exists service_applications_payment_provider_check;

alter table public.service_applications
    add constraint service_applications_payment_provider_check
    check (payment_provider is null or payment_provider in ('manual', 'mayar', 'midtrans', 'xendit', 'stripe', 'other'));

alter table public.service_application_payment_events
    drop constraint if exists service_application_payment_events_provider_check;

alter table public.service_application_payment_events
    add constraint service_application_payment_events_provider_check
    check (provider in ('manual', 'mayar', 'midtrans', 'xendit', 'stripe', 'other'));

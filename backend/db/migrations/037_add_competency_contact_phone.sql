-- Give drivers a direct operations contact for scheduled competency tests.

alter table public.driver_competency_tests
    add column if not exists contact_phone text;

comment on column public.driver_competency_tests.contact_phone is
    'Required contact number supplied for new competency schedules so the driver can ask for clarification.';

create extension if not exists pgcrypto;

alter table public.service_application_payment_events
    add column if not exists event_fingerprint text,
    add column if not exists request_body_sha256 text,
    add column if not exists webhook_received_at timestamptz not null default now(),
    add column if not exists webhook_signature_verified boolean not null default false,
    add column if not exists webhook_signature_header text,
    add column if not exists webhook_timestamp timestamptz,
    add column if not exists replay_window_seconds integer,
    add column if not exists updated_at timestamptz not null default now();

update public.service_application_payment_events
set event_fingerprint = encode(
    digest(
        concat_ws(
            ':',
            provider,
            coalesce(external_event_id, ''),
            coalesce(payment_invoice_id, ''),
            coalesce(payment_reference, ''),
            coalesce(event_type, ''),
            coalesce(external_status, ''),
            coalesce(amount_idr::text, ''),
            coalesce(request_body_sha256, id::text)
        ),
        'sha256'
    ),
    'hex'
)
where event_fingerprint is null;

create unique index if not exists service_application_payment_events_fingerprint_uidx
    on public.service_application_payment_events (provider, event_fingerprint)
    where event_fingerprint is not null;

create index if not exists service_application_payment_events_webhook_timestamp_idx
    on public.service_application_payment_events (webhook_timestamp desc)
    where webhook_timestamp is not null;

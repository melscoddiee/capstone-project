-- Separate advisory OCR state from the administrator's manual SIM decision.

alter table public.driver_sim_verifications
    add column if not exists manual_checks jsonb not null default '{
        "document_is_sim": false,
        "number_matches": false,
        "class_matches": false,
        "expiry_matches": false,
        "sim_not_expired": false
    }'::jsonb;

alter table public.driver_sim_verifications
    drop constraint if exists driver_sim_verifications_validation_status_check;

alter table public.driver_sim_verifications
    add constraint driver_sim_verifications_validation_status_check
    check (validation_status in (
        'pending', 'valid', 'invalid', 'revision_needed', 'manual_review'
    ));

update public.driver_sim_verifications
set validation_status = 'pending'
where validation_status = 'manual_review'
  and verified_at is null;

comment on column public.driver_sim_verifications.manual_checks is
    'Administrator confirmations recorded separately from advisory OCR output.';

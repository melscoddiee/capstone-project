-- B4: Send Back flow with bounded revision loop.
--
-- Adds revision tracking columns to vendors so procurement can issue a
-- "send back" decision (separate from "on_hold") that asks the vendor to
-- revise rejected documents and resubmit. The revision_count is capped at
-- 3 in application logic; beyond that the only available decision is a
-- disqualification, preventing infinite review loops.

alter table public.vendors
    add column if not exists revision_count integer not null default 0,
    add column if not exists last_send_back_reason text,
    add column if not exists last_send_back_at timestamptz;

comment on column public.vendors.revision_count is
    'Number of times procurement has sent this vendor back for revision. Capped at 3 in application code.';
comment on column public.vendors.last_send_back_reason is
    'Most recent send-back reason shown to the vendor in their revision flow.';
comment on column public.vendors.last_send_back_at is
    'Timestamp of the most recent send-back decision.';

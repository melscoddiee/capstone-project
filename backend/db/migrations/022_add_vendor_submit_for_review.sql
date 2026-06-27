-- Per-Section Save + Submit for Review flow.
--
-- Adds a submitted_for_review_at timestamp so vendor onboarding can move
-- from draft mode (per-section saves) to a single explicit submission that
-- procurement can react to. Until this column is set, procurement should
-- not treat the vendor as ready for qualification review.

alter table public.vendors
    add column if not exists submitted_for_review_at timestamptz;

comment on column public.vendors.submitted_for_review_at is
    'Timestamp when the vendor explicitly submitted their profile for procurement review. NULL means still in draft.';

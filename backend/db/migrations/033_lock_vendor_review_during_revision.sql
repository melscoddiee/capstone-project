-- A vendor sent back for revision is no longer an active review submission.
-- Keep both account/profile state stores aligned and remove the previous
-- submission timestamp until the vendor explicitly submits again.

begin;

update public.vendors
set submitted_for_review_at = null
where status = 'revision_requested'
  and submitted_for_review_at is not null;

-- Migration 011 intentionally rejects profile review-field changes when there
-- is no authenticated owner/service-role JWT. Supabase SQL Editor runs as a
-- database owner without that JWT, so bypass only this client-protection
-- trigger for the controlled backfill below. PostgreSQL DDL is transactional:
-- if the update fails, the trigger-disable is rolled back automatically.
alter table public.profiles
    disable trigger prevent_profile_client_protected_field_update;

update public.profiles as profile
set status = 'send_back',
    review_note = coalesce(
        vendor.last_send_back_reason,
        vendor.review_note,
        profile.review_note
    ),
    reviewed_at = coalesce(
        vendor.last_send_back_at,
        vendor.reviewed_at,
        profile.reviewed_at
    )
from public.vendors as vendor
where profile.id::text = vendor.user_id
  and vendor.status = 'revision_requested'
  and (
      profile.status is distinct from 'send_back'
      or profile.review_note is distinct from coalesce(
          vendor.last_send_back_reason,
          vendor.review_note,
          profile.review_note
      )
  );

alter table public.profiles
    enable trigger prevent_profile_client_protected_field_update;

commit;

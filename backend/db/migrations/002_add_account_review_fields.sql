alter table public.profiles
add column if not exists review_note text,
add column if not exists reviewed_at timestamptz,
add column if not exists reviewed_by uuid;

alter table public.profiles
add column if not exists date_of_birth date,
add column if not exists address text,
add column if not exists emergency_contact_name text,
add column if not exists emergency_contact_phone text,
add column if not exists ktp_url text,
add column if not exists stnk_url text,
add column if not exists vehicle_photo_url text;

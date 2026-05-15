alter table public.profiles
add column if not exists address_province text,
add column if not exists address_city_regency text,
add column if not exists address_district text,
add column if not exists address_detail text,
add column if not exists vehicle_name text,
add column if not exists fuel_type text,
add column if not exists capacity_bag integer,
add column if not exists fuel_efficiency_kmpl numeric(10,2);

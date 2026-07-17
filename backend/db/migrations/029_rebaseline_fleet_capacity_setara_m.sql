-- Re-baseline the vehicle fleet capacity into the "setara M" unit so it matches
-- the routing demand unit introduced in migrations 027/028.
--
-- Why: demand is now volume-weighted (M=2, L=4, XL=12), averaging ~7 per node
-- instead of ~2. The old capacity_bag values were in raw-count units, so leaving
-- them would make every cluster look falsely overloaded. Capacity MUST be in the
-- same unit as demand.
--
-- Unit anchor (defensible from the package catalog): M = 40L = 2 setara-M, so
-- 1 setara-M unit ~= 20 L. Capacity(setara-M) = usable truck volume (L) / 20.
--   - kecil  (L300/Grandmax bak, ~1.4 m3 usable)  -> ~70
--   - sedang (Colt Diesel bak,   ~3.0 m3 usable)  -> ~150
--   - besar  (Colt Diesel long,  ~5.5 m3 usable)  -> ~275
--
-- Realistic roster = 7 active pickups (was 20; 20 produced too many tiny clusters
-- for a single day-zone run). Per run you still control granularity by activating
-- only the subset a given zone needs (K = min(active vehicles, jobs)).
--
-- Idempotent: sets fixed values keyed by vehicle_code.
--
-- Note: inactive trucks (TRK-08..TRK-20) keep their old count-unit capacity_bag.
-- They are deactivated here, so they will not enter optimisation. If any is
-- reactivated later, re-baseline its capacity_bag to setara-M first.

update public.vehicles
set capacity_bag = 150, active = true, status = 'available'
where vehicle_code in ('TRK-01', 'TRK-02', 'TRK-03');

update public.vehicles
set capacity_bag = 70, active = true, status = 'available'
where vehicle_code in ('TRK-04', 'TRK-05', 'TRK-06');

update public.vehicles
set capacity_bag = 275, active = true, status = 'available'
where vehicle_code = 'TRK-07';

update public.vehicles
set active = false
where vehicle_code not in
    ('TRK-01', 'TRK-02', 'TRK-03', 'TRK-04', 'TRK-05', 'TRK-06', 'TRK-07');

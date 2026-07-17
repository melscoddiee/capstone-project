-- Recompute routing demand (pickup_node_metadata.estimated_bag_count_default)
-- from raw container COUNT to volume-weighted "setara M" (capacity_equivalent_m).
--
-- Why: routing previously used jumlah wadah (each bin = 1, regardless of size),
-- so an XL bin (200L) counted the same as an M bin (40L). With ~31% of nodes
-- being L/XL, that under-represents real truck volume load. The customer
-- self-registration form and billing already express demand in "setara M"
-- (service_application_service.py -> capacity_equivalent_m). This migration
-- aligns the bulk-imported historical data to the SAME unit.
--
-- Weights are PER BIN, derived from the non-organic package catalog:
--   package M (2 bins) = 2  -> per bin 1
--   package L (2 bins) = 4  -> per bin 2
--   package XL (1 hitam bin) = 12 -> per bin 12
-- So a standard M customer (1 merah + 1 hijau) = 2, matching capacity_equivalent_m
-- on pickup_nodes. Bucket 20L (organic) is intentionally excluded.
--
-- Note: base unit M is unchanged vs the old count (M customer stays 2). Only
-- L (2 -> 4) and XL (2 -> 24) scale up, which is the whole point.
--
-- Idempotent: value is recomputed from the source bin columns (merah_m, ...),
-- NOT from the previous estimated_bag_count_default, so re-running is safe.
--
-- Scope: only pickup_node_metadata. Existing pickup_jobs keep their old value
-- until regenerated/re-optimised (handled separately, 028). Vehicle capacity_bag
-- must be re-baselined into the same setara-M unit before the next optimisation
-- run (029), otherwise clusters will appear falsely overloaded.
--
-- Rollback (recompute back to raw count):
--   update public.pickup_node_metadata
--   set estimated_bag_count_default = greatest(
--         coalesce(merah_l,0)+coalesce(hijau_l,0)
--       + coalesce(merah_m,0)+coalesce(hijau_m,0)
--       + coalesce(hitam_xl,0)+coalesce(bucket_20l,0), 1),
--       updated_at = now();

update public.pickup_node_metadata
set estimated_bag_count_default = greatest(
        1  * (coalesce(merah_m, 0) + coalesce(hijau_m, 0))   -- M bin = 1
      + 2  * (coalesce(merah_l, 0) + coalesce(hijau_l, 0))   -- L bin = 2
      + 12 *  coalesce(hitam_xl, 0),                         -- XL bin = 12
        1                                                    -- fallback jika tak ada bin
    ),
    updated_at = now();

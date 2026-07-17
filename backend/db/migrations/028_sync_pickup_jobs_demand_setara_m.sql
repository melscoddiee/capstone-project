-- Sync existing pickup_jobs.estimated_bag_count to the recomputed, volume-weighted
-- demand ("setara M") that migration 027 wrote into pickup_node_metadata.
--
-- Why: migration 027 changed pickup_node_metadata.estimated_bag_count_default from
-- raw container count to setara M (M=2, L=4, XL=12). Jobs generated AFTER 027 pick
-- up the new value automatically (pickup_generation_service copies the metadata
-- default), but jobs that already existed still carry the old count. This migration
-- brings the existing jobs in line so any re-run uses the correct demand unit.
--
-- Safe for history: finished optimisation runs store their own frozen snapshot in
-- clusters.total_bag_count, so updating pickup_jobs here does NOT retroactively alter
-- past cluster/route records — it only affects future reads of these jobs.
--
-- Idempotent: value is taken from pickup_node_metadata, not from the job's own prior
-- value, so re-running produces the same result.
--
-- Depends on: 027_recompute_demand_setara_m.sql (run 027 first).
--
-- Rollback: revert 027 (recompute metadata back to raw count), then re-run this
-- same statement to push the count values back onto the jobs.

update public.pickup_jobs j
set estimated_bag_count = m.estimated_bag_count_default,
    updated_at = now()
from public.pickup_node_metadata m
where m.pickup_node_id = j.pickup_node_id
  and j.estimated_bag_count <> m.estimated_bag_count_default;

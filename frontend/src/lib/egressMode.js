// NOTE: Temporary low-egress mode before Supabase upgrade or larger infra migration.
// Keep the behavior centralized here so we can switch it off cleanly later.

function readBooleanEnv(value, fallback = false) {
  if (value == null || value === "") {
    return fallback
  }

  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase())
}

function readNumberEnv(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export const LOW_EGRESS_MODE_ENABLED = readBooleanEnv(
  import.meta.env.VITE_LOW_EGRESS_MODE,
  false
)

export const LOW_EGRESS_PROFILE_POLL_INTERVAL_MS = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_PROFILE_POLL_MS, 60000)
  : 10000

export const LOW_EGRESS_MONITORING_POLL_INTERVAL_MS = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_MONITORING_POLL_MS, 45000)
  : 0

export const LOW_EGRESS_OPTIMIZATION_POLL_INTERVAL_MS = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_OPTIMIZATION_POLL_MS, 15000)
  // Baseline raised from 3s → 8s: polling now only hits the lightweight status
  // endpoint, and the heavy run detail is hydrated once on status transition.
  : 8000

// Realtime is the primary signal for approval status; this poll is only a
// safety net if the realtime channel drops or the profiles table is not yet in
// the realtime publication. Kept intentionally long to minimize egress.
export const LOW_EGRESS_APPROVAL_FALLBACK_POLL_INTERVAL_MS = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_APPROVAL_FALLBACK_POLL_MS, 120000)
  : 60000

export const LOW_EGRESS_DISABLE_MONITORING_REALTIME = LOW_EGRESS_MODE_ENABLED
  ? readBooleanEnv(import.meta.env.VITE_LOW_EGRESS_DISABLE_MONITORING_REALTIME, true)
  : false

export const LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_IMAGE_MAX_ORIGINAL_SIZE_BYTES, 512000)
  : 1.5 * 1024 * 1024

export const LOW_EGRESS_IMAGE_MAX_DIMENSION = LOW_EGRESS_MODE_ENABLED
  ? readNumberEnv(import.meta.env.VITE_LOW_EGRESS_IMAGE_MAX_DIMENSION, 1280)
  : 1600

export const LOW_EGRESS_IMAGE_QUALITY = LOW_EGRESS_MODE_ENABLED
  ? Number(import.meta.env.VITE_LOW_EGRESS_IMAGE_QUALITY || 0.72)
  : 0.78

export const LOW_EGRESS_NOTICE =
  "Low-egress mode is active before upgrade. Auto refresh is slowed down, route monitoring realtime is reduced, and image uploads are compressed more aggressively."

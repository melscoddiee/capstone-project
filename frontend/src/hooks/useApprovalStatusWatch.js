import { useEffect, useRef } from "react"

import { supabase } from "../lib/supabase"
import { LOW_EGRESS_APPROVAL_FALLBACK_POLL_INTERVAL_MS } from "../lib/egressMode"

// Watches the signed-in user's OWN profile row for approval-status changes.
//
// Primary signal is Supabase Realtime, filtered to the user's own row so that:
//   - egress stays minimal (only the actual change is pushed, once), and
//   - RLS ("Profiles are readable by owner") keeps it private.
//
// To stay robust without reintroducing aggressive polling, it also:
//   - re-syncs on (re)connect via the SUBSCRIBED status callback,
//   - catches up when the user returns to a backgrounded tab, and
//   - keeps a long, visibility-guarded safety-net poll in case Realtime is
//     unavailable (e.g. the migration has not been applied in an environment).
//
// `onProfileChange` is invoked whenever a sync is warranted; the caller decides
// what to do (typically refresh the auth profile).
export function useApprovalStatusWatch({ userId, enabled, onProfileChange }) {
  // Keep the latest callback in a ref so it does not have to be a stable
  // reference from the caller and does not re-subscribe on every render.
  const callbackRef = useRef(onProfileChange)

  useEffect(() => {
    callbackRef.current = onProfileChange
  }, [onProfileChange])

  useEffect(() => {
    if (!enabled || !userId) {
      return undefined
    }

    let cancelled = false
    const notify = (source) => {
      if (!cancelled) {
        callbackRef.current?.(source)
      }
    }

    const channel = supabase
      .channel(`profile-approval-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${userId}`,
        },
        (payload) => notify(payload?.new || "realtime")
      )
      .subscribe((status) => {
        // Fires on initial connect and on every reconnect, so a change that
        // happened while disconnected is still picked up.
        if (status === "SUBSCRIBED") {
          notify("subscribed")
        }
      })

    const handleVisibility = () => {
      if (!document.hidden) {
        notify("visible")
      }
    }
    document.addEventListener("visibilitychange", handleVisibility)

    // Safety net only: long interval, skipped entirely while the tab is hidden.
    const intervalId = window.setInterval(() => {
      if (document.hidden) return
      notify("fallback")
    }, LOW_EGRESS_APPROVAL_FALLBACK_POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibility)
      void supabase.removeChannel(channel)
    }
  }, [enabled, userId])
}

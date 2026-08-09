import { useEffect, useState } from "react"

import { getMyCompetency } from "../lib/driverApi"

const REFRESH_INTERVAL_MS = 60_000

export function useDriverCompetency({ enabled = true } = {}) {
  const [competency, setCompetency] = useState(null)
  const [loading, setLoading] = useState(Boolean(enabled))

  useEffect(() => {
    let active = true

    if (!enabled) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    async function refresh() {
      try {
        const data = await getMyCompetency()
        if (active) setCompetency(data)
      } catch {
        // The waiting workspace must remain usable if this optional status
        // request fails; it will retry when the tab becomes visible again.
      } finally {
        if (active) setLoading(false)
      }
    }

    void refresh()

    const handleVisibility = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener("visibilitychange", handleVisibility)

    const intervalId = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, REFRESH_INTERVAL_MS)

    return () => {
      active = false
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibility)
    }
  }, [enabled])

  return { competency, loading }
}

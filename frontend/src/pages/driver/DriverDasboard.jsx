import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../../hooks/useAuth"
import PortalLayout from "../../components/layout/PortalLayout"
import routeImage from "../../assets/images/route.jpg"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import {
  completeAssignedStop,
  getDriverDashboard,
  pushDriverLocation,
  startAssignedRoute,
} from "../../lib/driverApi"

const DRIVER_MENU = [
  { label: "Dashboard", path: "/driver/dashboard" },
  { label: "Route", path: "/driver/route" },
  { label: "History", path: "/driver/history" },
  { label: "Notifications", path: "/driver/notifications" },
  { label: "Profile", path: "/driver/profile" },
]

function ContentCard({ children, className = "" }) {
  return (
    <div className={`rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100 ${className}`}>
      {children}
    </div>
  )
}

function formatDuration(value) {
  if (!value && value !== 0) return "-"
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function StatusPill({ value }) {
  const tones = {
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-teal-100 text-teal-700",
    optimized: "bg-slate-100 text-slate-700",
  }

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {(value || "-").replaceAll("_", " ")}
    </span>
  )
}

export default function DriverDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState("")
  const mockTrackingIndexRef = useRef(0)

  const activePanel = useMemo(() => {
    if (location.pathname === "/driver/history") return "History"
    if (location.pathname === "/driver/notifications") return "Notifications"
    if (location.pathname === "/driver/profile") return "Profile"
    return "Route"
  }, [location.pathname])

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoading(true)
      setError("")

      try {
        const result = await getDriverDashboard()
        if (active) setDashboard(result)
      } catch (err) {
        if (active) setError(err.message || "Failed to load driver route")
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [])

  const activeRoute = dashboard?.active_route || null
  const nextStop = dashboard?.next_stop || null
  const routeStops = activeRoute?.stops || []
  const remainingStops = routeStops.filter((stop) => stop.stop_status !== "completed").length
  const trackingConfig = dashboard?.tracking_config || { mode: "mock", interval_seconds: 30 }

  useEffect(() => {
    if (!activeRoute?.route_id) return undefined
    if (!["confirmed", "in_progress"].includes(activeRoute?.route_status)) return undefined

    const routePoints = activeRoute?.route_geometry?.points || activeRoute?.route_path || []
    const validPoints = routePoints.filter(
      (point) =>
        Number.isFinite(Number(point?.latitude)) &&
        Number.isFinite(Number(point?.longitude))
    )
    const intervalMs = Math.max(10, Number(trackingConfig?.interval_seconds || 30)) * 1000

    async function sendLocation(latitude, longitude, source = "driver_device") {
      try {
        await pushDriverLocation(activeRoute.route_id, {
          latitude,
          longitude,
          source,
        })
      } catch {
        // Keep driver workflow non-blocking if tracking update fails.
      }
    }

    if (trackingConfig?.mode === "mock") {
      if (!validPoints.length) return undefined
      mockTrackingIndexRef.current = 0
      const intervalId = window.setInterval(() => {
        const point = validPoints[mockTrackingIndexRef.current % validPoints.length]
        mockTrackingIndexRef.current += 1
        void sendLocation(point.latitude, point.longitude, "mock_simulator")
      }, intervalMs)
      return () => window.clearInterval(intervalId)
    }

    if (!navigator.geolocation) return undefined

    const intervalId = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          void sendLocation(
            position.coords.latitude,
            position.coords.longitude,
            trackingConfig?.mode === "lite" ? "lite_device" : "driver_device"
          )
        },
        () => {},
        {
          enableHighAccuracy: trackingConfig?.mode === "live",
          maximumAge: intervalMs,
          timeout: Math.min(intervalMs, 15000),
        }
      )
    }, intervalMs)

    return () => window.clearInterval(intervalId)
  }, [activeRoute?.route_geometry?.points, activeRoute?.route_id, activeRoute?.route_path, activeRoute?.route_status, trackingConfig?.interval_seconds, trackingConfig?.mode])

  const handleStartRoute = useCallback(async () => {
    if (!activeRoute?.route_id) return

    setSubmitting("start")
    setError("")

    try {
      const result = await startAssignedRoute(activeRoute.route_id)
      setDashboard(result)
    } catch (err) {
      setError(err.message || "Failed to start route")
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id])

  const handleConfirmPickup = useCallback(async () => {
    if (!activeRoute?.route_id || !nextStop?.stop_id) return

    setSubmitting("confirm")
    setError("")

    try {
      const result = await completeAssignedStop(activeRoute.route_id, nextStop.stop_id)
      setDashboard(result)
    } catch (err) {
      setError(err.message || "Failed to confirm pickup")
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, nextStop?.stop_id])

  const panelContent = useMemo(() => {
    if (loading) {
      return (
        <ContentCard>
          <p className="text-sm text-slate-500">Loading driver workspace...</p>
        </ContentCard>
      )
    }

    if (activePanel === "History") {
      return (
        <div className="grid gap-4">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Route History</p>
            <div className="mt-4 grid gap-3 text-sm text-slate-600">
              {(dashboard?.recent_routes || []).length === 0 ? (
                <div className="rounded-2xl bg-slate-50 p-4 text-slate-500">
                  No assigned route history yet.
                </div>
              ) : (
                (dashboard.route_history || []).map((route) => (
                  <div key={route.route_id} className="rounded-2xl bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-semibold text-slate-900">{route.route_code}</p>
                      <StatusPill value={route.route_status} />
                    </div>
                    <p className="mt-2">{route.total_distance_km} km - {formatDuration(route.estimated_duration_min)}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Last update {route.updated_at ? new Date(route.updated_at).toLocaleString("id-ID") : "-"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "Notifications") {
      return (
        <div className="grid gap-4">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Notifications</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              {(dashboard?.notifications || []).length > 0 ? (
                dashboard.notifications.map((item) => {
                  const toneClasses = {
                    emerald: "border-emerald-100 bg-emerald-50",
                    sky: "border-sky-100 bg-sky-50",
                    slate: "border-slate-200 bg-slate-50",
                  }

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 ${toneClasses[item.tone] || "border-slate-200 bg-slate-50"}`}
                    >
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-1">{item.message}</p>
                    </div>
                  )
                })
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  No active route notifications right now.
                </div>
              )}
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "Profile") {
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Driver Profile</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Full Name</span>
                <span className="font-medium text-slate-900">{user?.full_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Username</span>
                <span className="font-medium text-slate-900">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Driver Code</span>
                <span className="font-medium text-slate-900">{dashboard?.driver?.driver_code || "-"}</span>
              </div>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Vehicle Snapshot</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Assigned Vehicle: {activeRoute?.vehicle_code || "-"}
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Cluster: {activeRoute?.cluster_code || "-"}
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Operational Status: {activeRoute ? activeRoute.route_status.replaceAll("_", " ") : "Waiting assignment"}
              </div>
            </div>
          </ContentCard>
        </div>
      )
    }

    return (
      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <ContentCard className="overflow-hidden p-0">
          <div
            className="relative min-h-[320px] bg-cover bg-center"
            style={{ backgroundImage: `url(${routeImage})` }}
          >
            <div className="absolute inset-0 bg-slate-900/15" />
            <div className="relative p-5">
              <div className="max-w-md rounded-[28px] bg-white/95 p-5 shadow-xl backdrop-blur">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-2xl font-semibold text-slate-900">Today&apos;s Route</p>
                    {activeRoute ? (
                      <div className="mt-4 space-y-2 text-[15px] text-slate-600">
                        <p>{activeRoute.vehicle_code || "-"}</p>
                        <p>{activeRoute.cluster_code || "-"}</p>
                        <p>{routeStops.length} Locations</p>
                        <p>{activeRoute.total_distance_km} km</p>
                        <p>Estimated {formatDuration(activeRoute.estimated_duration_min)}</p>
                      </div>
                    ) : (
                      <p className="mt-4 text-[15px] text-slate-500">
                        No route has been assigned yet. Ask admin to assign one from the route detail page.
                      </p>
                    )}
                  </div>
                  {activeRoute ? <StatusPill value={activeRoute.route_status} /> : null}
                </div>

              <div className="mt-5">
                <Button
                    onClick={handleStartRoute}
                    loading={submitting === "start"}
                    disabled={!activeRoute || activeRoute.route_status === "in_progress" || activeRoute.route_status === "completed"}
                    className="shadow-lg shadow-teal-200"
                  >
                    {activeRoute?.route_status === "in_progress" ? "Route In Progress" : "Start Route"}
                  </Button>
                </div>

                <button
                  type="button"
                  className="mt-3 w-full text-sm font-medium text-slate-400"
                >
                  {activeRoute ? activeRoute.route_code : "Waiting Assignment"}
                </button>
              </div>
            </div>
          </div>
        </ContentCard>

        <div className="space-y-4">
          <ContentCard>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
              Route In Progress
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <StatusPill value={activeRoute?.route_status || "optimized"} />
              <span>Stops Remaining: {activeRoute ? remainingStops : 0}</span>
              <span>Driver: {dashboard?.driver?.driver_code || "-"}</span>
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Tracking mode: <span className="font-semibold text-slate-900">{trackingConfig?.mode || "mock"}</span>
              <div className="mt-1 text-xs text-slate-500">
                Update interval {trackingConfig?.interval_seconds || 30}s
              </div>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
              Next Stop
            </p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">{nextStop?.node_name || "No pending stop"}</p>
            <p className="text-slate-500">{nextStop?.node_code || "Current route is clear"}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-500">
              <span>Distance {nextStop ? `${nextStop.distance_from_prev_km} km` : "-"}</span>
              <span>ETA {nextStop?.arrival_eta ? new Date(nextStop.arrival_eta).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-"}</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  if (nextStop?.navigation_url) {
                    window.open(nextStop.navigation_url, "_blank", "noopener,noreferrer")
                  }
                }}
                disabled={!nextStop}
                className="rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white disabled:bg-slate-300"
              >
                Navigate
              </button>
              <button
                type="button"
                onClick={handleConfirmPickup}
                disabled={submitting === "confirm" || !nextStop}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              >
                {submitting === "confirm" ? "Processing..." : "Confirm Pickup"}
              </button>
            </div>
          </ContentCard>
        </div>
      </div>
    )
  }, [activePanel, activeRoute, dashboard, handleConfirmPickup, handleStartRoute, loading, nextStop, remainingStops, routeStops.length, submitting, trackingConfig?.interval_seconds, trackingConfig?.mode, user])

  return (
    <PortalLayout
      brand="Driver Workspace"
      accountLabel="Operational Driver"
      menu={DRIVER_MENU}
    >
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
                Daily Route Overview
              </p>
              <h1 className="mt-3 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                Good Morning, {user?.full_name || "Driver"}!
              </h1>
              <p className="mt-3 max-w-2xl text-base text-slate-500 lg:text-lg">
                Review your assigned route, monitor the next pickup stop, and keep your delivery flow moving from one workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { label: "Route", path: "/driver/route" },
                { label: "History", path: "/driver/history" },
                { label: "Notifications", path: "/driver/notifications" },
                { label: "Profile", path: "/driver/profile" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                    activePanel === item.label
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ErrorAlert
          message={error}
          onRefresh={() => window.location.reload()}
          onClose={() => setError("")}
        />

        {panelContent}
      </div>
    </PortalLayout>
  )
}

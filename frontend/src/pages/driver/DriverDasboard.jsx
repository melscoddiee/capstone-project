import { useCallback, useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../../hooks/useAuth"
import DriverLayout from "../../components/layout/DriverLayout"
import RouteExecutionMap from "../../components/maps/RouteExecutionMap"
import routeImage from "../../assets/images/route.jpg"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { supabase } from "../../lib/supabase"
import {
  completeAssignedStop,
  getDriverDashboard,
  interruptAssignedRoute,
  rejectAssignedRoute,
  startAssignedRoute,
} from "../../lib/driverApi"
import { usePreferences } from "../../hooks/usePreferences"

const DRIVER_MENU = [
  { labelKey: "common.dashboard", label: "Dashboard", path: "/driver/dashboard" },
  { labelKey: "common.route", label: "Route", path: "/driver/route" },
  { labelKey: "common.history", label: "History", path: "/driver/history" },
  { labelKey: "common.notifications", label: "Notifications", path: "/driver/notifications" },
  { labelKey: "common.profile", label: "Profile", path: "/driver/profile" },
]

const ISSUE_TYPES = [
  { value: "driver_unavailable", labelKey: "driver.issue_unavailable", fallback: "Sudden unavailability" },
  { value: "vehicle_problem", labelKey: "driver.issue_vehicle", fallback: "Vehicle problem" },
  { value: "accident", labelKey: "driver.issue_accident", fallback: "Accident or safety incident" },
  { value: "medical_emergency", labelKey: "driver.issue_medical", fallback: "Medical emergency" },
  { value: "other", labelKey: "driver.issue_other", fallback: "Other" },
]

function ContentCard({ children, className = "" }) {
  return (
    <div className={`rounded-2xl border border-slate-300 bg-white p-3 shadow-sm sm:p-4 ${className}`}>
      {children}
    </div>
  )
}

function initialsFromName(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "DR"
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")
}

function formatDateTime(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleString(language === "id" ? "id-ID" : "en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function StatusPill({ value }) {
  const { t } = usePreferences()
  const tones = {
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-200 text-emerald-900",
    in_progress: "bg-sky-200 text-sky-900",
    completed: "bg-teal-200 text-teal-900",
    interrupted: "bg-rose-200 text-rose-900",
    rejected: "bg-amber-200 text-amber-900",
    optimized: "bg-slate-200 text-slate-800",
    cancelled: "bg-rose-200 text-rose-900",
  }

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {value ? t(`status.${value}`, value.replaceAll("_", " ")) : "-"}
    </span>
  )
}

function getGreetingKey() {
  const hour = new Date().getHours()
  if (hour < 11) return "driver.greeting_morning"
  if (hour < 15) return "driver.greeting_afternoon"
  if (hour < 19) return "driver.greeting_evening"
  return "driver.greeting_night"
}

function StatTile({ label, value, hint, tone = "teal", compact = false }) {
  const tones = {
    teal: "border-teal-200 bg-teal-50 text-teal-900",
    sky: "border-sky-200 bg-sky-50 text-sky-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    rose: "border-rose-200 bg-rose-50 text-rose-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
  }

  return (
    <div className={`${compact ? "rounded-xl px-2.5 py-2" : "rounded-2xl px-3 py-2.5"} border shadow-sm ${tones[tone] || tones.teal}`}>
      <p className={`${compact ? "text-[9px] tracking-[0.08em]" : "text-[11px] tracking-[0.12em]"} font-bold uppercase opacity-75`}>
        {label}
      </p>
      <p className={`${compact ? "mt-0.5 text-sm" : "mt-1 text-lg"} font-semibold leading-tight`}>
        {value}
      </p>
      {hint ? <p className="mt-1 line-clamp-2 text-xs font-medium opacity-75">{hint}</p> : null}
    </div>
  )
}

function InfoRow({ label, value, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-slate-50",
    teal: "border-teal-200 bg-teal-50",
    sky: "border-sky-200 bg-sky-50",
    amber: "border-amber-200 bg-amber-50",
    emerald: "border-emerald-200 bg-emerald-50",
  }

  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${tones[tone] || tones.slate}`}>
      <span className="text-xs font-semibold text-slate-600">{label}</span>
      <span className="text-right text-sm font-semibold text-slate-900">{value || "-"}</span>
    </div>
  )
}

function RouteTimeline({ stops, nextStop, t, onNavigateStop }) {
  if (!stops.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        {t("driver.stop_timeline_empty", "No route stops are available yet.")}
      </div>
    )
  }

  return (
    <div className="space-y-0">
      {stops.map((stop, index) => {
        const completed = stop.stop_status === "completed"
        const active = nextStop?.stop_id === stop.stop_id
        const isLast = index === stops.length - 1

        return (
          <div key={stop.stop_id || `${stop.job_code}-${stop.stop_order}`} className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  completed
                    ? "border-teal-600 bg-teal-600 text-white"
                    : active
                    ? "border-[#1f6c78] bg-white text-[#1f6c78]"
                    : "border-slate-300 bg-white text-slate-400"
                }`}
              >
                {completed ? "OK" : stop.stop_order}
              </div>
              {!isLast && (
                <div className={`h-full min-h-12 w-0.5 ${completed ? "bg-teal-500" : "bg-slate-300"}`} />
              )}
            </div>

            <div className={`mb-3 rounded-2xl border px-3 py-3 ${
              completed
                ? "border-teal-300 bg-teal-50"
                : active
                ? "border-teal-500 bg-white shadow-sm"
                : "border-slate-300 bg-white"
            }`}>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold leading-tight text-slate-900">{stop.node_name}</p>
                    <StatusPill value={stop.stop_status} />
                    {active ? (
                      <span className="rounded-full bg-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-900">
                        {t("driver.current_stop", "Current Stop")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">{stop.node_code} / {stop.job_code}</p>
                  <p className="mt-2 text-sm leading-5 text-slate-700">{stop.location}</p>
                </div>
                <div className="grid gap-1.5 text-xs font-semibold text-slate-600 sm:grid-cols-2 lg:min-w-[14rem]">
                  <span>{t("route_opt.distance", "Distance")}: {stop.distance_from_prev_km ?? "-"} km</span>
                  <span>{t("driver.stop_order", "Stop Order")}: {stop.stop_order}</span>
                </div>
              </div>

              {active ? (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateStop(stop)}
                    disabled={!stop.latitude || !stop.longitude}
                    className="min-h-11 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {t("driver.navigate", "Navigate")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function IssueModal({ mode, onClose, onSubmit, loading }) {
  const { t } = usePreferences()
  const [reason, setReason] = useState("")
  const [issueType, setIssueType] = useState(ISSUE_TYPES[0].value)
  const isEmergency = mode === "interrupt"

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/45 px-3 pb-3 sm:items-center sm:px-4 sm:pb-0">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
              {isEmergency
                ? t("driver.emergency_label", "Emergency")
                : t("driver.reject_label", "Route Assignment")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">
              {isEmergency
                ? t("driver.emergency_title", "Cannot Continue Route")
                : t("driver.reject_title", "Cannot Take This Route")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {isEmergency
                ? t("driver.emergency_desc", "Tell admin why this route must stop so the remaining stops can be reassigned.")
                : t("driver.reject_desc", "Tell admin why you cannot take this assignment before starting the route.")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 rounded-full px-3 py-1 text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label={t("common.cancel", "Cancel")}
          >
            x
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-semibold text-slate-800">
              {t("driver.issue_type", "Issue Type")}
            </span>
            <select
              value={issueType}
              onChange={(event) => setIssueType(event.target.value)}
              className="mt-2 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:text-sm"
            >
              {ISSUE_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(item.labelKey, item.fallback)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-slate-800">
              {t("common.reason", "Reason")}
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              placeholder={t("driver.reason_placeholder", "Write a short reason for admin review.")}
              className="mt-2 w-full resize-none rounded-2xl border border-slate-200 px-4 py-3 text-base text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 sm:text-sm"
            />
          </label>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={() => onSubmit({ reason, issue_type: issueType })}
            disabled={loading || !reason.trim()}
            className={`min-h-12 rounded-2xl px-5 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-slate-300 ${
              isEmergency ? "bg-rose-600 hover:bg-rose-700" : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            {loading
              ? t("common.processing", "Processing...")
              : isEmergency
              ? t("driver.submit_emergency", "Send Emergency Stop")
              : t("driver.submit_reject", "Send Route Rejection")}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function DriverDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { language, t } = usePreferences()
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [submitting, setSubmitting] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState("")
  const [serviceDateSearch, setServiceDateSearch] = useState("")
  const [serviceDateSearchOpen, setServiceDateSearchOpen] = useState(false)
  const [issueMode, setIssueMode] = useState("")

  const activePanel = useMemo(() => {
    if (location.pathname === "/driver/dashboard") return "dashboard"
    if (location.pathname === "/driver/history") return "history"
    if (location.pathname === "/driver/notifications") return "notifications"
    if (location.pathname === "/driver/profile") return "profile"
    return "route"
  }, [location.pathname])

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoading(true)
      setError("")

      try {
        const result = await getDriverDashboard(selectedServiceDate)
        if (active) {
          setDashboard(result)
          if (!selectedServiceDate && result?.selected_service_date) {
            setSelectedServiceDate(result.selected_service_date)
          }
        }
      } catch (err) {
        if (active) setError(err.message || t("driver.error_load", "Failed to load driver route"))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [selectedServiceDate, t])

  const activeRoute = dashboard?.active_route || null
  const nextStop = dashboard?.next_stop || null
  const routeStops = activeRoute?.stops || []
  const remainingStops = routeStops.filter((stop) => stop.stop_status !== "completed").length
  const availableServiceDates = useMemo(
    () => dashboard?.available_service_dates || [],
    [dashboard?.available_service_dates]
  )
  const filteredServiceDates = useMemo(() => {
    const query = serviceDateSearch.trim().toLowerCase()
    if (!query) return availableServiceDates.slice(0, 8)

    return availableServiceDates
      .filter((date) => date.toLowerCase().includes(query))
      .slice(0, 8)
  }, [availableServiceDates, serviceDateSearch])
  const completedStops = routeStops.length - remainingStops
  const progressPercent = routeStops.length ? Math.round((completedStops / routeStops.length) * 100) : 0
  const canReject = activeRoute && activeRoute.route_status !== "in_progress" && activeRoute.route_status !== "completed"
  const canInterrupt = activeRoute && activeRoute.route_status === "in_progress"
  const greetingKey = getGreetingKey()
  const driverName = dashboard?.driver?.full_name || user?.full_name || user?.username || t("role.driver", "Driver")
  const driverInitials = initialsFromName(driverName)

  useEffect(() => {
    setServiceDateSearch(selectedServiceDate || "")
  }, [selectedServiceDate])

  function openStopNavigation(stop) {
    if (!stop?.latitude || !stop?.longitude) return
    window.open(`https://www.google.com/maps?q=${stop.latitude},${stop.longitude}`, "_blank", "noopener,noreferrer")
  }

  function selectServiceDate(date) {
    if (!date) return
    setSelectedServiceDate(date)
    setServiceDateSearch(date)
    setServiceDateSearchOpen(false)
  }

  function handleServiceDateSearchChange(value) {
    setServiceDateSearch(value)
    setServiceDateSearchOpen(true)
    if (availableServiceDates.includes(value)) {
      setSelectedServiceDate(value)
      setServiceDateSearchOpen(false)
    }
  }

  function handleServiceDateKeyDown(event) {
    if (event.key !== "Enter") return
    event.preventDefault()

    const exactMatch = availableServiceDates.find((date) => date === serviceDateSearch.trim())
    selectServiceDate(exactMatch || filteredServiceDates[0])
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  const routeHistoryGroups = useMemo(() => {
    const history = dashboard?.route_history || []
    if (!history.length) return []
    if (history[0]?.routes) return history

    return history.reduce((groups, route) => {
      const serviceDate = route.service_date || "-"
      const lastGroup = groups[groups.length - 1]
      if (!lastGroup || lastGroup.service_date !== serviceDate) {
        groups.push({ service_date: serviceDate, routes: [] })
      }
      groups[groups.length - 1].routes.push(route)
      return groups
    }, [])
  }, [dashboard?.route_history])

  const handleStartRoute = useCallback(async () => {
    if (!activeRoute?.route_id) return

    setSubmitting("start")
    setError("")
    setNotice("")

    try {
      await startAssignedRoute(activeRoute.route_id)
      const refreshed = await getDriverDashboard(selectedServiceDate)
      setDashboard(refreshed)
      setNotice(t("driver.notice_started", "Route started. Stay safe and follow the planned stop order."))
    } catch (err) {
      setError(err.message || t("driver.error_start", "Failed to start route"))
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, selectedServiceDate, t])

  const handleConfirmPickup = useCallback(async () => {
    if (!activeRoute?.route_id || !nextStop?.stop_id) return

    setSubmitting("confirm")
    setError("")
    setNotice("")

    try {
      await completeAssignedStop(activeRoute.route_id, nextStop.stop_id)
      const refreshed = await getDriverDashboard(selectedServiceDate)
      setDashboard(refreshed)
      setNotice(t("driver.notice_stop_completed", "Pickup stop confirmed."))
    } catch (err) {
      setError(err.message || t("driver.error_confirm", "Failed to confirm pickup"))
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, nextStop?.stop_id, selectedServiceDate, t])

  async function handleIssueSubmit(payload) {
    if (!activeRoute?.route_id) return

    setSubmitting(issueMode)
    setError("")
    setNotice("")

    try {
      if (issueMode === "interrupt") {
        await interruptAssignedRoute(activeRoute.route_id, payload)
      } else {
        await rejectAssignedRoute(activeRoute.route_id, payload)
      }

      const refreshed = await getDriverDashboard(selectedServiceDate)
      setDashboard(refreshed)
      setIssueMode("")
      setNotice(
        issueMode === "interrupt"
          ? t("driver.notice_emergency_sent", "Emergency stop sent to admin. The remaining route can be reassigned.")
          : t("driver.notice_reject_sent", "Route rejection sent to admin. This route can be reassigned.")
      )
    } catch (err) {
      setError(err.message || t("driver.error_issue", "Failed to submit route issue"))
    } finally {
      setSubmitting("")
    }
  }

  const panelContent = (() => {
    if (loading) {
      return (
        <ContentCard>
          <p className="text-sm text-slate-500">
            {t("driver.loading_workspace", "Loading driver workspace...")}
          </p>
        </ContentCard>
      )
    }

    if (activePanel === "history") {
      return (
        <ContentCard>
          <p className="text-xl font-semibold text-slate-900">
            {t("driver.history_title", "Route History")}
          </p>
          <div className="mt-4 grid gap-3 text-sm text-slate-600">
            {routeHistoryGroups.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 p-4 text-slate-500">
                {t("driver.history_empty", "No assigned route history yet.")}
              </div>
            ) : (
              routeHistoryGroups.map((group) => (
                <section key={group.service_date} className="rounded-2xl border border-slate-100 bg-slate-50 p-3 sm:p-4">
                  <p className="text-sm font-semibold text-slate-900">{group.service_date}</p>
                  <div className="mt-3 grid gap-3">
                    {group.routes.map((route) => (
                      <div key={route.route_id} className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900">{route.route_code}</p>
                            <p className="mt-1 text-xs text-slate-400">{route.service_date}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {route.has_warning ? (
                              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                                {route.issue_count > 0
                                  ? t("driver.issue_report_badge", "{count} report", { count: route.issue_count })
                                  : t("driver.warning_badge", "Needs Review")}
                              </span>
                            ) : null}
                            <StatusPill value={route.route_status} />
                          </div>
                        </div>

                        <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-3">
                          <span>{t("driver.completed", "Completed")}: <strong className="text-slate-900">{route.completed_stops ?? 0}/{route.total_stops ?? 0}</strong></span>
                          <span>{t("route_opt.distance", "Distance")}: <strong className="text-slate-900">{route.total_distance_km ?? 0} km</strong></span>
                          <span>{t("driver.issue_count", "Issues")}: <strong className="text-slate-900">{route.issue_count ?? 0}</strong></span>
                          <span>{t("driver.started_at", "Started")}: <strong className="text-slate-900">{formatDateTime(route.started_at, language)}</strong></span>
                          <span>{t("driver.finished_at", "Finished")}: <strong className="text-slate-900">{formatDateTime(route.finished_at, language)}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        </ContentCard>
      )
    }

    if (activePanel === "notifications") {
      return (
        <ContentCard>
          <p className="text-xl font-semibold text-slate-900">
            {t("common.notifications", "Notifications")}
          </p>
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
                {t("driver.notifications_empty", "No active route notifications right now.")}
              </div>
            )}
          </div>
        </ContentCard>
      )
    }

    if (activePanel === "profile") {
      return (
        <div className="grid gap-3 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <ContentCard>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-lg font-bold text-white">
                {driverInitials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold text-slate-950">{driverName}</p>
                <p className="mt-0.5 text-sm font-semibold text-teal-800">{dashboard?.driver?.driver_code || "-"}</p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-100 px-3 py-3 text-sm text-slate-700">
              {t("driver.photo_upload_future", "Profile photo upload can be added here later.")}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 min-h-11 w-full rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100"
            >
              {t("driver.logout", "Logout")}
            </button>
          </ContentCard>

          <ContentCard>
            <p className="text-base font-semibold text-slate-950">
              {t("driver.profile_details", "Driver Details")}
            </p>
            <div className="mt-3 grid gap-2">
              <InfoRow label={t("common.full_name", "Full Name")} value={driverName} tone="teal" />
              <InfoRow label={t("common.email", "Email")} value={user?.email} tone="sky" />
              <InfoRow label={t("common.phone_number", "Phone Number")} value={user?.phone || dashboard?.driver?.phone} tone="amber" />
              <InfoRow label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={activeRoute?.vehicle_code} tone="emerald" />
              <InfoRow label={t("route_detail.depot", "Depot")} value={activeRoute?.depot_code || user?.site} />
              <InfoRow
                label={t("driver.operational_status", "Operational Status")}
                value={dashboard?.driver?.status ? t(`status.${dashboard.driver.status}`, dashboard.driver.status) : "-"}
                tone="teal"
              />
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "dashboard") {
      return (
        <div className="space-y-3">
          <section className="overflow-hidden rounded-2xl border border-teal-300 bg-white shadow-sm">
            <div className="grid md:grid-cols-[1.2fr_0.8fr]">
              <div className="p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
                  {t("driver.dashboard_label", "Driver Dashboard")}
                </p>
                <h3 className="mt-2 text-2xl font-semibold leading-tight text-slate-950 sm:text-3xl">
                  {t(greetingKey, "Good Morning, {name}!", { name: driverName })}
                </h3>
                <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-700">
                  {activeRoute
                    ? t("driver.dashboard_has_route", "Your route is ready. Review the stop plan before continuing field execution.")
                    : t("driver.dashboard_no_route", "No route is assigned yet. Keep this workspace open for updates from admin.")}
                </p>

                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <StatTile
                    label={t("driver.route_status", "Route Status")}
                    value={activeRoute ? t(`status.${activeRoute.route_status}`, activeRoute.route_status.replaceAll("_", " ")) : "-"}
                    tone="teal"
                  />
                  <StatTile
                    label={t("driver.progress", "Progress")}
                    value={`${progressPercent}%`}
                    hint={t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: routeStops.length })}
                    tone="sky"
                  />
                  <StatTile
                    label={t("driver.next_stop", "Next Stop")}
                    value={nextStop?.node_code || "-"}
                    hint={nextStop?.node_name || t("driver.no_pending_stop", "No pending stop")}
                    tone="amber"
                  />
                </div>
              </div>

              <div className="relative hidden min-h-[210px] bg-slate-100 md:block">
                <img
                  src={routeImage}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
                <div className="absolute inset-0 bg-white/72" />
                <div className="relative flex h-full items-end p-4">
                  <div className="w-full rounded-2xl border border-slate-300 bg-white/95 p-4 shadow-sm backdrop-blur">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-600">{t("driver.today_route", "Today's Route")}</p>
                        <p className="mt-1 text-xl font-semibold text-slate-950">
                          {activeRoute?.route_code || t("driver.waiting_assignment", "Waiting Assignment")}
                        </p>
                      </div>
                      {activeRoute ? <StatusPill value={activeRoute.route_status} /> : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/driver/route")}
                      className="mt-4 min-h-11 w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                    >
                      {t("driver.open_route_detail", "Open Route Detail")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-3 lg:grid-cols-3">
            <ContentCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t("driver.route_summary", "Route Summary")}
              </p>
              <div className="mt-3 space-y-2 text-sm text-slate-700">
                <p>{t("driver.assigned_vehicle", "Assigned Vehicle")}: <span className="font-medium text-slate-900">{activeRoute?.vehicle_code || "-"}</span></p>
                <p>{t("route_opt.cluster", "Cluster")}: <span className="font-medium text-slate-900">{activeRoute?.cluster_code || "-"}</span></p>
                <p>{t("route_opt.distance", "Distance")}: <span className="font-medium text-slate-900">{activeRoute?.total_distance_km ?? "-"} km</span></p>
              </div>
            </ContentCard>

            <ContentCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t("driver.next_stop", "Next Stop")}
              </p>
              <p className="mt-2 text-lg font-semibold text-slate-950">{nextStop?.node_name || t("driver.no_pending_stop", "No pending stop")}</p>
              <p className="mt-1 text-sm text-slate-700">{nextStop?.location || t("driver.route_clear", "Current route is clear")}</p>
            </ContentCard>

            <ContentCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {t("driver.quick_actions", "Quick Actions")}
              </p>
              <div className="mt-3 grid gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/driver/route")}
                  className="min-h-11 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                >
                  {t("driver.open_route_detail", "Open Route Detail")}
                </button>
                <button
                  type="button"
                  onClick={() => setIssueMode(activeRoute?.route_status === "in_progress" ? "interrupt" : "reject")}
                  disabled={!activeRoute || (!canReject && !canInterrupt)}
                  className="min-h-11 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {activeRoute?.route_status === "in_progress"
                    ? t("driver.emergency_button", "Emergency Stop")
                    : t("driver.reject_button", "Cannot Take Route")}
                </button>
              </div>
            </ContentCard>
          </section>
        </div>
      )
    }

    return (
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
        <div className="space-y-3">
          <ContentCard>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
                  {t("driver.route_detail", "Route Detail")}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-semibold text-slate-950 sm:text-2xl">
                    {activeRoute?.route_code || t("driver.waiting_assignment", "Waiting Assignment")}
                  </h3>
                  {activeRoute ? <StatusPill value={activeRoute.route_status} /> : null}
                </div>
                <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-700">
                  {activeRoute
                    ? t("driver.route_detail_desc", "Review route metrics and stop order before confirming pickup completion.")
                    : t("driver.no_assigned_route", "No route has been assigned yet. Ask admin to assign one from the route detail page.")}
                </p>
              </div>

              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={handleStartRoute}
                  disabled={!activeRoute || activeRoute.route_status === "in_progress" || activeRoute.route_status === "completed" || submitting === "start"}
                  className="min-h-11 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  {submitting === "start"
                    ? t("common.processing", "Processing...")
                    : activeRoute?.route_status === "in_progress"
                    ? t("driver.route_in_progress", "Route In Progress")
                    : t("driver.start_route", "Start Route")}
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <StatTile compact label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={activeRoute?.vehicle_code || "-"} tone="teal" />
              <StatTile compact label={t("route_opt.cluster", "Cluster")} value={activeRoute?.cluster_code || "-"} tone="indigo" />
              <StatTile compact label={t("route_opt.distance", "Distance")} value={activeRoute ? `${activeRoute.total_distance_km} km` : "-"} tone="sky" />
              <StatTile compact label={t("driver.total_stops", "Total Stops")} value={routeStops.length} tone="amber" />
              <StatTile compact label={t("driver.completed", "Completed")} value={completedStops} tone="emerald" />
              <StatTile compact label={t("driver.remaining", "Remaining")} value={activeRoute ? remainingStops : 0} tone="rose" />
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                <span>{t("driver.progress", "Progress")}</span>
                <span>{progressPercent}%</span>
              </div>
              <div className="mt-2 h-2.5 rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </ContentCard>

          <ContentCard>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
                  {t("driver.stop_timeline", "Stop Timeline")}
                </p>
                <h3 className="mt-1 text-xl font-semibold text-slate-950">
                  {t("driver.stop_timeline_title", "Pickup Stop Order")}
                </h3>
              </div>
              <p className="text-sm font-semibold text-slate-600">
                {t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: routeStops.length })}
              </p>
            </div>

            <RouteTimeline
              stops={routeStops}
              nextStop={nextStop}
              t={t}
              onNavigateStop={openStopNavigation}
            />
          </ContentCard>
        </div>

        <div className="order-first space-y-3 xl:order-none">
          <ContentCard className="border-teal-400">
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
              {t("driver.next_stop", "Next Stop")}
            </p>
            <p className="mt-2 text-xl font-semibold leading-tight text-slate-950">
              {nextStop?.node_name || t("driver.no_pending_stop", "No pending stop")}
            </p>
            <p className="text-sm font-semibold text-slate-600">
              {nextStop?.node_code || t("driver.route_clear", "Current route is clear")}
            </p>
            <p className="mt-2 text-sm leading-5 text-slate-700">
              {nextStop?.location || "-"}
            </p>
            <div className="mt-3 grid gap-1.5 text-xs font-semibold text-slate-600">
              <span>{t("route_opt.distance", "Distance")}: {nextStop ? `${nextStop.distance_from_prev_km} km` : "-"}</span>
              <span>{t("driver.stop_order", "Stop Order")}: {nextStop?.stop_order || "-"}</span>
            </div>
          </ContentCard>

          <ContentCard className="relative z-0 overflow-hidden p-0">
            <RouteExecutionMap routeDetail={activeRoute} compact progressMode="manual" />
          </ContentCard>

          <ContentCard>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t("driver.quick_actions", "Quick Actions")}
            </p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                onClick={() => openStopNavigation(nextStop)}
                disabled={!nextStop}
                className="min-h-11 rounded-xl bg-blue-400 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {t("driver.navigate", "Navigate")}
              </button>
              <button
                type="button"
                onClick={handleConfirmPickup}
                disabled={submitting === "confirm" || !nextStop}
                className="min-h-11 rounded-xl border border-slate-400 bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              >
                {submitting === "confirm" ? t("common.processing", "Processing...") : t("driver.confirm_pickup", "Confirm Pickup")}
              </button>
              <button
                type="button"
                onClick={() => setIssueMode(activeRoute?.route_status === "in_progress" ? "interrupt" : "reject")}
                disabled={!activeRoute || (!canReject && !canInterrupt)}
                className="min-h-11 rounded-xl border border-rose-800 bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {activeRoute?.route_status === "in_progress"
                  ? t("driver.emergency_button", "Emergency Stop")
                  : t("driver.reject_button", "Cannot Take Route")}
              </button>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {t("driver.route_progress", "Route Progress")}
            </p>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between text-sm text-slate-700">
                <span>{t("driver.completed", "Completed")}</span>
                <span className="font-semibold text-slate-900">{completedStops}</span>
              </div>
              <div className="flex items-center justify-between text-sm text-slate-700">
                <span>{t("driver.remaining", "Remaining")}</span>
                <span className="font-semibold text-slate-900">{activeRoute ? remainingStops : 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm text-slate-700">
                <span>{t("driver.driver_code", "Driver Code")}</span>
                <span className="font-semibold text-slate-900">{dashboard?.driver?.driver_code || "-"}</span>
              </div>
            </div>
          </ContentCard>
        </div>
      </div>
    )
  })()

  return (
    <DriverLayout
      brand={t("driver.workspace", "Driver Workspace")}
      accountLabel={t("driver.account_label", "Operational Driver")}
      menu={DRIVER_MENU}
    >
      {issueMode && (
        <IssueModal
          mode={issueMode}
          onClose={() => setIssueMode("")}
          onSubmit={handleIssueSubmit}
          loading={submitting === issueMode}
        />
      )}

      <div className="space-y-3">
        <section className="rounded-2xl border border-slate-300 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
                {t("driver.overview_label", "Daily Route Overview")}
              </p>
              <h2 className="mt-1 text-xl font-semibold leading-tight text-slate-950 sm:text-2xl">
                {activePanel === "dashboard"
                  ? t("common.dashboard", "Dashboard")
                  : activePanel === "route"
                  ? t("driver.route_detail", "Route Detail")
                  : activePanel === "history"
                  ? t("driver.history_title", "Route History")
                  : activePanel === "notifications"
                  ? t("common.notifications", "Notifications")
                  : t("driver.profile_title", "Driver Profile")}
              </h2>
              {activePanel === "dashboard" ? (
                <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-700">
                  {t("driver.overview_desc", "Review your assigned route, monitor the next pickup stop, and report urgent issues from one workspace.")}
                </p>
              ) : null}
            </div>
            {availableServiceDates.length > 0 ? (
              <label className="relative block w-full max-w-xs">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {t("driver.service_date", "Service Date")}
                </span>
                <input
                  type="search"
                  value={serviceDateSearch}
                  onChange={(event) => handleServiceDateSearchChange(event.target.value)}
                  onFocus={() => setServiceDateSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setServiceDateSearchOpen(false), 120)}
                  onKeyDown={handleServiceDateKeyDown}
                  placeholder={t("driver.search_service_date", "Search service date")}
                  className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                />
                {serviceDateSearchOpen ? (
                  <div className="absolute right-0 z-20 mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-slate-300 bg-white p-1.5 shadow-2xl">
                    {filteredServiceDates.length ? (
                      filteredServiceDates.map((date) => (
                        <button
                          key={date}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => selectServiceDate(date)}
                          className={`flex min-h-10 w-full items-center rounded-xl px-3 text-left text-sm font-semibold transition ${
                            date === selectedServiceDate
                              ? "bg-teal-700 text-white"
                              : "text-slate-700 hover:bg-teal-50 hover:text-teal-900"
                          }`}
                        >
                          {date}
                        </button>
                      ))
                    ) : (
                      <p className="px-3 py-3 text-sm font-semibold text-slate-500">
                        {t("common.no_data", "No data")}
                      </p>
                    )}
                  </div>
                ) : null}
              </label>
            ) : null}
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => window.location.reload()}
          onClose={() => setError("")}
        />

        {notice ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        ) : null}

        {panelContent}
      </div>
    </DriverLayout>
  )
}

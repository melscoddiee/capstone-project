import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import NoticeBanner from "../../components/ui/NoticeBanner"
import Select from "../../components/ui/Select"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import {
  LOW_EGRESS_DISABLE_MONITORING_REALTIME,
  LOW_EGRESS_MODE_ENABLED,
  LOW_EGRESS_MONITORING_POLL_INTERVAL_MS,
  LOW_EGRESS_NOTICE,
} from "../../lib/egressMode"
import { getRouteMonitoring } from "../../lib/routeApi"
import { supabase } from "../../lib/supabase"

function formatDateTime(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleString(language === "id" ? "id-ID" : "en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function minutesToText(value, language) {
  if (!value && value !== 0) return "-"
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  if (language === "id") {
    return hours > 0 ? `${hours}j ${minutes}m` : `${minutes}m`
  }
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function StatusBadge({ value, t }) {
  const tones = {
    optimized: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-rose-100 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {t(`status.${value}`, value ? value.replaceAll("_", " ") : "-")}
    </span>
  )
}

function IssueBadge({ route, t }) {
  if (!route.issue_count) return null

  const classes =
    route.latest_issue_severity === "high"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : "border-amber-200 bg-amber-50 text-amber-700"

  return (
    <span className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${classes}`}>
      {t("issue.route_has_issue", "{count} issue(s)", { count: route.issue_count })}
    </span>
  )
}

function SummaryCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200",
    sky: "border-sky-200",
    amber: "border-amber-200",
    emerald: "border-emerald-200",
  }

  return (
    <div className={`rounded-[24px] border bg-white p-5 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-[28px] font-semibold leading-none text-slate-900">{value}</p>
      {hint ? <p className="mt-2 text-sm text-slate-500">{hint}</p> : null}
    </div>
  )
}

function EvidenceGallery({ title, images = [], helper = "" }) {
  if (!images.length) return null

  return (
    <div className="rounded-[20px] border border-slate-200 bg-white px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{title}</p>
      {helper ? <p className="mt-2 text-sm text-slate-500">{helper}</p> : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {images.map((imageUrl, index) => (
          <a
            key={`${imageUrl}-${index}`}
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition hover:border-teal-300"
          >
            <img src={imageUrl} alt={`${title} ${index + 1}`} className="h-32 w-full object-cover" />
          </a>
        ))}
      </div>
    </div>
  )
}

export default function RouteMonitoringPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || "")
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all")
  const [searchText, setSearchText] = useState(searchParams.get("q") || "")
  const assignmentFilter = searchParams.get("assignment") || "all"
  const [selectedRouteId, setSelectedRouteId] = useState("")
  const realtimeRefreshTimeoutRef = useRef(null)

  const loadMonitoring = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const result = await getRouteMonitoring(selectedServiceDate || undefined)
      setPayload(result)
    } catch (err) {
      setError(
        err.message ||
          t("monitoring.load_error", "Failed to load route monitoring data.")
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedServiceDate, t])

  useEffect(() => {
    void loadMonitoring()
  }, [loadMonitoring])

  useEffect(() => {
    if (LOW_EGRESS_DISABLE_MONITORING_REALTIME) {
      return undefined
    }

    // NOTE: Realtime monitoring is temporarily disabled in low-egress mode before upgrade.
    const scheduleRefresh = () => {
      if (realtimeRefreshTimeoutRef.current) {
        window.clearTimeout(realtimeRefreshTimeoutRef.current)
      }
      realtimeRefreshTimeoutRef.current = window.setTimeout(() => {
        void loadMonitoring({ silent: true })
      }, 500)
    }

    const channel = supabase
      .channel("route-monitoring-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "driver_locations",
        },
        (payload) => {
          const routeId = payload?.new?.route_id || payload?.old?.route_id
          if (!routeId) return

          setPayload((current) => {
            if (!current?.routes?.length) return current
            const hasMatchingRoute = current.routes.some((route) => route.route_id === routeId)
            if (!hasMatchingRoute) return current

            return {
              ...current,
              routes: current.routes.map((route) =>
                route.route_id === routeId
                  ? {
                      ...route,
                      latest_location: payload.new
                        ? {
                            latitude: payload.new.latitude,
                            longitude: payload.new.longitude,
                            heading: payload.new.heading,
                            speed_kph: payload.new.speed_kph,
                            source: payload.new.source,
                            recorded_at: payload.new.recorded_at,
                            updated_at: payload.new.updated_at,
                          }
                        : route.latest_location,
                    }
                  : route
              ),
            }
          })
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "routes",
        },
        () => {
          scheduleRefresh()
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "route_stops",
        },
        () => {
          scheduleRefresh()
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "stop_executions",
        },
        () => {
          scheduleRefresh()
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "issues",
        },
        () => {
          scheduleRefresh()
        }
      )
      .subscribe()

    return () => {
      if (realtimeRefreshTimeoutRef.current) {
        window.clearTimeout(realtimeRefreshTimeoutRef.current)
      }
      void supabase.removeChannel(channel)
    }
  }, [loadMonitoring])

  useEffect(() => {
    if (!LOW_EGRESS_MODE_ENABLED || LOW_EGRESS_MONITORING_POLL_INTERVAL_MS <= 0) {
      return undefined
    }

    const intervalId = window.setInterval(() => {
      void loadMonitoring({ silent: true })
    }, LOW_EGRESS_MONITORING_POLL_INTERVAL_MS)

    return () => window.clearInterval(intervalId)
  }, [loadMonitoring])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)
    if (selectedServiceDate) {
      nextParams.set("date", selectedServiceDate)
    } else {
      nextParams.delete("date")
    }
    if (statusFilter && statusFilter !== "all") {
      nextParams.set("status", statusFilter)
    } else {
      nextParams.delete("status")
    }
    if (assignmentFilter && assignmentFilter !== "all") {
      nextParams.set("assignment", assignmentFilter)
    } else {
      nextParams.delete("assignment")
    }
    if (searchText.trim()) {
      nextParams.set("q", searchText.trim())
    } else {
      nextParams.delete("q")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [assignmentFilter, searchParams, searchText, selectedServiceDate, setSearchParams, statusFilter])

  const routes = useMemo(() => payload?.routes || [], [payload?.routes])
  const availableServiceDates = useMemo(
    () => payload?.available_service_dates || [],
    [payload?.available_service_dates]
  )

  const filteredRoutes = useMemo(() => {
    const query = searchText.trim().toLowerCase()
    return routes.filter((route) => {
      if (statusFilter !== "all" && route.route_status !== statusFilter) {
        return false
      }
      if (
        assignmentFilter === "unassigned" &&
        route.driver_code &&
        route.driver_code !== "-" &&
        route.driver_name &&
        route.driver_name !== "-"
      ) {
        return false
      }
      if (!query) return true
      return [
        route.route_code,
        route.cluster_code,
        route.area_label,
        route.vehicle_code,
        route.driver_code,
        route.driver_name,
        route.next_stop_code,
        route.next_stop_name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [assignmentFilter, routes, searchText, statusFilter])

  const selectedRoute =
    filteredRoutes.find((route) => route.route_id === selectedRouteId) || filteredRoutes[0] || null
  const routeMonitoringSnapshot = useMemo(() => {
    const nextRecommendedStep = !selectedServiceDate
      ? "Select Service Date"
      : loading
        ? "Wait for monitoring data"
        : filteredRoutes.length > 0
          ? "Review Route Table"
          : "Adjust Filters or Service Date"

    return {
      pageTitle: "Route Monitoring",
      visibleActions: [
        "Select Service Date",
        "Filter Routes",
        "Open Route Detail",
        "Refresh Monitoring",
      ],
      summaryCards: [
        { label: "Total Routes", value: payload?.summary?.total_routes ?? 0 },
        { label: "Pending Confirmation", value: payload?.summary?.pending_driver_confirmation ?? 0 },
        { label: "In Progress", value: payload?.summary?.in_progress ?? 0 },
        { label: "Active Issues", value: payload?.summary?.active_issues ?? 0 },
      ],
      pageState: {
        status: error
          ? "error"
          : loading
            ? "loading"
            : filteredRoutes.length > 0
              ? "ready"
              : "empty",
        loading,
        refreshing,
        error: error || "",
      },
      pageData: {
        serviceDate: selectedServiceDate || null,
        totalRoutes: payload?.summary?.total_routes ?? 0,
        visibleRoutes: filteredRoutes.length,
        inProgressRoutes: payload?.summary?.in_progress ?? 0,
        activeIssues: payload?.summary?.active_issues ?? 0,
        selectedRouteCode: selectedRoute?.route_code || null,
        selectedRouteStatus: selectedRoute?.route_status || null,
        selectedDriver: selectedRoute?.driver_name || selectedRoute?.driver_code || null,
        nextRecommendedStep,
      },
    }
  }, [
    error,
    filteredRoutes.length,
    loading,
    payload?.summary?.active_issues,
    payload?.summary?.in_progress,
    payload?.summary?.pending_driver_confirmation,
    payload?.summary?.total_routes,
    refreshing,
    selectedRoute?.driver_code,
    selectedRoute?.driver_name,
    selectedRoute?.route_code,
    selectedRoute?.route_status,
    selectedServiceDate,
  ])
  useRegisterPageSnapshot(routeMonitoringSnapshot)

  useEffect(() => {
    if (selectedRoute?.route_id && selectedRoute.route_id !== selectedRouteId) {
      setSelectedRouteId(selectedRoute.route_id)
    }
  }, [selectedRoute?.route_id, selectedRouteId])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("monitoring.title", "Route Monitoring")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t(
                  "monitoring.subtitle",
                  "Monitor routes that are ready for dispatch, waiting for driver confirmation, or already running in the field. Use this page as the operational control tower for one selected service date."
                )}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[360px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("monitoring.service_date", "Service Date")}
                </label>
                <Select
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-12 w-full rounded-2xl px-4 text-sm"
                >
                  <option value="">{t("monitoring.all_dates", "All Available Dates")}</option>
                  {availableServiceDates.map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {serviceDate}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <Button onClick={() => loadMonitoring({ silent: true })} loading={refreshing}>
                  {t("monitoring.refresh", "Refresh Monitoring")}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadMonitoring()}
          onClose={() => setError("")}
        />

        {LOW_EGRESS_MODE_ENABLED ? (
          <NoticeBanner
            message={`${LOW_EGRESS_NOTICE} Route monitoring now uses slower background refresh instead of Supabase realtime.`}
            tone="info"
          />
        ) : null}

        {loading ? (
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t("monitoring.loading", "Loading route monitoring data...")}
          </div>
        ) : null}

        {payload?.tracking_config ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Tracking mode <span className="font-semibold text-slate-900">{payload.tracking_config.mode}</span>
            {" · "}
            update interval {payload.tracking_config.interval_seconds}s
            {payload.tracking_config.dev_mode ? " · dev-safe mode is active" : " · production tracking mode"}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label={t("monitoring.total_routes", "Total Routes")}
            value={payload?.summary?.total_routes ?? 0}
            hint={t("monitoring.total_routes_hint", "Operational routes currently visible for the selected date.")}
          />
          <SummaryCard
            label={t("monitoring.pending_confirmation", "Pending Confirmation")}
            value={payload?.summary?.pending_driver_confirmation ?? 0}
            hint={t("monitoring.pending_confirmation_hint", "Routes that still need driver confirmation before execution.")}
            tone="amber"
          />
          <SummaryCard
            label={t("monitoring.in_progress", "In Progress")}
            value={payload?.summary?.in_progress ?? 0}
            hint={t("monitoring.in_progress_hint", "Routes that are currently being executed in the field.")}
            tone="sky"
          />
          <SummaryCard
            label={t("issue.active_issues", "Active Issues")}
            value={payload?.summary?.active_issues ?? 0}
            hint={t("issue.active_issues_hint", "Routes with driver-reported emergency or rejection notes.")}
            tone="amber"
          />
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)]">
          <div className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  {t("monitoring.route_board", "Route Board")}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t(
                    "monitoring.route_board_desc",
                    "Review active routes, field progress, next stop context, and dispatch readiness in one operational table."
                  )}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    {t("monitoring.route_status", "Route Status")}
                  </label>
                  <Select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="h-11 w-full rounded-2xl px-4 text-sm"
                  >
                    <option value="all">{t("monitoring.status_all", "All Statuses")}</option>
                    <option value="pending_driver_confirmation">{t("status.pending_driver_confirmation", "Pending Driver Confirmation")}</option>
                    <option value="optimized">{t("status.optimized", "Optimized")}</option>
                    <option value="confirmed">{t("status.confirmed", "Confirmed")}</option>
                    <option value="in_progress">{t("status.in_progress", "In Progress")}</option>
                    <option value="completed">{t("status.completed", "Completed")}</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                    {t("common.search", "Search")}
                  </label>
                  <Input
                    value={searchText}
                    onChange={(event) => setSearchText(event.target.value)}
                    placeholder={t("monitoring.search_placeholder", "Search route, driver, vehicle, cluster, area, or next stop")}
                    className="rounded-2xl border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_route", "Route")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_driver", "Driver")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_vehicle", "Vehicle")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_status", "Status")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_progress", "Progress")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_next_stop", "Next Stop")}</th>
                      <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRoutes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                          {t("monitoring.empty", "No route matches the selected monitoring filters.")}
                        </td>
                      </tr>
                    ) : (
                      filteredRoutes.map((route) => (
                        <tr
                          key={route.route_id}
                          className={`cursor-pointer transition hover:bg-slate-50 ${selectedRouteId === route.route_id ? "bg-teal-50/50" : "bg-white"}`}
                          onClick={() => setSelectedRouteId(route.route_id)}
                        >
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{route.route_code}</p>
                            <p className="text-xs text-slate-500">{route.cluster_code} · {route.area_label}</p>
                            <IssueBadge route={route} t={t} />
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.driver_name}</p>
                            <p className="text-xs text-slate-500">{route.driver_code}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{route.vehicle_code}</td>
                          <td className="px-4 py-3">
                            <StatusBadge value={route.route_status} t={t} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="w-36">
                              <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>{route.completed_stops}/{route.total_stops}</span>
                                <span>{Math.round((route.progress_ratio || 0) * 100)}%</span>
                              </div>
                              <div className="mt-2 h-2 rounded-full bg-slate-100">
                                <div
                                  className="h-2 rounded-full bg-teal-500"
                                  style={{ width: `${Math.min(100, Math.round((route.progress_ratio || 0) * 100))}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.next_stop_code}</p>
                            <p className="text-xs text-slate-500">{route.next_stop_name}</p>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                navigate(`/admin/route/${route.route_id}?run=${route.run_code}&focus=map`)
                              }}
                              className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                            >
                              {t("monitoring.view_detail", "View Detail")}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
            <h2 className="text-xl font-semibold text-slate-900">
              {t("monitoring.live_focus", "Live Route Focus")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "monitoring.live_focus_desc",
                "Select one route from the monitoring table to review the most important field indicators before opening the full route detail page."
              )}
            </p>

            {!selectedRoute ? (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-sm text-slate-500">
                {t("monitoring.no_selected_route", "No route is currently selected from the monitoring board.")}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-[22px] border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                        {t("monitoring.focus_route", "Focused Route")}
                      </p>
                      <p className="mt-2 text-xl font-semibold text-slate-900">{selectedRoute.route_code}</p>
                      <p className="mt-1 text-sm text-slate-500">{selectedRoute.cluster_code} · {selectedRoute.area_label}</p>
                    </div>
                    <StatusBadge value={selectedRoute.route_status} t={t} />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[20px] border border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t("monitoring.driver_vehicle", "Driver & Vehicle")}</p>
                    <p className="mt-2 font-semibold text-slate-900">{selectedRoute.driver_name}</p>
                    <p className="text-sm text-slate-500">{selectedRoute.driver_code} · {selectedRoute.vehicle_code}</p>
                  </div>
                  <div className="rounded-[20px] border border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t("monitoring.next_stop", "Next Stop")}</p>
                    <p className="mt-2 font-semibold text-slate-900">{selectedRoute.next_stop_code}</p>
                    <p className="text-sm text-slate-500">{selectedRoute.next_stop_name}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      {t("monitoring.next_stop_eta", "ETA")}: {formatDateTime(selectedRoute.next_stop_eta, language)}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">
                      Live update: {selectedRoute.latest_location?.recorded_at ? formatDateTime(selectedRoute.latest_location.recorded_at, language) : "-"}
                    </p>
                  </div>
                </div>

                <div className="rounded-[20px] border border-slate-200 bg-white px-4 py-4">
                  <div className="flex items-center justify-between text-sm text-slate-500">
                    <span>{t("monitoring.stop_progress", "Stop Progress")}</span>
                    <span>{selectedRoute.completed_stops}/{selectedRoute.total_stops}</span>
                  </div>
                  <div className="mt-3 h-3 rounded-full bg-slate-100">
                    <div
                      className="h-3 rounded-full bg-teal-500"
                      style={{ width: `${Math.min(100, Math.round((selectedRoute.progress_ratio || 0) * 100))}%` }}
                    />
                  </div>
                </div>

                {selectedRoute.issue_count > 0 ? (
                  <div className="rounded-[20px] border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">
                    <p className="font-semibold">
                      {t("issue.latest_driver_issue", "Latest Driver Issue")}
                    </p>
                    <p className="mt-2 leading-6">
                      {selectedRoute.latest_issue_note || "-"}
                    </p>
                    <p className="mt-2 text-xs text-rose-600/80">
                      {selectedRoute.latest_issue_type || "-"} · {selectedRoute.latest_issue_reported_by || "-"}
                    </p>
                  </div>
                ) : null}

                {selectedRoute.latest_stop_proof_photo_url ? (
                  <EvidenceGallery
                    title={t("monitoring.latest_pickup_proof", "Latest Pickup Proof")}
                    images={[selectedRoute.latest_stop_proof_photo_url]}
                    helper={`${selectedRoute.latest_stop_code || "-"} · ${selectedRoute.latest_stop_name || "-"} · ${formatDateTime(selectedRoute.latest_stop_completed_at, language)}`}
                  />
                ) : null}

                {selectedRoute.latest_issue_photo_urls?.length ? (
                  <EvidenceGallery
                    title={t("monitoring.latest_issue_proof", "Latest Issue Photo")}
                    images={selectedRoute.latest_issue_photo_urls}
                    helper={`${selectedRoute.latest_issue_type || "-"} · ${formatDateTime(selectedRoute.latest_issue_reported_at, language)}`}
                  />
                ) : null}

                <div className="grid gap-3 sm:grid-cols-3">
                  <SummaryCard
                    label={t("monitoring.remaining_stops", "Remaining Stops")}
                    value={selectedRoute.remaining_stops}
                    hint={t("monitoring.remaining_stops_hint", "Stops still waiting for driver completion updates.")}
                    tone="amber"
                  />
                  <SummaryCard
                    label={t("monitoring.distance", "Distance")}
                    value={`${selectedRoute.total_distance_km} km`}
                    hint={t("monitoring.distance_hint", "Estimated route travel distance from optimization output.")}
                    tone="sky"
                  />
                  <SummaryCard
                    label={t("monitoring.duration", "Duration")}
                    value={minutesToText(selectedRoute.estimated_duration_min, language)}
                    hint={t("monitoring.duration_hint", "Estimated route duration before operational variances.")}
                    tone="emerald"
                  />
                </div>

                <Button onClick={() => navigate(`/admin/route/${selectedRoute.route_id}?run=${selectedRoute.run_code}&focus=map`)}>
                  {t("monitoring.open_route_detail", "Open Route Detail")}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

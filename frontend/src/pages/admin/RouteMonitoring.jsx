import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import DatePicker from "../../components/ui/DatePicker"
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

function PhaseBadge({ route }) {
  if (!route.driver_code || route.driver_code === "-" || !route.driver_name || route.driver_name === "-") {
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
        Needs Driver
      </span>
    )
  }

  if (route.issue_count > 0) {
    return (
      <span className="inline-flex rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
        Has Issue
      </span>
    )
  }

  if (route.route_status === "in_progress") {
    return (
      <span className="inline-flex rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
        Live
      </span>
    )
  }

  if (route.route_status === "pending_driver_confirmation") {
    return (
      <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
        Awaiting Confirm
      </span>
    )
  }

  if (route.route_status === "completed") {
    return (
      <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
        Done
      </span>
    )
  }

  return (
    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
      Planned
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

function SummaryCard({ label, value, hint, tone = "slate", active = false, onClick }) {
  const tones = {
    slate: "border-slate-200 bg-white",
    sky: "border-sky-200 bg-sky-50/60",
    amber: "border-amber-200 bg-amber-50/60",
    emerald: "border-emerald-200 bg-emerald-50/60",
    rose: "border-rose-200 bg-rose-50/60",
  }
  const className = `rounded-2xl border p-4 text-left transition ${tones[tone] || tones.slate} ${
    active ? "ring-2 ring-teal-300" : ""
  } ${onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-sm" : ""}`
  const content = (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold leading-none text-slate-900">{value}</p>
      {hint ? <p className="mt-2 text-xs leading-5 text-slate-500">{hint}</p> : null}
    </>
  )

  if (!onClick) return <div className={className}>{content}</div>

  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  )
}

function BoardTab({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
        active
          ? "border-teal-300 bg-teal-50 text-teal-800"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      <span className="truncate">{label}</span>
      <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white text-teal-700" : "bg-slate-100 text-slate-500"}`}>
        {count}
      </span>
    </button>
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

const ROUTES_PAGE_SIZE = 20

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
  const [boardView, setBoardView] = useState(searchParams.get("view") || "attention")
  const [selectedRouteId, setSelectedRouteId] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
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
    if (boardView && boardView !== "all") {
      nextParams.set("view", boardView)
    } else {
      nextParams.delete("view")
    }
    if (searchText.trim()) {
      nextParams.set("q", searchText.trim())
    } else {
      nextParams.delete("q")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [boardView, searchParams, searchText, selectedServiceDate, setSearchParams, statusFilter])

  const routes = useMemo(() => payload?.routes || [], [payload?.routes])
  const routeStats = useMemo(() => {
    const isUnassigned = (route) =>
      !route.driver_code || route.driver_code === "-" || !route.driver_name || route.driver_name === "-"
    const needsAttention = (route) =>
      isUnassigned(route) ||
      route.issue_count > 0 ||
      route.route_status === "pending_driver_confirmation"

    return {
      all: routes.length,
      attention: routes.filter(needsAttention).length,
      unassigned: routes.filter(isUnassigned).length,
      dispatch: routes.filter((route) => route.route_status === "pending_driver_confirmation").length,
      live: routes.filter((route) => route.route_status === "in_progress").length,
      completed: routes.filter((route) => route.route_status === "completed").length,
      issues: routes.filter((route) => route.issue_count > 0).length,
    }
  }, [routes])

  const filteredRoutes = useMemo(() => {
    const query = searchText.trim().toLowerCase()
    return routes.filter((route) => {
      const isUnassigned =
        !route.driver_code || route.driver_code === "-" || !route.driver_name || route.driver_name === "-"
      const needsAttention =
        isUnassigned ||
        route.issue_count > 0 ||
        route.route_status === "pending_driver_confirmation"

      if (boardView === "attention" && !needsAttention) return false
      if (boardView === "unassigned" && !isUnassigned) return false
      if (boardView === "dispatch" && route.route_status !== "pending_driver_confirmation") return false
      if (boardView === "live" && route.route_status !== "in_progress") return false
      if (boardView === "completed" && route.route_status !== "completed") return false
      if (boardView === "issues" && !route.issue_count) return false

      if (statusFilter !== "all" && route.route_status !== statusFilter) {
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
  }, [boardView, routes, searchText, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRoutes.length / ROUTES_PAGE_SIZE))
  const pageStartIndex = (currentPage - 1) * ROUTES_PAGE_SIZE
  const paginatedRoutes = useMemo(
    () => filteredRoutes.slice(pageStartIndex, pageStartIndex + ROUTES_PAGE_SIZE),
    [filteredRoutes, pageStartIndex]
  )
  const visibleStart = filteredRoutes.length ? pageStartIndex + 1 : 0
  const visibleEnd = Math.min(pageStartIndex + paginatedRoutes.length, filteredRoutes.length)

  const selectedRoute =
    paginatedRoutes.find((route) => route.route_id === selectedRouteId) || paginatedRoutes[0] || null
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
        visibleRoutes: paginatedRoutes.length,
        filteredRoutes: filteredRoutes.length,
        currentPage,
        totalPages,
        boardView,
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
    boardView,
    currentPage,
    filteredRoutes.length,
    loading,
    paginatedRoutes.length,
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
    totalPages,
  ])
  useRegisterPageSnapshot(routeMonitoringSnapshot)

  useEffect(() => {
    setCurrentPage(1)
  }, [boardView, selectedServiceDate, searchText, statusFilter])

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  useEffect(() => {
    if (selectedRoute?.route_id && selectedRoute.route_id !== selectedRouteId) {
      setSelectedRouteId(selectedRoute.route_id)
    }
  }, [selectedRoute?.route_id, selectedRouteId])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("monitoring.title", "Route Monitoring")}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {t("monitoring.subtitle_short", "Prioritize routes that need action.")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[260px_180px_190px]">
              <div className="min-w-0">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("monitoring.service_date", "Service Date")}
                </label>
                <DatePicker
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-11 w-full rounded-xl px-4 text-sm"
                />
              </div>
              <div className="flex min-w-0 items-end">
                <Button
                  onClick={() => setSelectedServiceDate("")}
                  className="h-11 whitespace-nowrap bg-slate-700 px-4 py-0 text-sm font-semibold leading-none hover:bg-slate-800"
                >
                  {t("monitoring.all_dates", "All Dates")}
                </Button>
              </div>
              <div className="flex min-w-0 items-end sm:col-span-2 lg:col-span-1">
                <Button
                  onClick={() => loadMonitoring({ silent: true })}
                  loading={refreshing}
                  className="h-11 whitespace-nowrap px-4 py-0 text-sm font-semibold leading-none"
                >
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

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <SummaryCard
            label={t("monitoring.total_routes", "Total")}
            value={payload?.summary?.total_routes ?? 0}
            active={boardView === "all"}
            onClick={() => setBoardView("all")}
          />
          <SummaryCard
            label={t("monitoring.needs_attention", "Attention")}
            value={routeStats.attention}
            tone={routeStats.attention ? "amber" : "slate"}
            active={boardView === "attention"}
            onClick={() => setBoardView("attention")}
          />
          <SummaryCard
            label={t("monitoring.unassigned", "Unassigned")}
            value={routeStats.unassigned}
            tone={routeStats.unassigned ? "amber" : "slate"}
            active={boardView === "unassigned"}
            onClick={() => setBoardView("unassigned")}
          />
          <SummaryCard
            label={t("monitoring.pending_confirmation", "Pending Confirmation")}
            value={payload?.summary?.pending_driver_confirmation ?? 0}
            tone="amber"
            active={boardView === "dispatch"}
            onClick={() => setBoardView("dispatch")}
          />
          <SummaryCard
            label={t("monitoring.in_progress", "In Progress")}
            value={payload?.summary?.in_progress ?? 0}
            tone="sky"
            active={boardView === "live"}
            onClick={() => setBoardView("live")}
          />
          <SummaryCard
            label={t("issue.active_issues", "Issues")}
            value={payload?.summary?.active_issues ?? 0}
            tone={payload?.summary?.active_issues ? "rose" : "slate"}
            active={boardView === "issues"}
            onClick={() => setBoardView("issues")}
          />
        </section>

        <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.55fr)]">
          <div className="self-start rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80 xl:sticky xl:top-6">
            <div className="space-y-4">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <h2 className="text-xl font-semibold text-slate-900">
                  {t("monitoring.route_board", "Route Board")}
                </h2>
                {payload?.tracking_config ? (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500">
                    {payload.tracking_config.mode} / {payload.tracking_config.interval_seconds}s
                  </span>
                ) : null}
              </div>

              <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
                <BoardTab active={boardView === "attention"} label={t("monitoring.needs_attention", "Attention")} count={routeStats.attention} onClick={() => setBoardView("attention")} />
                <BoardTab active={boardView === "unassigned"} label={t("monitoring.unassigned", "Unassigned")} count={routeStats.unassigned} onClick={() => setBoardView("unassigned")} />
                <BoardTab active={boardView === "dispatch"} label={t("monitoring.dispatch", "Dispatch")} count={routeStats.dispatch} onClick={() => setBoardView("dispatch")} />
                <BoardTab active={boardView === "live"} label={t("monitoring.live", "Live")} count={routeStats.live} onClick={() => setBoardView("live")} />
                <BoardTab active={boardView === "issues"} label={t("monitoring.issues", "Issues")} count={routeStats.issues} onClick={() => setBoardView("issues")} />
                <BoardTab active={boardView === "all"} label={t("common.all", "All")} count={routeStats.all} onClick={() => setBoardView("all")} />
              </div>

              <div className="grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {t("monitoring.route_status", "Route Status")}
                  </label>
                  <Select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="h-11 w-full rounded-xl px-4 text-sm"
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
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {t("common.search", "Search")}
                  </label>
                  <Input
                    value={searchText}
                    onChange={(event) => setSearchText(event.target.value)}
                    placeholder={t("monitoring.search_placeholder", "Search route, driver, vehicle, cluster, area, or next stop")}
                    className="h-11 rounded-xl border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 max-h-[640px] overflow-auto rounded-2xl border border-slate-200">
              <div className="min-w-full overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500 shadow-[0_1px_0_rgba(148,163,184,0.28)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_route", "Route")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_assignment", "Assignment")}</th>
                      <th className="px-4 py-3 font-medium">{t("monitoring.col_phase", "Phase")}</th>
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
                          {t("monitoring.empty", "No routes match this view.")}
                        </td>
                      </tr>
                    ) : (
                      paginatedRoutes.map((route) => (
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
                            <p className="text-xs text-slate-500">{route.driver_code} · {route.vehicle_code}</p>
                          </td>
                          <td className="px-4 py-3"><PhaseBadge route={route} /></td>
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

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <p>
                {visibleStart}-{visibleEnd} of {filteredRoutes.length}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage <= 1}
                  className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="min-w-20 text-center text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {currentPage}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={currentPage >= totalPages}
                  className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
            <h2 className="text-xl font-semibold text-slate-900">
              {t("monitoring.live_focus", "Route Focus")}
            </h2>

            {!selectedRoute ? (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-sm text-slate-500">
                {t("monitoring.no_selected_route", "No route is currently selected from the monitoring board.")}
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                        {t("monitoring.focus_route", "Focused Route")}
                      </p>
                      <p className="mt-2 text-xl font-semibold text-slate-900">{selectedRoute.route_code}</p>
                      <p className="mt-1 text-sm text-slate-500">{selectedRoute.cluster_code} · {selectedRoute.area_label}</p>
                    </div>
                    <StatusBadge value={selectedRoute.route_status} t={t} />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{t("monitoring.driver_vehicle", "Driver & Vehicle")}</p>
                    <p className="mt-2 font-semibold text-slate-900">{selectedRoute.driver_name}</p>
                    <p className="text-sm text-slate-500">{selectedRoute.driver_code} · {selectedRoute.vehicle_code}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{t("monitoring.next_stop", "Next Stop")}</p>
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

                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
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
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">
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
                    tone="amber"
                  />
                  <SummaryCard
                    label={t("monitoring.distance", "Distance")}
                    value={`${selectedRoute.total_distance_km} km`}
                    tone="sky"
                  />
                  <SummaryCard
                    label={t("monitoring.duration", "Duration")}
                    value={minutesToText(selectedRoute.estimated_duration_min, language)}
                    tone="emerald"
                  />
                </div>

                <Button
                  onClick={() => navigate(`/admin/route/${selectedRoute.route_id}?run=${selectedRoute.run_code}&focus=map`)}
                  className="min-h-12 whitespace-nowrap px-4 py-3 text-center font-semibold leading-tight"
                >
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

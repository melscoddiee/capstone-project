import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import ClusterOverviewMap from "../../components/maps/ClusterOverviewMap"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { usePreferences } from "../../hooks/usePreferences"
import { getPickupJobs } from "../../lib/pickupApi"
import {
  getOptimizationRunByServiceDate,
  getOptimizationStatus,
  getRouteMonitoring,
} from "../../lib/routeApi"

const PRIORITY_RANK = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
}

const ROUTE_STATUS_RANK = {
  pending_driver_confirmation: 0,
  confirmed: 1,
  in_progress: 2,
  optimized: 3,
  completed: 4,
  cancelled: 5,
}

function formatDateOnly(value, language) {
  if (!value) return "-"
  return new Date(`${value}T00:00:00`).toLocaleDateString(
    language === "id" ? "id-ID" : "en-US",
    {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }
  )
}

function normalizeDate(value) {
  if (!value) return ""
  return String(value).slice(0, 10)
}

function buildFocusServiceDate({ latestRun, monitoringDates, pickupRows }) {
  const candidates = [
    latestRun?.service_date,
    ...(monitoringDates || []),
    ...pickupRows.map((row) => normalizeDate(row.service_date)),
  ]
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left))

  return candidates[0] || new Date().toISOString().slice(0, 10)
}

function compareByPriority(left, right) {
  const priorityGap =
    (PRIORITY_RANK[left.priority] ?? 99) - (PRIORITY_RANK[right.priority] ?? 99)

  if (priorityGap !== 0) return priorityGap

  return String(left.job_code || "").localeCompare(String(right.job_code || ""))
}

function compareRouteUrgency(left, right) {
  const statusGap =
    (ROUTE_STATUS_RANK[left.route_status] ?? 99) -
    (ROUTE_STATUS_RANK[right.route_status] ?? 99)

  if (statusGap !== 0) return statusGap

  return (
    new Date(right.updated_at || 0).getTime() - new Date(left.updated_at || 0).getTime()
  )
}

function IconButton({ children, onClick, tone = "primary" }) {
  const toneClass =
    tone === "secondary"
      ? "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      : "bg-teal-600 text-white hover:bg-teal-700"

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${toneClass}`}
    >
      {children}
    </button>
  )
}

function IconFrame({ children, tone = "slate" }) {
  const toneClass = {
    teal: "bg-teal-100 text-teal-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
    slate: "bg-slate-100 text-slate-700",
  }

  return (
    <span
      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${toneClass[tone] || toneClass.slate}`}
    >
      {children}
    </span>
  )
}

function StatCard({ label, value, hint, accent = "teal", icon }) {
  const accentClass = {
    teal: "from-teal-50 via-white to-white ring-teal-100",
    sky: "from-sky-50 via-white to-white ring-sky-100",
    amber: "from-amber-50 via-white to-white ring-amber-100",
    emerald: "from-emerald-50 via-white to-white ring-emerald-100",
    slate: "from-slate-50 via-white to-white ring-slate-100",
  }

  return (
    <div
      className={`rounded-[28px] bg-gradient-to-br p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ${accentClass[accent] || accentClass.slate}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 text-[30px] font-semibold leading-none text-slate-900">{value}</p>
        </div>
        {icon ? <IconFrame tone={accent}>{icon}</IconFrame> : null}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">{hint}</p>
    </div>
  )
}

function StatusPill({ label, tone = "slate" }) {
  const toneClass = {
    teal: "bg-teal-100 text-teal-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
    slate: "bg-slate-100 text-slate-700",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${toneClass[tone] || toneClass.slate}`}
    >
      {label}
    </span>
  )
}

function RunStatusBadge({ value, t }) {
  const toneMap = {
    queued: "amber",
    clustering: "amber",
    clustered: "sky",
    optimizing: "amber",
    running: "teal",
    partial_success: "sky",
    success: "emerald",
    failed: "rose",
  }

  return (
    <StatusPill
      label={t(`status.${value}`, value ? value.replaceAll("_", " ") : "-")}
      tone={toneMap[value] || "slate"}
    />
  )
}

function InsightCard({ title, icon, tone = "slate", action, children }) {
  return (
    <div
      className={`rounded-[26px] bg-white p-4 shadow-[0_18px_50px_rgba(15,23,42,0.05)] ring-1 ring-slate-200/80 ${
        action ? "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-[0_20px_55px_rgba(15,23,42,0.08)]" : ""
      }`}
      onClick={action}
      onKeyDown={(event) => {
        if (!action) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          action()
        }
      }}
      role={action ? "button" : undefined}
      tabIndex={action ? 0 : undefined}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconFrame tone={tone}>{icon}</IconFrame>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
        </div>
        {action ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              action()
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:text-slate-700"
            aria-label={title}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
              <path
                d="M7.5 5.75a.75.75 0 0 1 1.06-.02l4 3.85a.75.75 0 0 1 0 1.08l-4 3.85a.75.75 0 1 1-1.04-1.08L10.95 10 7.48 6.83a.75.75 0 0 1 .02-1.08Z"
                fill="currentColor"
              />
            </svg>
          </button>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}

function MiniBar({ value, colorClass = "bg-teal-500" }) {
  return (
    <div className="h-2 rounded-full bg-slate-100">
      <div
        className={`h-2 rounded-full ${colorClass}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

function PickupIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3 5.75A1.75 1.75 0 0 1 4.75 4h6.38c.6 0 1.16.3 1.48.8l1.02 1.56h1.62c.97 0 1.75.78 1.75 1.75v3.64a1 1 0 0 1-1 1h-.57a2.25 2.25 0 0 1-4.36 0H8.93a2.25 2.25 0 0 1-4.36 0H4a1 1 0 0 1-1-1V5.75Zm2.25 0a.25.25 0 0 0-.25.25v5.25h.57a2.25 2.25 0 0 1 4.36 0h1.14V5.5H5.25Zm8.15 2.11-.83-1.26v4.65h.5a2.25 2.25 0 0 1 4.36 0H17V8.11a.25.25 0 0 0-.25-.25h-3.35ZM7.25 12.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm7.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 2.75a6.25 6.25 0 0 0-6.25 6.25v2.12l-.78 1.57A1.25 1.25 0 0 0 4.09 14.5h11.82a1.25 1.25 0 0 0 1.12-1.81l-.78-1.57V9A6.25 6.25 0 0 0 10 2.75Zm0 14.5a2.24 2.24 0 0 0 2.12-1.5H7.88A2.24 2.24 0 0 0 10 17.25Z"
        fill="currentColor"
      />
    </svg>
  )
}

function RunIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M4 4.75A1.75 1.75 0 0 1 5.75 3h5.69c.46 0 .9.18 1.22.5l2.84 2.84c.32.32.5.76.5 1.22v7.69A1.75 1.75 0 0 1 14.25 17h-8.5A1.75 1.75 0 0 1 4 15.25V4.75Zm7.25-.19V7h2.44L11.25 4.56Zm-2.5 5.19a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Zm0 3a.75.75 0 0 0 0 1.5h2a.75.75 0 0 0 0-1.5h-2Z"
        fill="currentColor"
      />
    </svg>
  )
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3 10a1 1 0 0 1 1-1h2.02l1.15-2.87a.75.75 0 0 1 1.4.08l1.52 5.33 1.2-2.39A.75.75 0 0 1 11.96 9H16a1 1 0 1 1 0 2h-3.42l-1.9 3.79a.75.75 0 0 1-1.4-.12L7.64 8.9l-.44 1.1A1 1 0 0 1 6.27 11H4a1 1 0 0 1-1-1Z"
        fill="currentColor"
      />
    </svg>
  )
}

function VehicleIcon() {
  return <PickupIcon />
}

function AreaIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 2.75c-2.9 0-5.25 2.31-5.25 5.16 0 3.34 4.43 7.88 4.62 8.07a.9.9 0 0 0 1.26 0c.19-.19 4.62-4.73 4.62-8.07 0-2.85-2.35-5.16-5.25-5.16Zm0 7.25A2.09 2.09 0 1 1 10 5.82 2.09 2.09 0 0 1 10 10Z"
        fill="currentColor"
      />
    </svg>
  )
}

function ActivityIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 3a7 7 0 1 0 7 7 7 7 0 0 0-7-7Zm.75 3.25a.75.75 0 0 0-1.5 0v4.1c0 .2.08.4.22.54l2.5 2.5a.75.75 0 1 0 1.06-1.06l-2.28-2.28V6.25Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [pickupRows, setPickupRows] = useState([])
  const [monitoringPayload, setMonitoringPayload] = useState(null)
  const [optimizationStatus, setOptimizationStatus] = useState(null)
  const [latestRun, setLatestRun] = useState(null)
  const [selectedDashboardDate, setSelectedDashboardDate] = useState(
    searchParams.get("date") || ""
  )
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const [pickupResult, statusResult, monitoringResult] = await Promise.all([
        getPickupJobs(),
        getOptimizationStatus(),
        getRouteMonitoring(),
      ])

      setPickupRows(pickupResult || [])
      setOptimizationStatus(statusResult)
      setMonitoringPayload(monitoringResult)
    } catch (err) {
      setError(
        err.message ||
          t("dashboard.load_error", "Failed to load operational dashboard.")
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [t])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const availableServiceDates = useMemo(() => {
    return [
      ...new Set(
        [
          optimizationStatus?.latest_run?.service_date,
          ...(monitoringPayload?.available_service_dates || []),
          ...pickupRows.map((row) => normalizeDate(row.service_date)),
        ].filter(Boolean)
      ),
    ].sort((left, right) => right.localeCompare(left))
  }, [monitoringPayload?.available_service_dates, optimizationStatus?.latest_run?.service_date, pickupRows])

  useEffect(() => {
    const fallbackDate =
      availableServiceDates[0] ||
      buildFocusServiceDate({
        latestRun,
        monitoringDates: monitoringPayload?.available_service_dates || [],
        pickupRows,
      })

    if (!selectedDashboardDate && fallbackDate) {
      setSelectedDashboardDate(fallbackDate)
      return
    }

    if (
      selectedDashboardDate &&
      availableServiceDates.length > 0 &&
      !availableServiceDates.includes(selectedDashboardDate)
    ) {
      setSelectedDashboardDate(availableServiceDates[0])
    }
  }, [
    availableServiceDates,
    latestRun,
    monitoringPayload?.available_service_dates,
    pickupRows,
    selectedDashboardDate,
  ])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)
    if (selectedDashboardDate) {
      nextParams.set("date", selectedDashboardDate)
    } else {
      nextParams.delete("date")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [searchParams, selectedDashboardDate, setSearchParams])

  useEffect(() => {
    if (!selectedDashboardDate) {
      setLatestRun(null)
      return
    }

    let active = true

    async function loadRunForDate() {
      try {
        const runForDate = await getOptimizationRunByServiceDate(selectedDashboardDate)
        if (!active) return
        setLatestRun(runForDate || null)
      } catch {
        if (!active) return
        setLatestRun(null)
      }
    }

    void loadRunForDate()

    return () => {
      active = false
    }
  }, [selectedDashboardDate])

  const focusServiceDate = useMemo(
    () => selectedDashboardDate || availableServiceDates[0] || new Date().toISOString().slice(0, 10),
    [availableServiceDates, selectedDashboardDate]
  )

  const scopedPickupRows = useMemo(() => {
    const filtered = pickupRows.filter(
      (row) => normalizeDate(row.service_date) === focusServiceDate
    )
    return filtered.length > 0 ? filtered : pickupRows
  }, [focusServiceDate, pickupRows])

  const allRoutes = useMemo(() => monitoringPayload?.routes || [], [monitoringPayload?.routes])

  const scopedRoutes = useMemo(() => {
    const filtered = allRoutes.filter((route) => route.service_date === focusServiceDate)
    return filtered.length > 0 ? filtered : allRoutes
  }, [allRoutes, focusServiceDate])

  const latestRunClusters = useMemo(() => latestRun?.clusters || [], [latestRun])
  const latestRunRoutes = useMemo(() => latestRun?.routes || [], [latestRun])

  const activeVehicleCount = useMemo(
    () =>
      new Set(
        scopedRoutes
          .map((route) => route.vehicle_code)
          .filter((value) => value && value !== "-")
      ).size,
    [scopedRoutes]
  )

  const waitingPickupCount = useMemo(
    () =>
      scopedPickupRows.filter((row) =>
        ["waiting", "processing", "clustered"].includes(row.optimization_status)
      ).length,
    [scopedPickupRows]
  )

  const completedStops = useMemo(
    () => scopedRoutes.reduce((total, route) => total + (route.completed_stops || 0), 0),
    [scopedRoutes]
  )

  const totalStops = useMemo(
    () => scopedRoutes.reduce((total, route) => total + (route.total_stops || 0), 0),
    [scopedRoutes]
  )

  const pendingDriverCount = useMemo(
    () =>
      scopedRoutes.filter(
        (route) => route.route_status === "pending_driver_confirmation"
      ).length,
    [scopedRoutes]
  )

  const unassignedDriverCount = useMemo(
    () =>
      scopedRoutes.filter(
        (route) => !route.driver_code || route.driver_code === "-" || route.driver_name === "-"
      ).length,
    [scopedRoutes]
  )

  const inProgressCount = useMemo(
    () => scopedRoutes.filter((route) => route.route_status === "in_progress").length,
    [scopedRoutes]
  )

  const completedRouteCount = useMemo(
    () => scopedRoutes.filter((route) => route.route_status === "completed").length,
    [scopedRoutes]
  )

  const highPriorityWaitingCount = useMemo(
    () =>
      scopedPickupRows.filter(
        (row) =>
          ["high", "urgent"].includes(row.priority) &&
          ["waiting", "processing"].includes(row.optimization_status)
      ).length,
    [scopedPickupRows]
  )

  const routeCompletionRatio = useMemo(() => {
    if (scopedRoutes.length === 0) return 0
    return Math.round((completedRouteCount / scopedRoutes.length) * 100)
  }, [completedRouteCount, scopedRoutes.length])

  const attentionItems = useMemo(() => {
    const items = []

    if (optimizationStatus?.optimization_running) {
      items.push({
        key: "run",
        tone: "amber",
        title: t("dashboard.attention_running", "Optimization is still running"),
        description: t(
          "dashboard.attention_running_desc",
          "A background run is still processing. Open route optimization to monitor cluster and routing progress."
        ),
        actionLabel: t("dashboard.open_route_optimization", "Open Route Optimization"),
        action: () => navigate("/admin/route"),
      })
    }

    if (pendingDriverCount > 0) {
      items.push({
        key: "pending-driver",
        tone: "amber",
        title: t("dashboard.attention_pending_driver", "{count} routes are waiting for driver confirmation", {
          count: pendingDriverCount,
        }),
        description: t(
          "dashboard.attention_pending_driver_desc",
          "These routes are ready operationally, but still need a driver confirmation before field execution."
        ),
        actionLabel: t("dashboard.open_route_board", "Open Route Board"),
        action: () => navigate("/admin/monitoring"),
      })
    }

    if (unassignedDriverCount > 0) {
      items.push({
        key: "unassigned",
        tone: "sky",
        title: t("dashboard.attention_unassigned", "{count} routes do not have a driver yet", {
          count: unassignedDriverCount,
        }),
        description: t(
          "dashboard.attention_unassigned_desc",
          "Review route detail and assign the best available driver before dispatch."
        ),
        actionLabel: t("dashboard.open_route_board", "Open Route Board"),
        action: () => navigate("/admin/monitoring"),
      })
    }

    if (highPriorityWaitingCount > 0) {
      items.push({
        key: "priority-pickups",
        tone: "rose",
        title: t(
          "dashboard.attention_priority_pickups",
          "{count} high-priority pickups still need handling",
          { count: highPriorityWaitingCount }
        ),
        description: t(
          "dashboard.attention_priority_pickups_desc",
          "Keep these jobs visible so the team can move them into routing without delay."
        ),
        actionLabel: t("dashboard.open_pickup_board", "Open Pickup Board"),
        action: () => navigate("/admin/pickup"),
      })
    }

    return items.slice(0, 3)
  }, [
    highPriorityWaitingCount,
    navigate,
    optimizationStatus?.optimization_running,
    pendingDriverCount,
    t,
    unassignedDriverCount,
  ])

  const routePulse = useMemo(
    () => [...scopedRoutes].sort(compareRouteUrgency).slice(0, 5),
    [scopedRoutes]
  )

  const vehicleLoadRows = useMemo(
    () =>
      [...latestRunClusters]
        .filter((cluster) => cluster.vehicle_code)
        .sort(
          (left, right) =>
            (right.estimated_capacity_usage || 0) - (left.estimated_capacity_usage || 0)
        )
        .slice(0, 5),
    [latestRunClusters]
  )

  const compactVehicleRows = useMemo(() => vehicleLoadRows.slice(0, 3), [vehicleLoadRows])

  const areaDistribution = useMemo(() => {
    const counts = scopedPickupRows.reduce((result, row) => {
      const key = row.service_area || t("dashboard.unassigned_area", "Unassigned")
      result[key] = (result[key] || 0) + 1
      return result
    }, {})

    return Object.entries(counts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5)
  }, [scopedPickupRows, t])

  const recentRouteUpdates = useMemo(
    () =>
      [...scopedRoutes]
        .filter((route) => route.updated_at)
        .sort(
          (left, right) =>
            new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime()
        )
        .slice(0, 5),
    [scopedRoutes]
  )

  const compactRecentUpdates = useMemo(
    () => recentRouteUpdates.slice(0, 3),
    [recentRouteUpdates]
  )

  const latestRunNavigationId =
    latestRun?.run_id || optimizationStatus?.latest_run?.run_id || ""

  function openRouteOptimizationDetail() {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (latestRunNavigationId) params.set("run", latestRunNavigationId)
    navigate(`/admin/route${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openMonitoringBoard({ status = "", query = "", assignment = "" } = {}) {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (status) params.set("status", status)
    if (assignment) params.set("assignment", assignment)
    if (query) params.set("q", query)
    navigate(`/admin/monitoring${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openPickupBoard({ query = "" } = {}) {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (query) params.set("q", query)
    navigate(`/admin/pickup${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openRouteDetail(route) {
    if (!route?.route_id) return
    navigate(`/admin/route/${route.route_id}?run=${route.run_code || latestRunNavigationId || ""}&focus=map`)
  }

  function openNeedsAttentionDetail() {
    if (pendingDriverCount > 0) {
      openMonitoringBoard({ status: "pending_driver_confirmation" })
      return
    }

    if (unassignedDriverCount > 0) {
      openMonitoringBoard({ assignment: "unassigned" })
      return
    }

    if (highPriorityWaitingCount > 0) {
      openPickupBoard({ query: "urgent" })
      return
    }

    openMonitoringBoard()
  }

  const pickupBoardRows = useMemo(
    () =>
      [...scopedPickupRows]
        .sort((left, right) => {
          const optimizationGap = String(left.optimization_status || "").localeCompare(
            String(right.optimization_status || "")
          )
          if (optimizationGap !== 0) {
            const leftRank = ["waiting", "processing", "clustered"].includes(left.optimization_status)
              ? 0
              : 1
            const rightRank = ["waiting", "processing", "clustered"].includes(right.optimization_status)
              ? 0
              : 1
            if (leftRank !== rightRank) {
              return leftRank - rightRank
            }
          }
          return compareByPriority(left, right)
        })
        .slice(0, 8),
    [scopedPickupRows]
  )

  const kpiCards = useMemo(
    () => [
      {
        label: t("dashboard.kpi_pickups", "Pickup Jobs Today"),
        value: scopedPickupRows.length,
        hint: t("dashboard.service_date", "Service Date"),
        accent: "teal",
        icon: <PickupIcon />,
      },
      {
        label: t("dashboard.kpi_need_routing", "Need Routing"),
        value: optimizationStatus?.pending_jobs ?? waitingPickupCount,
        hint: t("status.waiting", "waiting"),
        accent: "amber",
        icon: <AlertIcon />,
      },
      {
        label: t("dashboard.kpi_generated_routes", "Generated Routes"),
        value: latestRun ? latestRun.total_routes ?? latestRunRoutes.length : scopedRoutes.length,
        hint: t("dashboard.latest_run", "Latest Run"),
        accent: "sky",
        icon: <RunIcon />,
      },
      {
        label: t("dashboard.kpi_active_vehicles", "Active Vehicles"),
        value: activeVehicleCount,
        hint: t("route_detail.vehicle", "Vehicle"),
        accent: "emerald",
        icon: <VehicleIcon />,
      },
      {
        label: t("dashboard.kpi_completed_stops", "Completed Stops"),
        value: completedStops,
        hint: t("dashboard.kpi_completed_stops_hint", "{completed} of {total} stops are already closed.", {
          completed: completedStops,
          total: totalStops,
        }),
        accent: "slate",
        icon: <PulseIcon />,
      },
    ],
    [
      activeVehicleCount,
      completedStops,
      latestRunRoutes.length,
      latestRun,
      optimizationStatus?.pending_jobs,
      scopedPickupRows.length,
      scopedRoutes.length,
      t,
      totalStops,
      waitingPickupCount,
    ]
  )

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.16),_transparent_34%),linear-gradient(135deg,_#ffffff,_#f8fbfb)] p-6 shadow-[0_22px_60px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill
                  label={
                    optimizationStatus?.optimization_running
                      ? t("dashboard.status_chip_live", "Live operations")
                      : t("dashboard.status_chip_idle", "Operational snapshot")
                  }
                  tone={optimizationStatus?.optimization_running ? "teal" : "slate"}
                />
                <StatusPill
                  label={formatDateOnly(focusServiceDate, language)}
                  tone="sky"
                />
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 lg:text-4xl">
                {t("dashboard.title", "Operations Dashboard")}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="min-w-[190px]">
                <span className="sr-only">{t("dashboard.service_date", "Service Date")}</span>
                <select
                  value={selectedDashboardDate}
                  onChange={(event) => setSelectedDashboardDate(event.target.value)}
                  className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  {availableServiceDates.map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {formatDateOnly(serviceDate, language)}
                    </option>
                  ))}
                </select>
              </label>
              <IconButton onClick={() => loadDashboard({ silent: true })} tone="secondary">
                {refreshing
                  ? t("dashboard.refreshing", "Refreshing...")
                  : t("dashboard.refresh", "Refresh Dashboard")}
              </IconButton>
              <IconButton onClick={openRouteOptimizationDetail}>
                {t("dashboard.open_route_optimization", "Open Route Optimization")}
              </IconButton>
            </div>
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadDashboard()}
          onClose={() => setError("")}
        />

        {loading ? (
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t("dashboard.loading", "Loading dashboard data...")}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {kpiCards.map((card) => (
            <StatCard
              key={card.label}
              label={card.label}
              value={card.value}
              hint={card.hint}
              accent={card.accent}
              icon={card.icon}
            />
          ))}
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <InsightCard
            title={t("dashboard.attention", "Needs Attention")}
            icon={<AlertIcon />}
            tone={attentionItems.length > 0 ? "amber" : "emerald"}
            action={openNeedsAttentionDetail}
          >
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold leading-none text-slate-900">
                  {pendingDriverCount + unassignedDriverCount + highPriorityWaitingCount}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {attentionItems.length > 0
                    ? t("dashboard.attention", "Needs Attention")
                    : t("status.completed", "Completed")}
                </p>
              </div>
              <div className="space-y-2 text-right text-xs">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openMonitoringBoard({ status: "pending_driver_confirmation" })
                  }}
                  className="block text-amber-600 transition hover:text-amber-700"
                >
                  {pendingDriverCount} drv
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openMonitoringBoard({ assignment: "unassigned" })
                  }}
                  className="block text-sky-600 transition hover:text-sky-700"
                >
                  {unassignedDriverCount} assign
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openPickupBoard({ query: "urgent" })
                  }}
                  className="block text-rose-600 transition hover:text-rose-700"
                >
                  {highPriorityWaitingCount} urgent
                </button>
              </div>
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.snapshot_title", "Run Snapshot")}
            icon={<RunIcon />}
            tone="sky"
            action={openRouteOptimizationDetail}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {optimizationStatus?.latest_run?.run_code || "-"}
                </p>
                {optimizationStatus?.latest_run?.status ? (
                  <RunStatusBadge value={optimizationStatus.latest_run.status} t={t} />
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-slate-50 px-2 py-2">
                  <p className="text-[11px] text-slate-400">J</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {optimizationStatus?.latest_run?.total_jobs || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-2 py-2">
                  <p className="text-[11px] text-slate-400">C</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {optimizationStatus?.latest_run?.total_clusters || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-2 py-2">
                  <p className="text-[11px] text-slate-400">R</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {optimizationStatus?.latest_run?.total_routes || 0}
                  </p>
                </div>
              </div>
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.route_pulse", "Route Pulse")}
            icon={<PulseIcon />}
            tone="teal"
            action={() => openMonitoringBoard({ status: inProgressCount > 0 ? "in_progress" : "" })}
          >
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div
                  className="grid h-16 w-16 place-items-center rounded-full text-sm font-semibold text-slate-900"
                  style={{
                    background: `conic-gradient(#14b8a6 0 ${routeCompletionRatio}%, #e2e8f0 ${routeCompletionRatio}% 100%)`,
                  }}
                >
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-white">
                    {routeCompletionRatio}%
                  </div>
                </div>
                <div className="space-y-1 text-xs text-slate-500">
                  <p><span className="font-semibold text-slate-900">{inProgressCount}</span> live</p>
                  <p><span className="font-semibold text-slate-900">{completedRouteCount}</span> done</p>
                  <p><span className="font-semibold text-slate-900">{scopedRoutes.length}</span> total</p>
                </div>
              </div>
              {routePulse[0] ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openRouteDetail(routePulse[0])
                  }}
                  className="w-full rounded-2xl bg-slate-50 px-3 py-2 text-left transition hover:bg-slate-100"
                >
                  <p className="text-sm font-semibold text-slate-900">{routePulse[0].route_code}</p>
                  <p className="text-xs text-slate-500">{routePulse[0].vehicle_code}</p>
                </button>
              ) : null}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.vehicle_load", "Vehicle Utilization")}
            icon={<VehicleIcon />}
            tone="emerald"
            action={openRouteOptimizationDetail}
          >
            <div className="space-y-3">
              {compactVehicleRows.length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                compactVehicleRows.map((cluster) => (
                  <button
                    key={cluster.cluster_id}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      const relatedRoute = latestRunRoutes.find(
                        (route) => route.vehicle_code === cluster.vehicle_code
                      )
                      if (relatedRoute) {
                        openRouteDetail(relatedRoute)
                        return
                      }
                      openRouteOptimizationDetail()
                    }}
                    className="block w-full text-left"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{cluster.vehicle_code}</span>
                      <span className="text-slate-500">
                        {Math.round(cluster.estimated_capacity_usage || 0)}%
                      </span>
                    </div>
                    <MiniBar
                      value={Math.round(cluster.estimated_capacity_usage || 0)}
                      colorClass="bg-teal-500"
                    />
                  </button>
                ))
              )}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.area_mix", "Area Mix")}
            icon={<AreaIcon />}
            tone="rose"
            action={() => openPickupBoard({ query: areaDistribution[0]?.[0] || "" })}
          >
            <div className="space-y-3">
              {areaDistribution.slice(0, 3).length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                areaDistribution.slice(0, 3).map(([area, total], index) => (
                  <button
                    key={area}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      openPickupBoard({ query: area })
                    }}
                    className="block w-full text-left"
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-slate-700">{area}</span>
                      <span className="font-semibold text-slate-900">{total}</span>
                    </div>
                    <MiniBar
                      value={
                        areaDistribution[0]?.[1]
                          ? Math.round((total / areaDistribution[0][1]) * 100)
                          : 0
                      }
                      colorClass={index === 0 ? "bg-rose-500" : index === 1 ? "bg-amber-400" : "bg-sky-400"}
                    />
                  </button>
                ))
              )}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.recent_updates", "Recent Route Updates")}
            icon={<ActivityIcon />}
            tone="slate"
            action={() => openMonitoringBoard()}
          >
            <div className="space-y-3">
              {compactRecentUpdates.length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                compactRecentUpdates.map((route) => (
                  <button
                    key={route.route_id}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      openRouteDetail(route)
                    }}
                    className="flex w-full items-center justify-between gap-3 text-left text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{route.route_code}</p>
                      <p className="truncate text-slate-500">{route.vehicle_code}</p>
                    </div>
                    <span className="whitespace-nowrap text-slate-400">
                      {new Date(route.updated_at).toLocaleTimeString(
                        language === "id" ? "id-ID" : "en-US",
                        { hour: "2-digit", minute: "2-digit" }
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </InsightCard>
        </section>

        <section className="rounded-[30px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <IconFrame tone="teal">
                <AreaIcon />
              </IconFrame>
              <h2 className="text-xl font-semibold text-slate-900">
                {t("dashboard.map_title", "Cluster & Route Coverage")}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <IconButton onClick={() => navigate("/admin/monitoring")} tone="secondary">
                {t("dashboard.open_route_board", "Open Route Board")}
              </IconButton>
              <IconButton onClick={() => openPickupBoard()} tone="secondary">
                {t("dashboard.open_pickup_board", "Open Pickup Board")}
              </IconButton>
            </div>
          </div>

          <div className="mt-5">
            <ClusterOverviewMap
              jobs={scopedPickupRows}
              run={latestRun}
              heightClass="h-[380px] w-full lg:h-[500px]"
            />
          </div>
        </section>

        <section className="rounded-[30px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconFrame tone="sky">
                <PickupIcon />
              </IconFrame>
              <h2 className="text-xl font-semibold text-slate-900">
                {t("dashboard.pickup_board_title", "Pickup Action Board")}
              </h2>
            </div>
            <IconButton onClick={() => openPickupBoard()} tone="secondary">
              {t("dashboard.open_pickup_board", "Open Pickup Board")}
            </IconButton>
          </div>

          <div className="overflow-hidden rounded-[24px] border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t("pickup.column_job_code", "Job Code")}</th>
                    <th className="px-4 py-3 font-medium">{t("pickup.column_location", "Location")}</th>
                    <th className="px-4 py-3 font-medium">{t("pickup.column_bags", "Bags")}</th>
                    <th className="px-4 py-3 font-medium">{t("pickup.column_priority", "Priority")}</th>
                    <th className="px-4 py-3 font-medium">{t("monitoring.col_status", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {pickupBoardRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                        {t("dashboard.pickup_empty", "No pickup rows are available for the selected dashboard scope.")}
                      </td>
                    </tr>
                  ) : (
                    pickupBoardRows.map((row) => (
                      <tr key={row.job_code} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{row.job_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{row.node_name || row.node_code || "-"}</p>
                          <p className="text-xs text-slate-500">{row.service_area || "-"}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{row.estimated_bag_count || 0}</td>
                        <td className="px-4 py-3">
                          <StatusPill
                            label={t(`priority.${row.priority}`, row.priority || "-")}
                            tone={
                              row.priority === "urgent"
                                ? "rose"
                                : row.priority === "high"
                                  ? "amber"
                                  : row.priority === "normal"
                                    ? "teal"
                                    : "slate"
                            }
                          />
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill
                            label={t(`status.${row.optimization_status}`, row.optimization_status || "-")}
                            tone={
                              row.optimization_status === "waiting"
                                ? "amber"
                                : row.optimization_status === "processing"
                                  ? "sky"
                                  : row.optimization_status === "optimized"
                                    ? "emerald"
                                    : "slate"
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

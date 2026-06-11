import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Select from "../../components/ui/Select"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteHistory, getRouteMonitoring } from "../../lib/routeApi"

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

function StatusBadge({ value, t }) {
  const tones = {
    optimized: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-rose-100 text-rose-700",
    success: "bg-emerald-100 text-emerald-700",
    clustered: "bg-teal-100 text-teal-700",
    failed: "bg-rose-100 text-rose-700",
    partial_success: "bg-sky-100 text-sky-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {t(`status.${value}`, value ? value.replaceAll("_", " ") : "-")}
    </span>
  )
}

function SummaryCard({ label, value, helper, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-white",
    teal: "border-teal-200 bg-teal-50/60",
    sky: "border-sky-200 bg-sky-50/60",
    amber: "border-amber-200 bg-amber-50/60",
    emerald: "border-emerald-200 bg-emerald-50/60",
    rose: "border-rose-200 bg-rose-50/60",
  }

  return (
    <div className={`rounded-2xl border p-4 ${tones[tone] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold leading-none text-slate-900">{value}</p>
      {helper ? <p className="mt-2 text-xs leading-5 text-slate-500">{helper}</p> : null}
    </div>
  )
}

function ActionButton({ children, onClick, tone = "primary" }) {
  const classes =
    tone === "primary"
      ? "bg-teal-600 text-white hover:bg-teal-700"
      : "border border-slate-200 bg-white text-slate-700 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-4 py-3 text-sm font-semibold transition ${classes}`}
    >
      {children}
    </button>
  )
}

function isUnassigned(route) {
  return !route.driver_code || route.driver_code === "-" || !route.driver_name || route.driver_name === "-"
}

function needsFollowUp(route) {
  return isUnassigned(route) || route.issue_count > 0 || route.route_status === "pending_driver_confirmation"
}

export default function RouteSummary() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [monitoringPayload, setMonitoringPayload] = useState(null)
  const [historyPayload, setHistoryPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || "")

  const loadSummary = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const [monitoringResult, historyResult] = await Promise.all([
        getRouteMonitoring(selectedServiceDate || undefined),
        getRouteHistory(selectedServiceDate || undefined),
      ])
      setMonitoringPayload(monitoringResult)
      setHistoryPayload(historyResult)
    } catch (err) {
      setError(err.message || t("route_summary.load_error", "Failed to load route summary."))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedServiceDate, t])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)
    if (selectedServiceDate) {
      nextParams.set("date", selectedServiceDate)
    } else {
      nextParams.delete("date")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [searchParams, selectedServiceDate, setSearchParams])

  const routes = useMemo(() => monitoringPayload?.routes || [], [monitoringPayload?.routes])
  const runs = useMemo(() => historyPayload?.run_history || [], [historyPayload?.run_history])
  const availableServiceDates = useMemo(() => {
    const dates = [
      ...(monitoringPayload?.available_service_dates || []),
      ...(historyPayload?.available_service_dates || []),
    ]
    return Array.from(new Set(dates)).sort().reverse()
  }, [historyPayload?.available_service_dates, monitoringPayload?.available_service_dates])

  const metrics = useMemo(() => {
    const totalRoutes = routes.length
    const completedRoutes = routes.filter((route) => route.route_status === "completed").length
    const inProgressRoutes = routes.filter((route) => route.route_status === "in_progress").length
    const pendingRoutes = routes.filter((route) => route.route_status === "pending_driver_confirmation").length
    const unassignedRoutes = routes.filter(isUnassigned).length
    const issueRoutes = routes.filter((route) => route.issue_count > 0).length
    const followUpRoutes = routes.filter(needsFollowUp).length
    const totalStops = routes.reduce((sum, route) => sum + Number(route.total_stops || 0), 0)
    const completedStops = routes.reduce((sum, route) => sum + Number(route.completed_stops || 0), 0)
    const completionRate = totalStops ? Math.round((completedStops / totalStops) * 100) : 0
    const distanceKm = routes.reduce((sum, route) => sum + Number(route.total_distance_km || 0), 0)

    return {
      totalRoutes,
      completedRoutes,
      inProgressRoutes,
      pendingRoutes,
      unassignedRoutes,
      issueRoutes,
      followUpRoutes,
      completionRate,
      distanceKm: Math.round(distanceKm),
    }
  }, [routes])

  const followUpRoutes = useMemo(() => {
    return routes
      .filter(needsFollowUp)
      .sort((a, b) => {
        const score = (route) =>
          (route.issue_count > 0 ? 3 : 0) +
          (isUnassigned(route) ? 2 : 0) +
          (route.route_status === "pending_driver_confirmation" ? 1 : 0)
        return score(b) - score(a)
      })
      .slice(0, 5)
  }, [routes])

  const recentRuns = useMemo(() => runs.slice(0, 5), [runs])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("route_summary.title", "Route Summary")}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {t("route_summary.subtitle", "Operational snapshot for route performance.")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[220px_150px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("route_summary.service_date", "Service Date")}
                </label>
                <Select
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-11 w-full rounded-xl px-4 text-sm"
                >
                  <option value="">{t("route_summary.all_dates", "All Available Dates")}</option>
                  {availableServiceDates.map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {serviceDate}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <Button onClick={() => loadSummary({ silent: true })} loading={refreshing} className="h-11 py-0 text-sm font-semibold">
                  {t("route_summary.refresh", "Refresh")}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadSummary()}
          onClose={() => setError("")}
        />

        {loading ? (
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t("route_summary.loading", "Loading route summary...")}
          </div>
        ) : null}

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <SummaryCard label={t("route_summary.routes", "Routes")} value={metrics.totalRoutes} />
          <SummaryCard label={t("route_summary.completed", "Completed")} value={metrics.completedRoutes} tone="emerald" />
          <SummaryCard label={t("route_summary.running", "Running")} value={metrics.inProgressRoutes} tone="sky" />
          <SummaryCard label={t("route_summary.follow_up", "Follow-up")} value={metrics.followUpRoutes} tone={metrics.followUpRoutes ? "amber" : "slate"} />
          <SummaryCard label={t("route_summary.completion", "Completion")} value={`${metrics.completionRate}%`} tone="teal" />
          <SummaryCard label={t("route_summary.distance", "Distance")} value={`${metrics.distanceKm} km`} />
        </section>

        <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.55fr)]">
          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-slate-900">
                {t("route_summary.follow_up_title", "Needs Follow-up")}
              </h2>
              <ActionButton onClick={() => navigate(`/admin/monitoring${selectedServiceDate ? `?date=${selectedServiceDate}&view=attention` : "?view=attention"}`)}>
                {t("route_summary.open_monitoring", "Open Monitoring")}
              </ActionButton>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
              {followUpRoutes.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  {t("route_summary.no_follow_up", "No route needs follow-up for this filter.")}
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {followUpRoutes.map((route) => (
                    <button
                      key={route.route_id}
                      type="button"
                      onClick={() => navigate(`/admin/route/${route.route_id}?run=${route.run_code}&focus=map`)}
                      className="grid w-full gap-3 px-4 py-4 text-left transition hover:bg-slate-50 md:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{route.route_code}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {route.cluster_code} · {route.area_label}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {route.driver_name || "-"} · {route.vehicle_code || "-"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 md:justify-end">
                        {isUnassigned(route) ? (
                          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                            {t("route_summary.needs_driver", "Needs Driver")}
                          </span>
                        ) : null}
                        {route.issue_count > 0 ? (
                          <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                            {route.issue_count} {t("route_summary.issues", "issues")}
                          </span>
                        ) : null}
                        <StatusBadge value={route.route_status} t={t} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
            <h2 className="text-xl font-semibold text-slate-900">
              {t("route_summary.status_mix", "Status Mix")}
            </h2>
            <div className="mt-5 grid gap-3">
              <SummaryCard label={t("route_summary.unassigned", "Unassigned")} value={metrics.unassignedRoutes} tone={metrics.unassignedRoutes ? "amber" : "slate"} />
              <SummaryCard label={t("route_summary.pending", "Pending")} value={metrics.pendingRoutes} tone={metrics.pendingRoutes ? "amber" : "slate"} />
              <SummaryCard label={t("route_summary.issue_routes", "Issue Routes")} value={metrics.issueRoutes} tone={metrics.issueRoutes ? "rose" : "slate"} />
            </div>
          </div>
        </section>

        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xl font-semibold text-slate-900">
              {t("route_summary.recent_runs", "Recent Runs")}
            </h2>
            <ActionButton
              tone="secondary"
              onClick={() => navigate(`/admin/history${selectedServiceDate ? `?date=${selectedServiceDate}` : ""}`)}
            >
              {t("route_summary.open_history", "Open History")}
            </ActionButton>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            {recentRuns.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                {t("route_summary.no_runs", "No run history is available for this filter.")}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {recentRuns.map((run) => (
                  <div key={run.run_id} className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                    <div>
                      <p className="font-semibold text-slate-900">{run.run_code}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {run.service_date} · {run.total_jobs} {t("route_summary.jobs", "jobs")} · {run.total_routes} {t("route_summary.routes_lower", "routes")}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(run.updated_at || run.finished_at || run.started_at, language)}
                      </p>
                    </div>
                    <StatusBadge value={run.run_status} t={t} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

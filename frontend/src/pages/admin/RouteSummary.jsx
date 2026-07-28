import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import AdminLayout from "../../components/layout/AdminLayout"
import { ColumnVisibilityMenu } from "../../components/admin/ReportTableTools"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import Select from "../../components/ui/Select"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteHistory, getRouteMonitoring } from "../../lib/routeApi"
import { downloadReportCsv } from "../../utils/reportCsv"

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

function statusLabel(value, t) {
  if (!value) return "-"
  return t(`status.${value}`, value.replaceAll("_", " "))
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
      {statusLabel(value, t)}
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

function formatDriverIdentity(name, code) {
  const cleanName = name && name !== "-" ? name : ""
  const cleanCode = code && code !== "-" ? code : ""
  if (cleanName && cleanCode) return `${cleanName} (${cleanCode})`
  return cleanName || cleanCode || "-"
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
  const [routeSearch, setRouteSearch] = useState("")
  const [routeStatusFilter, setRouteStatusFilter] = useState("")
  const [visibleRouteColumns, setVisibleRouteColumns] = useState([
    "route_code",
    "service_date",
    "route_status",
    "cluster_code",
    "area_label",
    "driver",
    "vehicle_code",
    "stops",
    "issue_count",
    "distance",
  ])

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
      setError(err.message || t("route_summary.load_error"))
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
  const routeColumns = useMemo(() => [
    {
      key: "route_code",
      label: t("monitoring.col_route", "Route"),
      csvValue: (route) => route.route_code || "-",
    },
    {
      key: "service_date",
      label: t("route_summary.service_date"),
      csvValue: (route) => route.service_date || selectedServiceDate || "-",
    },
    {
      key: "route_status",
      label: t("route_opt.status", "Status"),
      csvValue: (route) => statusLabel(route.route_status, t),
    },
    { key: "cluster_code", label: t("common.cluster"), csvValue: (route) => route.cluster_code || "-" },
    { key: "area_label", label: t("common.area"), csvValue: (route) => route.area_label || "-" },
    {
      key: "driver",
      label: t("monitoring.col_driver", "Driver"),
      csvValue: (route) => formatDriverIdentity(route.driver_name, route.driver_code),
    },
    { key: "vehicle_code", label: t("monitoring.col_vehicle", "Vehicle"), csvValue: (route) => route.vehicle_code || "-" },
    {
      key: "stops",
      label: t("route_summary.stops"),
      csvValue: (route) => `${Number(route.completed_stops || 0)}/${Number(route.total_stops || 0)}`,
    },
    { key: "issue_count", label: t("route_summary.issues"), csvValue: (route) => Number(route.issue_count || 0) },
    {
      key: "distance",
      label: t("route_summary.distance_km"),
      csvValue: (route) => Number(route.total_distance_km || 0),
    },
  ], [selectedServiceDate, t])
  const selectedRouteColumns = useMemo(
    () => routeColumns.filter((column) => visibleRouteColumns.includes(column.key)),
    [routeColumns, visibleRouteColumns]
  )
  const routeStatusOptions = useMemo(
    () => [...new Set(routes.map((route) => route.route_status).filter(Boolean))].sort(),
    [routes]
  )
  const filteredReportRoutes = useMemo(() => {
    const query = routeSearch.trim().toLowerCase()
    return routes.filter((route) => {
      if (routeStatusFilter && route.route_status !== routeStatusFilter) return false
      if (!query) return true
      return [
        route.route_code,
        route.route_status,
        route.cluster_code,
        route.area_label,
        route.driver_code,
        route.driver_name,
        route.vehicle_code,
      ].some((value) => String(value || "").toLowerCase().includes(query))
    })
  }, [routeSearch, routeStatusFilter, routes])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("route_summary.title")}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {t("route_summary.subtitle")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[220px_150px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("route_summary.service_date")}
                </label>
                <Select
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-11 w-full rounded-xl px-4 text-sm"
                >
                  <option value="">{t("route_summary.all_dates")}</option>
                  {availableServiceDates.map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {serviceDate}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <Button onClick={() => loadSummary({ silent: true })} loading={refreshing} className="h-11 py-0 text-sm font-semibold">
                  {t("route_summary.refresh")}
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
            {t("route_summary.loading")}
          </div>
        ) : null}

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <SummaryCard label={t("route_summary.routes")} value={metrics.totalRoutes} />
          <SummaryCard label={t("route_summary.completed")} value={metrics.completedRoutes} tone="emerald" />
          <SummaryCard label={t("route_summary.running")} value={metrics.inProgressRoutes} tone="sky" />
          <SummaryCard label={t("route_summary.follow_up")} value={metrics.followUpRoutes} tone={metrics.followUpRoutes ? "amber" : "slate"} />
          <SummaryCard label={t("route_summary.completion")} value={`${metrics.completionRate}%`} tone="teal" />
          <SummaryCard label={t("route_summary.distance")} value={`${metrics.distanceKm} km`} />
        </section>

        <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.55fr)]">
          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-slate-900">
                {t("route_summary.follow_up_title")}
              </h2>
              <ActionButton onClick={() => navigate(`/admin/monitoring${selectedServiceDate ? `?date=${selectedServiceDate}&view=attention` : "?view=attention"}`)}>
                {t("route_summary.open_monitoring")}
              </ActionButton>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
              {followUpRoutes.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  {t("route_summary.no_follow_up")}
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
                            {t("route_summary.needs_driver")}
                          </span>
                        ) : null}
                        {route.issue_count > 0 ? (
                          <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                            {route.issue_count} {t("route_summary.issues")}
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
              {t("route_summary.status_mix")}
            </h2>
            <div className="mt-5 grid gap-3">
              <SummaryCard label={t("route_summary.unassigned")} value={metrics.unassignedRoutes} tone={metrics.unassignedRoutes ? "amber" : "slate"} />
              <SummaryCard label={t("route_summary.pending")} value={metrics.pendingRoutes} tone={metrics.pendingRoutes ? "amber" : "slate"} />
              <SummaryCard label={t("route_summary.issue_routes")} value={metrics.issueRoutes} tone={metrics.issueRoutes ? "rose" : "slate"} />
            </div>
          </div>
        </section>

        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {t("route_summary.report_table")}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {t("route_summary.report_table_desc")}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-[220px]">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("common.search", "Search")}
                </label>
                <Input
                  value={routeSearch}
                  onChange={(event) => setRouteSearch(event.target.value)}
                  placeholder={t("route_summary.search_routes")}
                  className="h-11 rounded-xl text-sm"
                />
              </div>
              <div className="min-w-[170px]">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("route_opt.status", "Status")}
                </label>
                <Select value={routeStatusFilter} onChange={(event) => setRouteStatusFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                  <option value="">{t("report.all_statuses", "All statuses")}</option>
                  {routeStatusOptions.map((status) => (
                    <option key={status} value={status}>{t(`status.${status}`, status.replaceAll("_", " "))}</option>
                  ))}
                </Select>
              </div>
              <ColumnVisibilityMenu columns={routeColumns} visibleKeys={visibleRouteColumns} onChange={setVisibleRouteColumns} t={t} />
              <button
                type="button"
                disabled={filteredReportRoutes.length === 0}
                onClick={() => downloadReportCsv({
                  filename: `route_summary_${selectedServiceDate || "all_dates"}.csv`,
                  columns: selectedRouteColumns,
                  rows: filteredReportRoutes,
                })}
                className="h-11 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("report.download_csv", "Download CSV")}
              </button>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {selectedRouteColumns.map((column) => (
                      <th key={column.key} className="whitespace-nowrap px-4 py-3 font-medium">{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredReportRoutes.length === 0 ? (
                    <tr><td colSpan={selectedRouteColumns.length} className="px-4 py-10 text-center text-slate-500">{t("route_summary.no_report_rows")}</td></tr>
                  ) : filteredReportRoutes.map((route) => (
                    <tr key={route.route_id} className="bg-white hover:bg-slate-50">
                      {selectedRouteColumns.map((column) => (
                        <td key={column.key} className="whitespace-nowrap px-4 py-3 text-slate-700">
                          {column.key === "route_status"
                            ? <StatusBadge value={route.route_status} t={t} />
                            : column.csvValue(route)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xl font-semibold text-slate-900">
              {t("route_summary.recent_runs")}
            </h2>
            <ActionButton
              tone="secondary"
              onClick={() => navigate(`/admin/history${selectedServiceDate ? `?date=${selectedServiceDate}` : ""}`)}
            >
              {t("route_summary.open_history")}
            </ActionButton>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
            {recentRuns.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                {t("route_summary.no_runs")}
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {recentRuns.map((run) => (
                  <div key={run.run_id} className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                    <div>
                      <p className="font-semibold text-slate-900">{run.run_code}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {run.service_date} · {run.total_jobs} {t("route_summary.jobs")} · {run.total_routes} {t("route_summary.routes_lower")}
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

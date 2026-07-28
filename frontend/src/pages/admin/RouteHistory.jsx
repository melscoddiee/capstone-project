import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import DataLoadingShowcase from "../../components/admin/DataLoadingShowcase"
import Button from "../../components/ui/Button"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import Select from "../../components/ui/Select"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteHistory } from "../../lib/routeApi"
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

function triggerTypeLabel(value, t) {
  if (!value) return "-"
  return t(`history.trigger_${value}`, value.replaceAll("_", " "))
}

function StatusBadge({ value, t }) {
  const tones = {
    queued: "bg-slate-100 text-slate-700",
    clustering: "bg-sky-100 text-sky-700",
    clustered: "bg-teal-100 text-teal-700",
    optimizing: "bg-amber-100 text-amber-700",
    success: "bg-emerald-100 text-emerald-700",
    failed: "bg-rose-100 text-rose-700",
    partial_success: "bg-sky-100 text-sky-700",
    superseded: "bg-slate-200 text-slate-700",
    optimized: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-emerald-100 text-emerald-700",
    cancelled: "bg-rose-100 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {statusLabel(value, t)}
    </span>
  )
}

function SummaryCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-white",
    teal: "border-teal-200 bg-teal-50/60",
    amber: "border-amber-200 bg-amber-50/60",
    emerald: "border-emerald-200 bg-emerald-50/60",
  }

  return (
    <div className={`rounded-2xl border p-4 ${tones[tone] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold leading-none text-slate-900">{value}</p>
      {hint ? <p className="mt-2 text-xs leading-5 text-slate-500">{hint}</p> : null}
    </div>
  )
}

function TabButton({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
        active
          ? "border-teal-300 bg-teal-50 text-teal-800"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      <span>{label}</span>
      <span className={`rounded-full px-2 py-0.5 text-xs ${active ? "bg-white text-teal-700" : "bg-slate-100 text-slate-500"}`}>
        {count}
      </span>
    </button>
  )
}

const HISTORY_PAGE_SIZE = 20

function PaginationControls({ currentPage, totalItems, totalPages, visibleStart, visibleEnd, onPrevious, onNext }) {
  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <p>
        {visibleStart}-{visibleEnd} of {totalItems}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrevious}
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
          onClick={onNext}
          disabled={currentPage >= totalPages}
          className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  )
}

export default function RouteHistoryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [activeTab, setActiveTab] = useState("runs")
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || "")
  const [searchText, setSearchText] = useState("")
  const [runStatusFilter, setRunStatusFilter] = useState("")
  const [triggerTypeFilter, setTriggerTypeFilter] = useState("")
  const [routeStatusFilter, setRouteStatusFilter] = useState("")
  const [runsPage, setRunsPage] = useState(1)
  const [routesPage, setRoutesPage] = useState(1)

  const loadHistory = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const result = await getRouteHistory(selectedServiceDate || undefined)
      setPayload(result)
    } catch (err) {
      setError(
        err.message ||
          t("history.load_error", "Failed to load route history data.")
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedServiceDate, t])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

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

  const runHistory = useMemo(() => payload?.run_history || [], [payload?.run_history])
  const executionHistory = useMemo(
    () => payload?.execution_history || [],
    [payload?.execution_history]
  )
  const availableServiceDates = useMemo(
    () => payload?.available_service_dates || [],
    [payload?.available_service_dates]
  )
  const query = searchText.trim().toLowerCase()

  const filteredRuns = useMemo(() => {
    return runHistory.filter((run) => {
      if (runStatusFilter && run.run_status !== runStatusFilter) return false
      if (triggerTypeFilter && run.trigger_type !== triggerTypeFilter) return false
      if (!query) return true
      return [
        run.run_code,
        run.service_date,
        run.run_status,
        run.trigger_type,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [query, runHistory, runStatusFilter, triggerTypeFilter])

  const filteredExecution = useMemo(() => {
    return executionHistory.filter((route) => {
      if (routeStatusFilter && route.route_status !== routeStatusFilter) return false
      if (!query) return true
      return [
        route.route_code,
        route.run_code,
        route.service_date,
        route.cluster_code,
        route.area_label,
        route.driver_code,
        route.driver_name,
        route.vehicle_code,
        route.route_status,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [executionHistory, query, routeStatusFilter])

  const runStatusOptions = useMemo(
    () => [...new Set(runHistory.map((run) => run.run_status).filter(Boolean))].sort(),
    [runHistory]
  )
  const triggerTypeOptions = useMemo(
    () => [...new Set(runHistory.map((run) => run.trigger_type).filter(Boolean))].sort(),
    [runHistory]
  )
  const routeStatusOptions = useMemo(
    () => [...new Set(executionHistory.map((route) => route.route_status).filter(Boolean))].sort(),
    [executionHistory]
  )

  const runCsvColumns = useMemo(() => [
    { key: "run_code", label: t("history.col_run_code", "Run") },
    { key: "service_date", label: t("history.service_date", "Service Date") },
    {
      key: "run_status",
      label: t("history.col_run_status", "Run Status"),
      csvValue: (run) => statusLabel(run.run_status, t),
    },
    {
      key: "trigger_type",
      label: t("history.trigger_type", "Trigger Type"),
      csvValue: (run) => triggerTypeLabel(run.trigger_type, t),
    },
    { key: "total_jobs", label: t("history.total_jobs", "Total Jobs") },
    { key: "total_clusters", label: t("history.total_clusters", "Total Clusters") },
    { key: "total_routes", label: t("history.total_routes", "Total Routes") },
    { key: "completed_routes", label: t("history.completed_routes", "Completed Routes") },
    { key: "in_progress_routes", label: t("history.in_progress_routes", "In-progress Routes") },
    { key: "pending_execution_routes", label: t("history.pending_routes", "Pending Routes") },
    {
      key: "updated_at",
      label: t("history.col_updated", "Updated"),
      csvValue: (run) => formatDateTime(run.updated_at || run.finished_at || run.started_at, language),
    },
  ], [language, t])
  const routeCsvColumns = useMemo(() => [
    { key: "route_code", label: t("history.col_route_code", "Route") },
    { key: "service_date", label: t("history.service_date", "Service Date") },
    { key: "run_code", label: t("history.col_run_code", "Run") },
    { key: "cluster_code", label: t("common.cluster") },
    { key: "area_label", label: t("common.area") },
    { key: "driver_name", label: t("history.driver_name", "Driver Name") },
    { key: "driver_code", label: t("history.driver_code", "Driver Code") },
    { key: "vehicle_code", label: t("history.vehicle_code", "Vehicle") },
    {
      key: "route_status",
      label: t("history.col_route_status", "Route Status"),
      csvValue: (route) => statusLabel(route.route_status, t),
    },
    { key: "completed_stops", label: t("history.completed_stops", "Completed Stops") },
    { key: "total_stops", label: t("history.total_stops", "Total Stops") },
    {
      key: "finished_at",
      label: t("history.finished_at", "Finished/Updated At"),
      csvValue: (route) => formatDateTime(route.finished_at || route.updated_at || route.started_at, language),
    },
  ], [language, t])

  const runsTotalPages = Math.max(1, Math.ceil(filteredRuns.length / HISTORY_PAGE_SIZE))
  const routesTotalPages = Math.max(1, Math.ceil(filteredExecution.length / HISTORY_PAGE_SIZE))
  const runsStartIndex = (runsPage - 1) * HISTORY_PAGE_SIZE
  const routesStartIndex = (routesPage - 1) * HISTORY_PAGE_SIZE
  const paginatedRuns = useMemo(
    () => filteredRuns.slice(runsStartIndex, runsStartIndex + HISTORY_PAGE_SIZE),
    [filteredRuns, runsStartIndex]
  )
  const paginatedExecution = useMemo(
    () => filteredExecution.slice(routesStartIndex, routesStartIndex + HISTORY_PAGE_SIZE),
    [filteredExecution, routesStartIndex]
  )
  const runsVisibleStart = filteredRuns.length ? runsStartIndex + 1 : 0
  const runsVisibleEnd = Math.min(runsStartIndex + paginatedRuns.length, filteredRuns.length)
  const routesVisibleStart = filteredExecution.length ? routesStartIndex + 1 : 0
  const routesVisibleEnd = Math.min(routesStartIndex + paginatedExecution.length, filteredExecution.length)

  useEffect(() => {
    setRunsPage(1)
    setRoutesPage(1)
  }, [query, routeStatusFilter, runStatusFilter, selectedServiceDate, triggerTypeFilter])

  useEffect(() => {
    if (runsPage > runsTotalPages) {
      setRunsPage(runsTotalPages)
    }
  }, [runsPage, runsTotalPages])

  useEffect(() => {
    if (routesPage > routesTotalPages) {
      setRoutesPage(routesTotalPages)
    }
  }, [routesPage, routesTotalPages])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("history.title", "Route History")}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {t("history.subtitle_short")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[260px_200px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t("history.service_date", "Service Date")}
                </label>
                <DatePicker
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-11 rounded-xl px-4 text-sm whitespace-nowrap"
                  placeholder={t("history.all_dates", "All Available Dates")}
                  clearLabel={t("history.all_dates", "All Available Dates")}
                  markedDates={availableServiceDates}
                  markerTone="emerald"
                  markerLabel={t("history.date_has_history", "Has route history")}
                  defaultViewDate={availableServiceDates[0] || selectedServiceDate}
                />
              </div>
              <div className="flex items-end">
                <Button
                  onClick={() => loadHistory({ silent: true })}
                  loading={refreshing}
                  className="inline-flex h-11 items-center justify-center whitespace-nowrap px-4 py-0 text-center text-sm font-semibold leading-none"
                >
                  {t("history.refresh", "Refresh History")}
                </Button>
              </div>
            </div>
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadHistory()}
          onClose={() => setError("")}
        />

        {loading ? (
          <DataLoadingShowcase
            title={t("history.title", "Route Summary")}
            columnsLength={6}
            message={t("history.loading", "Loading route summary...")}
          />
        ) : null}

        <section className={`${loading ? "hidden" : "grid"} gap-3 md:grid-cols-2 xl:grid-cols-5`}>
          <SummaryCard
            label={t("history.total_runs", "Runs")}
            value={payload?.summary?.total_runs ?? 0}
          />
          <SummaryCard
            label={t("history.successful_runs", "Success")}
            value={payload?.summary?.successful_runs ?? 0}
            tone="emerald"
          />
          <SummaryCard
            label={t("history.clustered_runs", "Clustered")}
            value={payload?.summary?.clustered_runs ?? 0}
            tone="teal"
          />
          <SummaryCard
            label={t("history.executed_routes", "Routes")}
            value={payload?.summary?.executed_routes ?? 0}
            tone="amber"
          />
          <SummaryCard
            label={t("history.completed_routes", "Completed")}
            value={payload?.summary?.completed_routes ?? 0}
            tone="emerald"
          />
        </section>

        <section className={`${loading ? "hidden" : "block"} rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80`}>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap gap-2">
                <TabButton
                  active={activeTab === "runs"}
                  label={t("history.tab_runs", "Runs")}
                  count={filteredRuns.length}
                  onClick={() => setActiveTab("runs")}
                />
                <TabButton
                  active={activeTab === "routes"}
                  label={t("history.tab_routes", "Routes")}
                  count={filteredExecution.length}
                  onClick={() => setActiveTab("routes")}
                />
              </div>
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-end xl:w-auto">
              <div className="min-w-[240px]">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                {t("common.search", "Search")}
              </label>
              <Input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={
                  activeTab === "runs"
                    ? t("history.search_runs", "Search run code, service date, trigger type, or run status")
                    : t("history.search_routes", "Search route, run, cluster, driver, vehicle, area, or execution status")
                }
                className="h-11 rounded-xl border-slate-200 text-sm"
              />
              </div>
              {activeTab === "runs" ? (
                <>
                  <div className="min-w-[170px]">
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{t("history.col_run_status", "Run Status")}</label>
                    <Select value={runStatusFilter} onChange={(event) => setRunStatusFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                      <option value="">{t("report.all_statuses", "All statuses")}</option>
                      {runStatusOptions.map((status) => <option key={status} value={status}>{t(`status.${status}`, status.replaceAll("_", " "))}</option>)}
                    </Select>
                  </div>
                  <div className="min-w-[160px]">
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{t("history.trigger_type", "Trigger Type")}</label>
                    <Select value={triggerTypeFilter} onChange={(event) => setTriggerTypeFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                      <option value="">{t("history.all_triggers", "All triggers")}</option>
                      {triggerTypeOptions.map((trigger) => <option key={trigger} value={trigger}>{triggerTypeLabel(trigger, t)}</option>)}
                    </Select>
                  </div>
                </>
              ) : (
                <div className="min-w-[180px]">
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{t("history.col_route_status", "Route Status")}</label>
                  <Select value={routeStatusFilter} onChange={(event) => setRouteStatusFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                    <option value="">{t("report.all_statuses", "All statuses")}</option>
                    {routeStatusOptions.map((status) => <option key={status} value={status}>{t(`status.${status}`, status.replaceAll("_", " "))}</option>)}
                  </Select>
                </div>
              )}
              <button
                type="button"
                disabled={(activeTab === "runs" ? filteredRuns : filteredExecution).length === 0}
                onClick={() => downloadReportCsv({
                  filename: `route_history_${activeTab}_${selectedServiceDate || "all_dates"}.csv`,
                  columns: activeTab === "runs" ? runCsvColumns : routeCsvColumns,
                  rows: activeTab === "runs" ? filteredRuns : filteredExecution,
                })}
                className="h-11 whitespace-nowrap rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("report.download_csv", "Download CSV")}
              </button>
            </div>
          </div>

          {activeTab === "runs" ? (
            <>
            <div className="mt-5 max-h-[640px] overflow-auto rounded-2xl border border-slate-200">
              <div className="min-w-full overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500 shadow-[0_1px_0_rgba(148,163,184,0.28)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("history.col_run_code", "Run")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_run_status", "Run Status")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_scope")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_execution_snapshot", "Execution")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_updated", "Updated")}</th>
                      <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRuns.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                          {t("history.empty_runs", "No optimization run matches the current history filter.")}
                        </td>
                      </tr>
                    ) : (
                      paginatedRuns.map((run) => (
                        <tr key={run.run_id} className="bg-white">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{run.run_code}</p>
                            <p className="text-xs text-slate-500">{run.service_date}</p>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={run.run_status} t={t} />
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <p>{run.total_jobs} {t("history.jobs_label")}</p>
                            <p className="text-xs text-slate-500">
                              {run.total_clusters} {t("history.clusters_label")} · {run.total_routes} {t("history.routes_label")}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <p>{run.completed_routes} {t("history.completed_label", "completed")}</p>
                            <p className="text-xs text-slate-500">
                              {run.in_progress_routes} {t("history.in_progress_label", "in progress")} · {run.pending_execution_routes} {t("history.pending_label", "pending")}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{formatDateTime(run.updated_at || run.finished_at || run.started_at, language)}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/admin/route?date=${encodeURIComponent(run.service_date)}&run=${encodeURIComponent(run.run_code)}`)
                              }
                              className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                            >
                              {t("history.open_in_optimization", "Open in Optimization")}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <PaginationControls
              currentPage={runsPage}
              totalItems={filteredRuns.length}
              totalPages={runsTotalPages}
              visibleStart={runsVisibleStart}
              visibleEnd={runsVisibleEnd}
              onPrevious={() => setRunsPage((page) => Math.max(1, page - 1))}
              onNext={() => setRunsPage((page) => Math.min(runsTotalPages, page + 1))}
            />
            </>
          ) : (
            <>
            <div className="mt-5 max-h-[640px] overflow-auto rounded-2xl border border-slate-200">
              <div className="min-w-full overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500 shadow-[0_1px_0_rgba(148,163,184,0.28)]">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("history.col_route_code", "Route")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_context")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_assignment")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_route_status", "Route Status")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_result")}</th>
                      <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredExecution.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                          {t("history.empty_routes", "No route output matches the current history filter.")}
                        </td>
                      </tr>
                    ) : (
                      paginatedExecution.map((route) => (
                        <tr key={route.route_id} className="bg-white">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{route.route_code}</p>
                            <p className="text-xs text-slate-500">{route.service_date}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.cluster_code}</p>
                            <p className="text-xs text-slate-500">{route.area_label} · {route.run_code}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.driver_name}</p>
                            <p className="text-xs text-slate-500">{route.driver_code} · {route.vehicle_code}</p>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={route.route_status} t={t} />
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <p>{route.completed_stops}/{route.total_stops} {t("history.stops_label")}</p>
                            <p className="text-xs text-slate-500">{formatDateTime(route.finished_at || route.updated_at || route.started_at, language)}</p>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/admin/route/${route.route_id}?run=${encodeURIComponent(route.run_code)}&focus=map`)
                              }
                              className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                            >
                              {t("history.view_route_detail", "View Route Detail")}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <PaginationControls
              currentPage={routesPage}
              totalItems={filteredExecution.length}
              totalPages={routesTotalPages}
              visibleStart={routesVisibleStart}
              visibleEnd={routesVisibleEnd}
              onPrevious={() => setRoutesPage((page) => Math.max(1, page - 1))}
              onNext={() => setRoutesPage((page) => Math.min(routesTotalPages, page + 1))}
            />
            </>
          )}
        </section>
      </div>
    </AdminLayout>
  )
}

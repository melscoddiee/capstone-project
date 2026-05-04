import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteHistory } from "../../lib/routeApi"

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
    queued: "bg-slate-100 text-slate-700",
    clustering: "bg-sky-100 text-sky-700",
    clustered: "bg-teal-100 text-teal-700",
    optimizing: "bg-amber-100 text-amber-700",
    success: "bg-emerald-100 text-emerald-700",
    failed: "bg-rose-100 text-rose-700",
    partial_success: "bg-sky-100 text-sky-700",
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

function SummaryCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200",
    teal: "border-teal-200",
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
  }, [query, runHistory])

  const filteredExecution = useMemo(() => {
    return executionHistory.filter((route) => {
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
  }, [executionHistory, query])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("history.title", "Route History")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t(
                  "history.subtitle",
                  "Review archived optimization runs and route execution outcomes for each service date. This page preserves the planning trail after you leave Route Optimization."
                )}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[360px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("history.service_date", "Service Date")}
                </label>
                <select
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="">{t("history.all_dates", "All Available Dates")}</option>
                  {availableServiceDates.map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {serviceDate}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button onClick={() => loadHistory({ silent: true })} loading={refreshing}>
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
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t("history.loading", "Loading route history data...")}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <SummaryCard
            label={t("history.total_runs", "Total Runs")}
            value={payload?.summary?.total_runs ?? 0}
            hint={t("history.total_runs_hint", "Optimization runs stored for the current filter scope.")}
          />
          <SummaryCard
            label={t("history.successful_runs", "Successful Runs")}
            value={payload?.summary?.successful_runs ?? 0}
            hint={t("history.successful_runs_hint", "Runs that completed route optimization successfully.")}
            tone="emerald"
          />
          <SummaryCard
            label={t("history.clustered_runs", "Clustered Runs")}
            value={payload?.summary?.clustered_runs ?? 0}
            hint={t("history.clustered_runs_hint", "Runs that stopped after clustering and are ready for deeper review.")}
            tone="teal"
          />
          <SummaryCard
            label={t("history.executed_routes", "Route Outputs")}
            value={payload?.summary?.executed_routes ?? 0}
            hint={t("history.executed_routes_hint", "Routes generated across the archived optimization runs.")}
            tone="amber"
          />
          <SummaryCard
            label={t("history.completed_routes", "Completed Routes")}
            value={payload?.summary?.completed_routes ?? 0}
            hint={t("history.completed_routes_hint", "Routes already marked complete in operational execution.")}
            tone="emerald"
          />
        </section>

        <section className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("runs")}
                  className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                    activeTab === "runs"
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t("history.tab_runs", "Optimization Runs")}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("routes")}
                  className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                    activeTab === "routes"
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t("history.tab_routes", "Route Execution History")}
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                {activeTab === "runs"
                  ? t(
                      "history.tab_runs_desc",
                      "Use this tab to reopen archived optimization workspaces, compare run outcomes, and confirm which service date already has a reusable route plan."
                    )
                  : t(
                      "history.tab_routes_desc",
                      "Use this tab to review route outputs and operational execution records after dispatch, confirmation, or field completion."
                    )}
              </p>
            </div>
            <div className="w-full max-w-md">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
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
                className="rounded-2xl border-slate-200 text-sm"
              />
            </div>
          </div>

          {activeTab === "runs" ? (
            <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("history.col_run_code", "Run Code")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_service_date", "Service Date")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_run_status", "Run Status")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_jobs", "Jobs")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_clusters", "Clusters")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_routes", "Routes")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_execution_snapshot", "Execution Snapshot")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_updated", "Updated")}</th>
                      <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRuns.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                          {t("history.empty_runs", "No optimization run matches the current history filter.")}
                        </td>
                      </tr>
                    ) : (
                      filteredRuns.map((run) => (
                        <tr key={run.run_id} className="bg-white">
                          <td className="px-4 py-3 font-semibold text-slate-900">{run.run_code}</td>
                          <td className="px-4 py-3 text-slate-700">{run.service_date}</td>
                          <td className="px-4 py-3">
                            <StatusBadge value={run.run_status} t={t} />
                          </td>
                          <td className="px-4 py-3 text-slate-700">{run.total_jobs}</td>
                          <td className="px-4 py-3 text-slate-700">{run.total_clusters}</td>
                          <td className="px-4 py-3 text-slate-700">{run.total_routes}</td>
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
          ) : (
            <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t("history.col_route_code", "Route Code")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_run", "Run")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_cluster", "Cluster")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_driver_vehicle", "Driver / Vehicle")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_route_status", "Route Status")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_stop_progress", "Stop Progress")}</th>
                      <th className="px-4 py-3 font-medium">{t("history.col_finished", "Finished")}</th>
                      <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredExecution.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                          {t("history.empty_routes", "No route output matches the current history filter.")}
                        </td>
                      </tr>
                    ) : (
                      filteredExecution.map((route) => (
                        <tr key={route.route_id} className="bg-white">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{route.route_code}</p>
                            <p className="text-xs text-slate-500">{route.service_date}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{route.run_code}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.cluster_code}</p>
                            <p className="text-xs text-slate-500">{route.area_label}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{route.driver_name}</p>
                            <p className="text-xs text-slate-500">{route.driver_code} · {route.vehicle_code}</p>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={route.route_status} t={t} />
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {route.completed_stops}/{route.total_stops}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{formatDateTime(route.finished_at || route.updated_at || route.started_at, language)}</td>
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
          )}
        </section>
      </div>
    </AdminLayout>
  )
}

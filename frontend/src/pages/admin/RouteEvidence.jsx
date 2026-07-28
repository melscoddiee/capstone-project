import { useEffect, useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"

import { ApprovalTableLoadingRow } from "../../components/admin/ApprovalWorkspace"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { getRouteDetail } from "../../lib/routeApi"
import { usePreferences } from "../../hooks/usePreferences"

function minutesToText(value, language) {
  if (!value && value !== 0) return "-"
  const numericValue = Number(value)
  const hours = Math.floor(numericValue / 60)
  const minutes = numericValue % 60
  if (language === "id") {
    return hours > 0 ? `${hours}j ${minutes}m` : `${minutes}m`
  }
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function formatNumber(value, suffix = "") {
  if (!Number.isFinite(Number(value))) return "-"
  return `${Number(value).toFixed(2)}${suffix}`
}

function formatDistance(value) {
  return Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)} km` : "-"
}

function formatPercent(value) {
  return Number.isFinite(Number(value)) ? `${Number(value).toFixed(2)}%` : "-"
}

function formatMethod(value) {
  const labels = {
    ga_plus_2opt: "GA + 2-Opt",
    ga_plus_hybrid_local_search: "GA + Or-opt + Window + 2-Opt",
    nearest_neighbor_2opt: "Nearest Neighbor + 2-Opt",
    nearest_neighbor_2opt_fallback: "Nearest Neighbor + 2-Opt",
    nearest_neighbor_plus_hybrid_local_search: "Nearest Neighbor + Or-opt + Window + 2-Opt",
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function formatSource(value, t) {
  const labels = {
    osrm_table: "OSRM Table",
    osrm_route: "OSRM Route",
    osrm: "OSRM Route",
    haversine: "Haversine",
    mock_straight_line: t("route_evidence.source_straight_line_fallback"),
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function formatObjective(value, t) {
  const labels = {
    distance_km: t("route_evidence.objective_distance"),
    duration_min: t("route_evidence.objective_duration"),
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function EvidenceStat({ label, value, helper, tone = "slate" }) {
  const tones = {
    teal: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/40 dark:bg-teal-400/10 dark:text-teal-200",
    amber: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200",
    slate: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-300",
  }

  return (
    <div className={`rounded-[22px] border p-4 ${tones[tone] || tones.slate}`}>
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="mt-3 min-h-[2.5rem] text-2xl font-semibold leading-tight text-slate-900 dark:text-white">{value}</p>
      {helper ? <p className="mt-2 text-xs leading-5 opacity-80">{helper}</p> : null}
    </div>
  )
}

export default function RouteEvidencePage() {
  const { language, t } = usePreferences()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { routeId } = useParams()
  const [routeDetail, setRouteDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const backSearch = searchParams.toString()

  useEffect(() => {
    let active = true

    async function loadRoute() {
      setLoading(true)
      setError("")
      try {
        const result = await getRouteDetail(routeId)
        if (active) setRouteDetail(result)
      } catch {
        if (active) setError(t("route_evidence.load_error"))
      } finally {
        if (active) setLoading(false)
      }
    }

    if (routeId) {
      loadRoute()
    }

    return () => {
      active = false
    }
  }, [routeId, t])

  const evidence = routeDetail?.optimization_evidence || null
  const stopCount = routeDetail?.stops?.length || 0

  const comparisonRows = useMemo(() => {
    if (!routeDetail) return []
    const selectedMethod = evidence?.selected_method || routeDetail.routing_method
    const isHybrid = [
      "ga_plus_hybrid_local_search",
      "nearest_neighbor_plus_hybrid_local_search",
    ].includes(selectedMethod)
    const baseline = {
      label: "Nearest Neighbor + 2-Opt",
      distance: evidence?.nn_distance_km,
      duration: evidence?.nn_duration_min,
      objectiveCost: evidence?.nn_objective_cost,
      status: selectedMethod === "nearest_neighbor_2opt_fallback" ? "selected" : "baseline",
    }
    const gaCandidate = {
      label: "GA + 2-Opt",
      distance: evidence?.ga_distance_km ?? (selectedMethod === "ga_plus_2opt" ? evidence?.optimized_distance_km : null),
      duration: evidence?.ga_duration_min ?? (selectedMethod === "ga_plus_2opt" ? evidence?.optimized_duration_min : null),
      objectiveCost: evidence?.ga_objective_cost,
      status: selectedMethod === "ga_plus_2opt" ? "selected" : "compared",
    }
    const hybridCandidate = {
      label: formatMethod(selectedMethod),
      distance: evidence?.optimized_distance_km,
      duration: evidence?.optimized_duration_min,
      objectiveCost: evidence?.selected_objective_cost,
      status: "selected",
    }
    return isHybrid ? [baseline, gaCandidate, hybridCandidate] : [baseline, gaCandidate]
  }, [evidence, routeDetail])

  const interpretation = useMemo(() => {
    if (!evidence) {
      return t("route_evidence.interpretation_missing")
    }
    if (stopCount <= 1) {
      return t("route_evidence.interpretation_single_stop")
    }
    if (["nearest_neighbor_2opt_fallback", "nearest_neighbor_plus_hybrid_local_search"].includes(evidence.selected_method)) {
      return t("route_evidence.interpretation_nn_selected")
    }
    if (evidence.objective_metric === "duration_min" && Number.isFinite(Number(evidence.duration_improvement_pct))) {
      return t("route_evidence.interpretation_faster", undefined, {
        percent: formatPercent(evidence.duration_improvement_pct),
      })
    }
    if (Number.isFinite(Number(evidence.distance_improvement_pct))) {
      return t("route_evidence.interpretation_shorter", undefined, {
        percent: formatPercent(evidence.distance_improvement_pct),
      })
    }
    return t("route_evidence.interpretation_default")
  }, [evidence, stopCount, t])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{t("route_evidence.eyebrow")}</p>
            <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
              {routeDetail?.route_code || t("route_evidence.title")}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              {t("route_evidence.subtitle")}
            </p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => navigate(`/admin/route/${routeId}${backSearch ? `?${backSearch}` : ""}`)}
              className="bg-slate-700 px-5 text-sm font-semibold hover:bg-slate-800"
            >
              {t("route_evidence.back_to_detail")}
            </Button>
          </div>
        </div>

        <ErrorAlert
          message={error}
          onRefresh={() => window.location.reload()}
          onClose={() => setError("")}
        />

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <EvidenceStat label={t("route_evidence.route_code")} value={routeDetail?.route_code || "-"} />
            <EvidenceStat label={t("route_evidence.cluster")} value={routeDetail?.cluster_code || "-"} />
            <EvidenceStat label={t("route_evidence.vehicle")} value={routeDetail?.vehicle_code || "-"} />
            <EvidenceStat label={t("route_evidence.total_stops")} value={loading ? "-" : stopCount} />
            <EvidenceStat label={t("route_evidence.estimated_fuel")} value={routeDetail ? `${formatNumber(routeDetail.estimated_fuel_l)} L` : "-"} />
          </div>
        </div>

        <div className="rounded-3xl border border-teal-200/80 bg-teal-50/70 p-5 shadow-sm dark:border-teal-400/40 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">{t("route_evidence.optimization_method")}</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_evidence.selection_title")}</h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EvidenceStat
              label={t("route_evidence.selected_method")}
              value={formatMethod(evidence?.selected_method || routeDetail?.routing_method)}
              helper={t("route_evidence.selected_method_help")}
              tone="teal"
            />
            <EvidenceStat
              label={t("route_evidence.travel_matrix_source")}
              value={formatSource(evidence?.travel_matrix_source, t)}
              helper={t("route_evidence.travel_matrix_source_help")}
            />
            <EvidenceStat
              label={t("route_evidence.objective")}
              value={formatObjective(evidence?.objective_metric, t)}
              helper={t("route_evidence.objective_help")}
            />
            <EvidenceStat
              label={t("route_evidence.geometry_source")}
              value={formatSource(evidence?.route_geometry_source || routeDetail?.route_geometry_source, t)}
              helper={t("route_evidence.geometry_source_help")}
            />
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">{t("route_evidence.comparison_label")}</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_evidence.comparison_title")}</h2>
            <p className="max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              {t("route_evidence.comparison_desc")}
            </p>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700/70">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("route_evidence.candidate")}</th>
                  <th className="px-4 py-3 font-semibold">{t("route_evidence.distance")}</th>
                  <th className="px-4 py-3 font-semibold">{t("route_evidence.duration")}</th>
                  <th className="px-4 py-3 font-semibold">{t("route_evidence.objective_cost")}</th>
                  <th className="px-4 py-3 font-semibold">{t("route_evidence.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-700/70 dark:text-slate-300">
                {loading ? (
                  <ApprovalTableLoadingRow colSpan={5} message={t("route_evidence.loading")} />
                ) : null}
                {!loading && comparisonRows.map((row) => (
                  <tr key={`${row.label}-${row.status}`}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{row.label}</td>
                    <td className="px-4 py-3">{formatDistance(row.distance)}</td>
                    <td className="px-4 py-3">{minutesToText(row.duration, language)}</td>
                    <td className="px-4 py-3">{formatNumber(row.objectiveCost)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        row.status === "selected" ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-700"
                      }`}>
                        {t(`route_evidence.status_${row.status}`)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <EvidenceStat
              label={t("route_evidence.optimized_distance")}
              value={formatDistance(evidence?.optimized_distance_km ?? routeDetail?.total_distance_km)}
              helper={t("route_evidence.optimized_distance_help")}
              tone="teal"
            />
            <EvidenceStat
              label={t("route_evidence.distance_improvement")}
              value={formatPercent(evidence?.distance_improvement_pct)}
              helper={t("route_evidence.improvement_help")}
              tone="teal"
            />
            <EvidenceStat
              label={t("route_evidence.duration_improvement")}
              value={formatPercent(evidence?.duration_improvement_pct)}
              helper={t("route_evidence.improvement_help")}
              tone="teal"
            />
          </div>

          <div className={`mt-5 rounded-2xl border px-4 py-4 text-sm leading-6 ${
            evidence?.travel_matrix_source === "haversine"
              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200"
              : "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/10 dark:text-teal-200"
          }`}>
            {interpretation}
            {evidence?.travel_matrix_source === "haversine"
              ? ` ${t("route_evidence.haversine_notice")}`
              : null}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">{t("route_evidence.planned_sequence")}</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_evidence.planned_sequence_title")}</h2>
          </div>
          <div className="mt-5 grid gap-3">
            {(routeDetail?.stops || []).map((stop) => (
              <div key={`${stop.stop_id || stop.job_code}-${stop.stop_order}`} className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                  {stop.stop_order}
                </span>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{stop.job_code} - {stop.node_code}</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{stop.node_name}</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{stop.location}</p>
                </div>
              </div>
            ))}
            {!loading && !(routeDetail?.stops || []).length ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-8 text-center text-sm text-slate-400 dark:border-slate-700/70 dark:bg-slate-950">
                {t("route_evidence.empty_stops")}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}

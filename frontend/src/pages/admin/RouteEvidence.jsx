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

function formatSource(value) {
  const labels = {
    osrm_table: "OSRM Table",
    osrm_route: "OSRM Route",
    osrm: "OSRM Route",
    haversine: "Haversine",
    mock_straight_line: "Straight-line fallback",
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function formatObjective(value) {
  const labels = {
    distance_km: "Distance",
    duration_min: "Duration",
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
  const { language } = usePreferences()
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
      } catch (err) {
        if (active) setError(err.message || "Failed to load route evidence")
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
  }, [routeId])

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
      status: selectedMethod === "nearest_neighbor_2opt_fallback" ? "Selected route" : "Baseline",
    }
    const gaCandidate = {
      label: "GA + 2-Opt",
      distance: evidence?.ga_distance_km ?? (selectedMethod === "ga_plus_2opt" ? evidence?.optimized_distance_km : null),
      duration: evidence?.ga_duration_min ?? (selectedMethod === "ga_plus_2opt" ? evidence?.optimized_duration_min : null),
      objectiveCost: evidence?.ga_objective_cost,
      status: selectedMethod === "ga_plus_2opt" ? "Selected route" : "Compared candidate",
    }
    const hybridCandidate = {
      label: formatMethod(selectedMethod),
      distance: evidence?.optimized_distance_km,
      duration: evidence?.optimized_duration_min,
      objectiveCost: evidence?.selected_objective_cost,
      status: "Selected route",
    }
    return isHybrid ? [baseline, gaCandidate, hybridCandidate] : [baseline, gaCandidate]
  }, [evidence, routeDetail])

  const interpretation = useMemo(() => {
    if (!evidence) {
      return "Evidence metadata is not available for this route yet. Regenerate route optimization to store route comparison metrics."
    }
    if (stopCount <= 1) {
      return "Comparison is limited because this route contains only one stop."
    }
    if (["nearest_neighbor_2opt_fallback", "nearest_neighbor_plus_hybrid_local_search"].includes(evidence.selected_method)) {
      return "The nearest-neighbor-based route was selected because it produced the lowest available route cost for this cluster."
    }
    if (evidence.objective_metric === "duration_min" && Number.isFinite(Number(evidence.duration_improvement_pct))) {
      return `The selected route is ${formatPercent(evidence.duration_improvement_pct)} faster than the nearest-neighbor baseline using the same travel matrix.`
    }
    if (Number.isFinite(Number(evidence.distance_improvement_pct))) {
      return `The selected route is ${formatPercent(evidence.distance_improvement_pct)} shorter than the nearest-neighbor baseline using the same travel matrix.`
    }
    return "The selected route is evaluated against the nearest-neighbor baseline using the same travel matrix."
  }, [evidence, stopCount])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">Route Optimization Evidence</p>
            <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
              {routeDetail?.route_code || "Route Evidence"}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              Review the selected route sequence against the nearest-neighbor baseline and the travel matrix used by the optimization engine.
            </p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => navigate(`/admin/route/${routeId}${backSearch ? `?${backSearch}` : ""}`)}
              className="bg-slate-700 px-5 text-sm font-semibold hover:bg-slate-800"
            >
              Back to Route Detail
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
            <EvidenceStat label="Route Code" value={routeDetail?.route_code || "-"} />
            <EvidenceStat label="Cluster" value={routeDetail?.cluster_code || "-"} />
            <EvidenceStat label="Vehicle" value={routeDetail?.vehicle_code || "-"} />
            <EvidenceStat label="Total Stops" value={loading ? "-" : stopCount} />
            <EvidenceStat label="Estimated Fuel" value={routeDetail ? `${formatNumber(routeDetail.estimated_fuel_l)} L` : "-"} />
          </div>
        </div>

        <div className="rounded-3xl border border-teal-200/80 bg-teal-50/70 p-5 shadow-sm dark:border-teal-400/40 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">Optimization Method</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">How the route was selected</h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <EvidenceStat
              label="Selected Method"
              value={formatMethod(evidence?.selected_method || routeDetail?.routing_method)}
              helper="Final method used by the route result"
              tone="teal"
            />
            <EvidenceStat
              label="Travel Matrix Source"
              value={formatSource(evidence?.travel_matrix_source)}
              helper="Source for distance or duration comparison"
            />
            <EvidenceStat
              label="Objective"
              value={formatObjective(evidence?.objective_metric)}
              helper="Primary route cost optimized by the system"
            />
            <EvidenceStat
              label="Geometry Source"
              value={formatSource(evidence?.route_geometry_source || routeDetail?.route_geometry_source)}
              helper="Source used to draw or estimate the route path"
            />
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Candidate Comparison</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Candidate route comparison</h2>
            <p className="max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              The comparison uses the same travel matrix so the nearest-neighbor candidate and GA candidate can be evaluated using the configured objective.
            </p>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700/70">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Candidate</th>
                  <th className="px-4 py-3 font-semibold">Distance</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Objective Cost</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-700/70 dark:text-slate-300">
                {loading ? (
                  <ApprovalTableLoadingRow colSpan={5} message="Loading route evidence..." />
                ) : null}
                {!loading && comparisonRows.map((row) => (
                  <tr key={`${row.label}-${row.status}`}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{row.label}</td>
                    <td className="px-4 py-3">{formatDistance(row.distance)}</td>
                    <td className="px-4 py-3">{minutesToText(row.duration, language)}</td>
                    <td className="px-4 py-3">{formatNumber(row.objectiveCost)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        row.status.includes("Selected") ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-700"
                      }`}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <EvidenceStat
              label="Optimized Distance"
              value={formatDistance(evidence?.optimized_distance_km ?? routeDetail?.total_distance_km)}
              helper="Matrix-based selected route cost"
              tone="teal"
            />
            <EvidenceStat
              label="Distance Improvement"
              value={formatPercent(evidence?.distance_improvement_pct)}
              helper="Compared with NN + 2-Opt using the same matrix"
              tone="teal"
            />
            <EvidenceStat
              label="Duration Improvement"
              value={formatPercent(evidence?.duration_improvement_pct)}
              helper="Compared with NN + 2-Opt using the same matrix"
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
              ? " This route uses a haversine-based matrix, so the comparison estimates coordinate-based travel cost rather than full road-network travel."
              : null}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">Planned Sequence</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Stop order generated by the system</h2>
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
                No planned stops are available for this route.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}

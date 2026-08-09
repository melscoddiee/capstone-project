import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import RouteExecutionMap from "../../components/maps/RouteExecutionMap"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Select from "../../components/ui/Select"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { getDrivers } from "../../lib/resourceApi"
import { assignRouteDriver, getOptimizationRun, getRouteDetail, getRouteDriverRecommendations } from "../../lib/routeApi"
import { usePreferences } from "../../hooks/usePreferences"

const ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY = "route_optimization_cache_invalidated_dates"

function markRouteOptimizationCacheStale(serviceDate) {
  if (!serviceDate) return
  try {
    const raw = window.sessionStorage.getItem(ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY)
    const dates = JSON.parse(raw || "[]")
    const nextDates = [...new Set([...(Array.isArray(dates) ? dates : []), serviceDate])]
    window.sessionStorage.setItem(ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY, JSON.stringify(nextDates))
  } catch {
    // Cache invalidation is a convenience; assignment itself remains the source of truth.
  }
}

function formatDateTime(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleString(language === "id" ? "id-ID" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  })
}

function unfinishedPreviousRouteHint(driver, t) {
  if (!driver?.unfinished_previous_route_count) return ""
  return t(
    "route_detail.unfinished_previous_route_hint",
    "Has unfinished previous route"
  )
}

function scoreCriterionLabel(item, t) {
  const count = Number(item?.count || 0)
  const labels = {
    already_assigned: t("route_detail.score_already_assigned", "Already assigned to this route"),
    available: t("route_detail.score_available", "Available for assignment"),
    busy: t("route_detail.score_busy", "Currently executing another route"),
    unavailable: t("route_detail.score_unavailable", "On leave for this service date"),
    competency_ineligible: t("route_detail.score_competency_ineligible", "SIM or vehicle competency requirement not met"),
    unfinished_previous_route: t(
      "route_detail.score_unfinished_previous_route",
      "Unfinished previous route ({count})"
    ).replace("{count}", count),
  }

  if (item?.criterion === "same_date_route_load") {
    if (count === 0) {
      return t("route_detail.score_no_same_date_route", "No other route on this service date")
    }
    return t(
      "route_detail.score_same_date_route_load",
      "Other routes on this service date: {count}"
    ).replace("{count}", count)
  }

  return labels[item?.criterion] || String(item?.criterion || "-").replaceAll("_", " ")
}

function formatScorePoints(points) {
  const numericPoints = Number(points || 0)
  return numericPoints > 0 ? `+${numericPoints}` : String(numericPoints)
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

function StatusBadge({ value }) {
  const { t } = usePreferences()
  const tones = {
    optimized: "bg-emerald-100 text-emerald-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    pickup_completed: "bg-amber-100 text-amber-700",
    completed: "bg-teal-100 text-teal-700",
    interrupted: "bg-rose-100 text-rose-700",
    cancelled: "bg-rose-100 text-rose-700",
    pending: "bg-slate-100 text-slate-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {value ? t(`status.${value}`, value.replaceAll("_", " ")) : "-"}
    </span>
  )
}

function StatCard({ label, value, helper, compact = false }) {
  if (compact) {
    return (
      <div className="rounded-[22px] border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-700/70 dark:bg-slate-950">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <div className="mt-3 min-h-[2.5rem] text-2xl font-semibold leading-tight text-slate-900 dark:text-white">
          {value}
        </div>
        {helper ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{helper}</p> : null}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
      <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{value}</p>
      {helper ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{helper}</p> : null}
    </div>
  )
}

function formatEvidenceMethod(value) {
  const labels = {
    ga_plus_2opt: "GA + 2-Opt",
    ga_plus_hybrid_local_search: "GA + Or-opt + Window + 2-Opt",
    nearest_neighbor_2opt: "Nearest Neighbor + 2-Opt",
    nearest_neighbor_2opt_fallback: "Nearest Neighbor + 2-Opt",
    nearest_neighbor_plus_hybrid_local_search: "Nearest Neighbor + Or-opt + Window + 2-Opt",
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function formatEvidenceSource(value, t) {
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

function formatPercent(value) {
  return Number.isFinite(Number(value)) ? `${Number(value).toFixed(2)}%` : "-"
}

export default function RouteDetailPage() {
  const { t, language } = usePreferences()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { routeId } = useParams()
  const [routeDetail, setRouteDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [drivers, setDrivers] = useState([])
  const [driverRecommendations, setDriverRecommendations] = useState([])
  const [allRankedDrivers, setAllRankedDrivers] = useState([])
  const [driverSearch, setDriverSearch] = useState("")
  const [selectedDriverId, setSelectedDriverId] = useState("")
  const [overrideReason, setOverrideReason] = useState("")
  const [assigning, setAssigning] = useState(false)
  const [loadingRecommendations, setLoadingRecommendations] = useState(false)
  const [runRoutes, setRunRoutes] = useState([])
  const backSearch = searchParams.toString()
  const mapSectionRef = useRef(null)
  const assignmentSectionRef = useRef(null)
  const focusTarget = searchParams.get("focus")

  useEffect(() => {
    let active = true

    async function loadRoute() {
      setLoading(true)
      setError("")

      try {
        const result = await getRouteDetail(routeId)
        if (active) setRouteDetail(result)
      } catch (err) {
        if (active) setError(err.message || t("route_detail.error_load", "Failed to load route detail"))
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

  useEffect(() => {
    const runId = searchParams.get("run")
    if (!runId) {
      setRunRoutes([])
      return
    }

    let active = true

    async function loadRunRoutes() {
      try {
        const run = await getOptimizationRun(runId)
        if (!active) return
        setRunRoutes(run?.routes || [])
      } catch {
        if (!active) return
        setRunRoutes([])
      }
    }

    loadRunRoutes()

    return () => {
      active = false
    }
  }, [searchParams])

  useEffect(() => {
    let active = true

    async function loadDrivers() {
      try {
        const rows = await getDrivers(routeDetail?.service_date || undefined)
        if (!active) return
        setDrivers(rows.filter((row) => row.status === "active"))
      } catch {
        if (!active) return
        setDrivers([])
      }
    }

    loadDrivers()

    return () => {
      active = false
    }
  }, [routeDetail?.service_date])

  useEffect(() => {
    let active = true

    async function loadRecommendations() {
      if (!routeId) return
      setLoadingRecommendations(true)
      try {
        const payload = await getRouteDriverRecommendations(routeId)
        if (!active) return
        setDriverRecommendations(payload?.recommended || [])
        setAllRankedDrivers(payload?.all_ranked || [])
      } catch {
        if (!active) return
        setDriverRecommendations([])
        setAllRankedDrivers([])
      } finally {
        if (active) setLoadingRecommendations(false)
      }
    }

    loadRecommendations()

    return () => {
      active = false
    }
  }, [routeId])

  useEffect(() => {
    if (!routeDetail?.driver_code || !drivers.length) return
    const assigned = drivers.find((driver) => driver.driver_code === routeDetail.driver_code)
    if (assigned) {
      setSelectedDriverId(assigned.id)
    }
  }, [drivers, routeDetail?.driver_code])

  useEffect(() => {
    if (selectedDriverId || routeDetail?.driver_code) return
    if (!driverRecommendations.length) return
    setSelectedDriverId(driverRecommendations[0].driver_id)
  }, [driverRecommendations, routeDetail?.driver_code, selectedDriverId])

  useEffect(() => {
    if (!["map", "assignment"].includes(focusTarget) || loading) return

    window.requestAnimationFrame(() => {
      const targetRef = focusTarget === "assignment" ? assignmentSectionRef : mapSectionRef
      targetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }, [focusTarget, loading])

  const routeMetrics = useMemo(() => {
    const stops = routeDetail?.stops || []
    const totalLegDistance = stops.reduce((sum, stop) => sum + (Number(stop.distance_from_prev_km) || 0), 0)
    const totalTravelTime = stops.reduce((sum, stop) => sum + (Number(stop.travel_time_from_prev_min) || 0), 0)
    const breakdown = routeDetail?.operational_breakdown || null
    return {
      totalStops: stops.length,
      totalLegDistance: totalLegDistance.toFixed(1),
      totalTravelTime,
      breakdown,
    }
  }, [routeDetail])

  const optimizationEvidence = routeDetail?.optimization_evidence || null
  const evidenceSummary = useMemo(() => {
    if (!optimizationEvidence) {
      return {
        method: "-",
        source: "-",
        objective: "-",
        improvement: "-",
        available: false,
      }
    }

    return {
      method: formatEvidenceMethod(optimizationEvidence.selected_method),
      source: formatEvidenceSource(optimizationEvidence.travel_matrix_source, t),
      objective: formatObjective(optimizationEvidence.objective_metric, t),
      improvement: formatPercent(optimizationEvidence.distance_improvement_pct),
      available: true,
    }
  }, [optimizationEvidence, t])

  const currentRouteIndex = useMemo(() => {
    if (!routeDetail?.route_id || !runRoutes.length) return -1
    return runRoutes.findIndex((route) => route.route_id === routeDetail.route_id)
  }, [routeDetail?.route_id, runRoutes])

  const previousRoute = useMemo(() => {
    if (currentRouteIndex <= 0) return null
    return runRoutes[currentRouteIndex - 1]
  }, [currentRouteIndex, runRoutes])

  const nextRoute = useMemo(() => {
    if (currentRouteIndex < 0 || currentRouteIndex >= runRoutes.length - 1) return null
    return runRoutes[currentRouteIndex + 1]
  }, [currentRouteIndex, runRoutes])
  const routeDetailSnapshot = useMemo(() => {
    const stopCount = routeDetail?.stops?.length || 0
    const nextRecommendedStep = loading
      ? "Wait for route detail"
      : !routeDetail
        ? "Reload Route Detail"
        : !routeDetail.driver_code
          ? "Assign Driver"
          : "Review Route Map and Stop Order"

    return {
      pageTitle: "Route Detail",
      visibleActions: [
        "Review Stop Order",
        "Assign Driver",
        ...(previousRoute ? ["Open Previous Route"] : []),
        ...(nextRoute ? ["Open Next Route"] : []),
      ],
      summaryCards: [
        { label: "Route Code", value: routeDetail?.route_code || "-" },
        { label: "Status", value: routeDetail?.route_status || "pending" },
        { label: "Driver", value: routeDetail?.driver_name || routeDetail?.driver_code || "-" },
        { label: "Stops", value: stopCount },
      ],
      pageState: {
        status: error
          ? "error"
          : loading
            ? "loading"
            : routeDetail
              ? "ready"
              : "empty",
        loading,
        assigning,
        error: error || "",
      },
      pageData: {
        routeId: routeDetail?.route_id || routeId || null,
        routeCode: routeDetail?.route_code || null,
        routeStatus: routeDetail?.route_status || null,
        driverCode: routeDetail?.driver_code || null,
        driverName: routeDetail?.driver_name || null,
        stopCount,
        totalDistanceKm: routeDetail?.total_distance_km ?? Number(routeMetrics.totalLegDistance || 0),
        totalTravelMinutes: routeDetail?.estimated_duration_min ?? routeMetrics.totalTravelTime ?? 0,
        driverRecommendationCount: driverRecommendations.length,
        nextRecommendedStep,
      },
    }
  }, [
    assigning,
    driverRecommendations.length,
    error,
    loading,
    nextRoute,
    previousRoute,
    routeDetail,
    routeId,
    routeMetrics.totalLegDistance,
    routeMetrics.totalTravelTime,
  ])
  useRegisterPageSnapshot(routeDetailSnapshot)

  function navigateToSiblingRoute(targetRoute) {
    if (!targetRoute) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set("focus", "map")
    navigate(`/admin/route/${targetRoute.route_id}?${nextParams.toString()}`)
  }

  const rankedByDriverId = useMemo(() => {
    const map = new Map()
    allRankedDrivers.forEach((item) => map.set(item.driver_id, item))
    return map
  }, [allRankedDrivers])

  const visibleRankedDrivers = useMemo(() => {
    const query = driverSearch.trim().toLowerCase()
    if (!query) return allRankedDrivers
    return allRankedDrivers.filter((item) =>
      `${item.driver_code || ""} ${item.full_name || ""}`.toLowerCase().includes(query)
    )
  }, [allRankedDrivers, driverSearch])

  const recommendedTop = driverRecommendations[0] || null
  const selectedRanked = selectedDriverId ? rankedByDriverId.get(selectedDriverId) : null
  const selectedHardBlocked = Boolean(
    selectedRanked &&
      ["unavailable", "busy", "ineligible"].includes(selectedRanked.availability)
  )
  const isRiskySelection = Boolean(
    selectedRanked &&
      !selectedHardBlocked &&
      (selectedRanked.availability !== "available" ||
        selectedRanked.rank > 5 ||
        selectedRanked.same_date_assignment_count >= 2)
  )
  const overrideReasonRequired = isRiskySelection
  const overrideReasonMissing = overrideReasonRequired && !overrideReason
  const assignmentBlockedByStatus = ["completed", "cancelled"].includes(routeDetail?.route_status)
  const assignmentDisabledReason = assignmentBlockedByStatus
    ? t("route_detail.assignment_final_route", "This route is already completed/cancelled and cannot be reassigned.")
    : ""

  async function handleAssignDriver() {
    if (!selectedDriverId || !routeDetail?.route_id) return
    if (overrideReasonMissing) return
    if (assignmentBlockedByStatus) {
      setError(assignmentDisabledReason)
      return
    }
    if (selectedHardBlocked) {
      setError(
        selectedRanked?.availability === "unavailable"
          ? t("route_detail.assignment_driver_on_leave")
          : selectedRanked?.availability === "ineligible"
            ? (selectedRanked?.competency_eligibility?.blockers || []).join("; ") || "Driver SIM or vehicle competency is not eligible."
            : t("route_detail.assignment_driver_in_route")
      )
      return
    }

    setAssigning(true)
    setError("")

    try {
      await assignRouteDriver(
        routeDetail.route_id,
        selectedDriverId,
        overrideReasonRequired ? overrideReason : null
      )
      const [refreshed, refreshedRecommendations] = await Promise.all([
        getRouteDetail(routeDetail.route_id),
        getRouteDriverRecommendations(routeDetail.route_id),
      ])
      markRouteOptimizationCacheStale(refreshed?.service_date || routeDetail?.service_date)
      setRouteDetail(refreshed)
      setDriverRecommendations(refreshedRecommendations?.recommended || [])
      setAllRankedDrivers(refreshedRecommendations?.all_ranked || [])
      setOverrideReason("")
    } catch (err) {
      setError(err.message || t("route_detail.error_assign", "Failed to assign driver"))
    } finally {
      setAssigning(false)
    }
  }

  function renderRecommendationHighlight(highlight) {
    return t(`route_detail.recommend_highlight_${highlight}`, highlight.replaceAll("_", " "))
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{t("route_detail.title", "Route Detail")}</p>
            <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">{routeDetail?.route_code || t("route_detail.title", "Route Detail")}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              {t(
                "route_detail.subtitle",
                "Review the finalized stop order produced by the optimization engine before dispatch and map visualization."
              )}
            </p>
          </div>

          <div className="flex gap-3">
            <div className="w-40">
              <Button
                onClick={() => navigate(`/admin/route${backSearch ? `?${backSearch}` : ""}`)}
                className="bg-slate-700 hover:bg-slate-800"
              >
                {t("route_detail.back_to_run", "Back to Route Run")}
              </Button>
            </div>
          </div>
        </div>

        <ErrorAlert
          message={error}
          onRefresh={() => window.location.reload()}
          onClose={() => setError("")}
        />

        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.route_summary", "Route Summary")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t(
                  "route_detail.route_summary_help",
                  "Keep the main route facts visible before reviewing the map and stop sequence."
                )}
              </p>
            </div>
            <div className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-500 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
              {t("route_detail.total_stops", "Total Stops")}:{" "}
              <span className="font-semibold text-slate-900 dark:text-white">{routeMetrics.totalStops}</span>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
            <StatCard compact label={t("route_detail.route_code", "Route Code")} value={routeDetail?.route_code || "-"} />
            <StatCard compact label={t("route_detail.cluster", "Cluster")} value={routeDetail?.cluster_code || "-"} />
            <StatCard compact label={t("route_detail.vehicle", "Vehicle")} value={routeDetail?.vehicle_code || "-"} />
            <StatCard compact label={t("route_detail.driver", "Driver")} value={routeDetail?.driver_code || t("route_detail.not_assigned", "Not assigned")} />
            <StatCard compact label={t("route_detail.depot", "Depot")} value={routeDetail?.depot_code || "-"} />
            <StatCard compact label={t("route_detail.distance", "Distance")} value={routeDetail ? `${routeDetail.total_distance_km} km` : "-"} />
            <StatCard compact label={t("route_detail.estimated_duration", "Estimated Duration")} value={minutesToText(routeDetail?.estimated_duration_min, language)} />
            <StatCard compact label={t("route_detail.estimated_fuel", "Estimated Fuel")} value={routeDetail ? `${routeDetail.estimated_fuel_l} L` : "-"} />
            <StatCard compact label={t("route_detail.route_status", "Route Status")} value={<StatusBadge value={routeDetail?.route_status || "pending"} />} />
          </div>
        </div>

        <div className="rounded-3xl border border-teal-200/80 bg-teal-50/70 p-5 shadow-sm dark:border-teal-400/40 dark:bg-slate-950">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
                {t("route_evidence.eyebrow")}
              </p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                {t("route_evidence.summary_title")}
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                {t("route_evidence.summary_desc")}
              </p>
            </div>
            <div className="w-full sm:w-auto">
              <Button
                onClick={() => navigate(`/admin/route/${routeDetail?.route_id || routeId}/evidence${backSearch ? `?${backSearch}` : ""}`)}
                disabled={!routeDetail?.route_id}
                className="w-full px-5 text-sm font-semibold sm:w-auto"
              >
                {t("route_evidence.view")}
              </Button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard compact label={t("route_evidence.selected_method")} value={evidenceSummary.method} />
            <StatCard compact label={t("route_evidence.travel_matrix_source")} value={evidenceSummary.source} />
            <StatCard compact label={t("route_evidence.objective")} value={evidenceSummary.objective} />
            <StatCard
              compact
              label={t("route_evidence.distance_improvement")}
              value={evidenceSummary.improvement}
              helper={evidenceSummary.available ? t("route_evidence.improvement_help") : t("route_evidence.improvement_unavailable")}
            />
          </div>
        </div>

        <div ref={mapSectionRef} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="border-l-4 border-teal-600 pl-4">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.map_title", "Route Map")}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {t(
                "route_detail.map_subtitle",
                "Visualize depot, route path, and stop order directly from the optimization result returned by the backend."
              )}
            </p>
          </div>
          <div className="mt-5">
            {loading ? (
              <div className="flex h-[460px] items-center justify-center rounded-[28px] border border-slate-200 bg-slate-50 text-sm text-slate-400 dark:border-slate-700/70 dark:bg-slate-950">
                {t("route_detail.loading_map", "Loading route map...")}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-300">
                  Route geometry source: <span className="font-semibold text-slate-900 dark:text-white">{routeDetail?.route_geometry_source || "mock_straight_line"}</span>
                </div>
                <RouteExecutionMap routeDetail={routeDetail} />
                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/70 dark:bg-slate-950">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t("route_detail.review_progress", "Review Progress")}
                    </p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {previousRoute && nextRoute
                        ? t(
                            "route_detail.route_navigation_help",
                            "Move to the previous or next route without returning to the result table."
                          )
                        : nextRoute
                        ? t(
                            "route_detail.next_route_help",
                            "Continue directly to the next route detail without returning to the result table."
                          )
                        : previousRoute
                        ? t(
                            "route_detail.previous_route_help",
                            "Return to the previous route detail without going back to the result table."
                          )
                        : t(
                            "route_detail.single_route_help",
                            "You are reviewing the only available route in this optimization run."
                          )}
                    </p>
                  </div>
                  <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
                    <Button
                      onClick={() => navigateToSiblingRoute(previousRoute)}
                      disabled={!previousRoute}
                      className="bg-slate-700 px-4 text-sm font-semibold hover:bg-slate-800 sm:min-w-[170px]"
                    >
                      {previousRoute
                        ? t("route_detail.previous_route", "Previous Route")
                        : t("route_detail.no_previous_route", "No Previous Route")}
                    </Button>
                    <Button
                      onClick={() => navigateToSiblingRoute(nextRoute)}
                      disabled={!nextRoute}
                      className="px-4 text-sm font-semibold sm:min-w-[170px]"
                    >
                      {nextRoute
                        ? t("route_detail.next_route", "Next Route")
                        : t("route_detail.no_next_route", "No Next Route")}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]">

          <div className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.stop_sequence", "Stop Sequence")}</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-100 dark:border-slate-700/70">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t("route_detail.order", "Order")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.job", "Job")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.node", "Node")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_detail.address", "Address")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_detail.eta", "ETA")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_detail.distance_prev", "Distance Prev")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_detail.travel_time", "Travel Time")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.status", "Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-700/70 dark:text-slate-300">
                  {loading && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        {t("route_detail.loading", "Loading route detail...")}
                      </td>
                    </tr>
                  )}
                  {!loading && (routeDetail?.stops || []).length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        {t("route_detail.empty", "No stops found for this route.")}
                      </td>
                    </tr>
                  )}
                  {(routeDetail?.stops || []).map((stop) => (
                    <tr key={`${stop.job_code}-${stop.stop_order}`}>
                      <td className="px-4 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                          {stop.stop_order}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{stop.job_code}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{stop.node_code}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{stop.node_name}</p>
                      </td>
                      <td className="px-4 py-3 max-w-[280px] text-slate-600 dark:text-slate-300">{stop.location}</td>
                      <td className="px-4 py-3">{formatDateTime(stop.arrival_eta, language)}</td>
                      <td className="px-4 py-3">{stop.distance_from_prev_km} km</td>
                      <td className="px-4 py-3">{minutesToText(stop.travel_time_from_prev_min, language)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={stop.stop_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0 space-y-6">
            <div ref={assignmentSectionRef} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.driver_assignment", "Driver Assignment")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t(
                  "route_detail.driver_assignment_help",
                  "Assign this route to one active driver so the route becomes visible in the driver workspace."
                )}
              </p>
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-400/50 dark:bg-slate-950">
                  <div className="flex flex-col gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t("route_detail.recommendation_title", "Recommended Drivers")}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        {t(
                          "route_detail.recommendation_help",
                          "Drivers are ranked by how well they fit this route. Search or scroll to pick anyone, including those outside the top of the list."
                        )}
                      </p>
                    </div>
                    {loadingRecommendations ? (
                      <span className="text-xs font-medium text-slate-500">
                        {t("route_detail.recommendation_loading", "Loading recommendations...")}
                      </span>
                    ) : null}
                  </div>

                  <input
                    type="text"
                    value={driverSearch}
                    onChange={(event) => setDriverSearch(event.target.value)}
                    placeholder={t("route_detail.driver_search_placeholder", "Search driver by name or code…")}
                    className="mt-4 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/70 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:ring-teal-500/20"
                  />

                  <div className="mt-3 max-h-[32rem] space-y-2 overflow-y-auto pr-1">
                    {allRankedDrivers.length === 0 && !loadingRecommendations ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {t(
                          "route_detail.recommendation_empty",
                          "No recommendation is available yet. You can still assign manually from the full active driver list."
                        )}
                      </p>
                    ) : null}

                    {allRankedDrivers.length > 0 && visibleRankedDrivers.length === 0 ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {t("route_detail.driver_search_empty", "No driver matches your search.")}
                      </p>
                    ) : null}

                    {visibleRankedDrivers.map((driver) => {
                      const isSelected = selectedDriverId === driver.driver_id
                      const locked = driver.availability !== "available"
                      const isBusy = driver.availability === "busy"
                      const isCompetencyBlocked = driver.availability === "ineligible"
                      const hasUnfinished = Boolean(driver.unfinished_previous_route_count)
                      const isBest = (driver.highlights || []).includes("best_match")
                      const scoreBreakdown = driver.score_breakdown || []
                      const unfinishedHint = unfinishedPreviousRouteHint(driver, t)
                      const warnBadge = hasUnfinished ? (
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-xs font-bold text-amber-700"
                          title={unfinishedHint}
                          aria-label={unfinishedHint}
                        >
                          !
                        </span>
                      ) : null

                      if (locked) {
                        return (
                          <div
                            key={driver.driver_id}
                            className={`flex flex-col gap-2 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                              isBusy
                                ? "border-rose-300 bg-rose-50/70 dark:border-rose-500/50 dark:bg-rose-500/10"
                                : "border-slate-200 bg-slate-50/70 dark:border-slate-700/70 dark:bg-slate-900/40"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${isBusy ? "bg-rose-500" : "bg-slate-400"}`}
                                aria-hidden="true"
                              />
                              <span className="break-words">{driver.driver_code} · {driver.full_name}</span>
                            </span>
                            <span className="flex shrink-0 flex-wrap items-center gap-2">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                isBusy
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200"
                                  : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200"
                              }`}>
                                {isBusy
                                  ? t("route_detail.driver_busy", "Busy")
                                  : isCompetencyBlocked
                                    ? t("route_detail.competency_locked", "competency locked")
                                    : t("route_detail.dropdown_on_leave", "on leave (locked)")}
                              </span>
                              {isBusy && driver.active_route_code ? (
                                <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
                                  {t("route_detail.active_route", "Active route")}: {driver.active_route_code}
                                </span>
                              ) : null}
                              {isCompetencyBlocked ? (
                                <span className="max-w-md text-xs font-medium text-amber-700 dark:text-amber-300">
                                  {(driver.competency_eligibility?.blockers || []).join("; ")}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        )
                      }

                      if (!isSelected) {
                        return (
                          <button
                            key={driver.driver_id}
                            type="button"
                            onClick={() => setSelectedDriverId(driver.driver_id)}
                            disabled={assignmentBlockedByStatus}
                            className={`flex w-full flex-col gap-2 rounded-2xl border bg-white px-4 py-3 text-left transition hover:border-teal-300 hover:bg-teal-50/50 sm:flex-row sm:items-center sm:justify-between dark:bg-slate-950 dark:hover:bg-teal-400/10 ${
                              hasUnfinished
                                ? "border-red-300 dark:border-red-500/40"
                                : "border-slate-200 dark:border-slate-700/70"
                            } ${assignmentBlockedByStatus ? "cursor-not-allowed opacity-60" : ""}`}
                          >
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                              {warnBadge || (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                              )}
                              <span className="min-w-0 break-words text-sm font-medium text-slate-800 dark:text-slate-100">
                                {driver.driver_code} · {driver.full_name}
                              </span>
                              {hasUnfinished ? (
                                <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                                  {t("route_detail.unfinished_previous_route_badge", "Previous route unfinished")}
                                </span>
                              ) : null}
                              {isBest ? (
                                <span className="shrink-0 rounded-full bg-teal-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-teal-500">
                                  {renderRecommendationHighlight("best_match")}
                                </span>
                              ) : null}
                            </span>
                            <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                              {t("route_detail.dropdown_score", "score")} {driver.score}
                            </span>
                          </button>
                        )
                      }

                      return (
                        <button
                          key={driver.driver_id}
                          type="button"
                          onClick={() => setSelectedDriverId(driver.driver_id)}
                          disabled={assignmentBlockedByStatus}
                          className={`w-full rounded-2xl border border-teal-500 bg-teal-50/60 px-4 py-4 text-left shadow-sm ring-2 ring-teal-100 transition dark:border-teal-400/60 dark:bg-teal-400/10 dark:ring-teal-400/25 ${
                            assignmentBlockedByStatus ? "cursor-not-allowed opacity-60" : ""
                          }`}
                        >
                          <div className="flex flex-col gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <p className="flex min-w-0 flex-wrap items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                                  <span className="break-words">{driver.driver_code} · {driver.full_name}</span>
                                  {warnBadge}
                                  {hasUnfinished ? (
                                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                                      {t("route_detail.unfinished_previous_route_badge", "Previous route unfinished")}
                                    </span>
                                  ) : null}
                                </p>
                                <span className="flex shrink-0 flex-wrap items-center gap-2">
                                  {isBest ? (
                                    <span className="inline-flex rounded-full bg-teal-600 px-3 py-1 text-xs font-semibold text-white dark:bg-teal-500">
                                      {renderRecommendationHighlight("best_match")}
                                    </span>
                                  ) : null}
                                  <span className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-700 dark:bg-teal-400/15 dark:text-teal-200">
                                    {t("route_detail.recommendation_selected", "Selected")}
                                  </span>
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                {t("route_detail.default_vehicle", "Default Vehicle")}: {driver.default_vehicle_code || "-"}
                              </p>
                              {hasUnfinished ? (
                                <p className="mt-2 text-sm font-medium text-red-600 dark:text-red-400 break-words">
                                  {t("route_detail.unfinished_previous_route_detail", "Unfinished route")}: {driver.unfinished_previous_route_code || "-"}
                                  {driver.unfinished_previous_route_service_date ? ` (${driver.unfinished_previous_route_service_date})` : ""}
                                  {" · "}
                                  {driver.unfinished_previous_route_completed_stops || 0}/{driver.unfinished_previous_route_total_stops || 0} {t("route_detail.stops_word", "stops")}
                                </p>
                              ) : null}

                              <div className="mt-4 border-t border-teal-200 pt-3 dark:border-teal-400/25">
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                                    {t("route_detail.score_criteria", "Score criteria")}
                                  </span>
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {t("route_detail.total_score", "Total score")}: {driver.score}
                                  </span>
                                </div>
                                <div className="mt-2 divide-y divide-teal-100 dark:divide-teal-400/15">
                                  {scoreBreakdown.map((item, index) => (
                                    <div
                                      key={`${driver.driver_id}-${item.criterion}-${index}`}
                                      className="flex items-center justify-between gap-4 py-2 text-sm"
                                    >
                                      <span className="text-slate-600 dark:text-slate-300">
                                        {scoreCriterionLabel(item, t)}
                                      </span>
                                      <span className={`shrink-0 font-semibold ${
                                        Number(item.points) < 0
                                          ? "text-red-600 dark:text-red-300"
                                          : "text-emerald-700 dark:text-emerald-300"
                                      }`}>
                                        {formatScorePoints(item.points)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {isRiskySelection ? (
                  <div className="rounded-2xl border-l-4 border-amber-400 bg-amber-50 px-4 py-3 dark:border-amber-500/70 dark:bg-amber-500/10">
                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                      {t("route_detail.override_warning_title", "You are choosing outside the recommendation")}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-amber-700 dark:text-amber-300">
                      {selectedRanked && recommendedTop
                        ? t(
                            "route_detail.override_warning_body",
                            "This driver scores {score}, against {topScore} for the best-fitting driver. They already have {load} route(s) on this service date."
                          )
                            .replace("{score}", selectedRanked.score)
                            .replace("{topScore}", recommendedTop.score)
                            .replace("{load}", selectedRanked.same_date_assignment_count)
                        : t("route_detail.override_warning_generic", "This driver is not among the best fits for this route.")}
                    </p>
                    <div className="mt-3">
                      <label className="block text-xs font-medium text-amber-800 dark:text-amber-200">
                        {t("route_detail.override_reason_label", "Reason for choosing this driver")}
                        <span className="text-red-600"> *</span>
                      </label>
                      <Select
                        value={overrideReason}
                        onChange={(event) => setOverrideReason(event.target.value)}
                        className="mt-1 w-full rounded-2xl px-4 py-3 text-sm"
                      >
                        <option value="">{t("route_detail.override_reason_placeholder", "Select a reason…")}</option>
                        <option value="customer_request">{t("route_detail.override_reason_customer", "Customer request")}</option>
                        <option value="vehicle_issue">{t("route_detail.override_reason_vehicle", "Vehicle issue")}</option>
                        <option value="driver_preference">{t("route_detail.override_reason_driver", "Driver preference")}</option>
                        <option value="other">{t("route_detail.override_reason_other", "Other")}</option>
                      </Select>
                    </div>
                  </div>
                ) : null}

                {selectedHardBlocked ? (
                  <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:border-rose-400/50 dark:bg-rose-500/10 dark:text-rose-200">
                    {selectedRanked?.availability === "unavailable"
                      ? t("route_detail.assignment_driver_on_leave")
                      : selectedRanked?.availability === "ineligible"
                        ? (selectedRanked?.competency_eligibility?.blockers || []).join("; ") || "Driver SIM or vehicle competency is not eligible."
                        : t("route_detail.assignment_driver_in_route")}
                  </p>
                ) : null}

                <div>
                  <Button
                    onClick={handleAssignDriver}
                    loading={assigning}
                    disabled={!selectedDriverId || overrideReasonMissing || assignmentBlockedByStatus || selectedHardBlocked}
                  >
                    {t("route_detail.assign_route", "Assign Route to Driver")}
                  </Button>
                </div>
                {assignmentBlockedByStatus ? (
                  <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-400/50 dark:bg-amber-500/10 dark:text-amber-200">
                    {assignmentDisabledReason}
                  </p>
                ) : null}
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {t("route_detail.decision_logged_note", "This decision is recorded: recommendation vs. choice, score, and reason.")}
                </p>
                {routeDetail?.driver_code ? (
                  <p className="text-sm text-emerald-700 dark:text-emerald-200">
                    {t("route_detail.current_assignment", "Current assignment")}: <span className="font-semibold">{routeDetail.driver_code}</span>
                  </p>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("route_detail.no_driver_assigned", "No driver has been assigned to this route yet.")}</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.operational_snapshot", "Operational Snapshot")}</h2>
              {/* <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("route_detail.operational_snapshot_help", "See how depot travel and stop service time form the route totals.")}
              </p> */}
              <div className="mt-4 space-y-4">
                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700/70">
                  <div className="bg-slate-50 px-4 py-3 dark:bg-slate-900">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("route_detail.distance_breakdown", "Distance Breakdown")}</p>
                  </div>
                  {[
                    [t("route_detail.through_last_stop", "Depot through last stop"), routeMetrics.breakdown ? `${routeMetrics.breakdown.distance_through_last_stop_km} km` : "-"],
                    [t("route_detail.return_to_depot", "Return to depot"), routeMetrics.breakdown ? `${routeMetrics.breakdown.return_to_depot_distance_km} km` : "-"],
                    [t("route_detail.full_route", "Full route"), routeMetrics.breakdown ? `${routeMetrics.breakdown.total_route_distance_km} km` : "-", true],
                  ].map(([label, value, emphasized]) => (
                    <div key={label} className="flex items-center justify-between gap-4 border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-700/70">
                      <span className="text-slate-500 dark:text-slate-400">{label}</span>
                      <strong className={emphasized ? "text-base text-slate-950 dark:text-white" : "text-slate-900 dark:text-slate-100"}>{value}</strong>
                    </div>
                  ))}
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700/70">
                  <div className="bg-slate-50 px-4 py-3 dark:bg-slate-900">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("route_detail.duration_breakdown", "Duration Breakdown")}</p>
                  </div>
                  {[
                    [t("route_detail.driving_through_last_stop", "Driving through last stop"), routeMetrics.breakdown ? minutesToText(routeMetrics.breakdown.travel_through_last_stop_duration_min, language) : "-"],
                    [t("route_detail.return_to_depot", "Return to depot"), routeMetrics.breakdown ? minutesToText(routeMetrics.breakdown.return_to_depot_duration_min, language) : "-"],
                    [t("route_detail.service_time", "Service time"), routeMetrics.breakdown ? minutesToText(routeMetrics.breakdown.service_duration_min, language) : "-"],
                    [t("route_detail.total_estimated_duration", "Total estimated duration"), routeMetrics.breakdown ? minutesToText(routeMetrics.breakdown.total_estimated_duration_min, language) : "-", true],
                  ].map(([label, value, emphasized]) => (
                    <div key={label} className="flex items-center justify-between gap-4 border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-700/70">
                      <span className="text-slate-500 dark:text-slate-400">{label}</span>
                      <strong className={emphasized ? "text-base text-slate-950 dark:text-white" : "text-slate-900 dark:text-slate-100"}>{value}</strong>
                    </div>
                  ))}
                </div>

                <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {routeMetrics.breakdown
                    ? t("route_detail.service_time_formula", "Service time: {stops} stops × {minutes} minutes.")
                        .replace("{stops}", routeMetrics.breakdown.total_stops)
                        .replace("{minutes}", routeMetrics.breakdown.service_minutes_per_stop)
                    : t("route_detail.breakdown_unavailable", "Breakdown is unavailable for this route.")}
                </p>
              </div>
            </div>

            {/* <div className="rounded-3xl border border-dashed border-teal-200 bg-teal-50/60 p-5">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{t("route_detail.next_step", "Next Step")}</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {t(
                  "route_detail.next_step_help",
                  "This page now serves as the base for map visualization. The next iteration can extend Leaflet rendering using the available route path and stop markers from the backend."
                )}
              </p>
            </div> */}
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}

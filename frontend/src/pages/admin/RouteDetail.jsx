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
    nearest_neighbor_2opt: "Nearest Neighbor + 2-Opt",
    nearest_neighbor_2opt_fallback: "Nearest Neighbor + 2-Opt",
  }
  return labels[value] || String(value || "-").replaceAll("_", " ")
}

function formatEvidenceSource(value) {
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
    return {
      totalStops: stops.length,
      totalLegDistance: totalLegDistance.toFixed(1),
      totalTravelTime,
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
      source: formatEvidenceSource(optimizationEvidence.travel_matrix_source),
      objective: formatObjective(optimizationEvidence.objective_metric),
      improvement: formatPercent(optimizationEvidence.distance_improvement_pct),
      available: true,
    }
  }, [optimizationEvidence])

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
        totalTravelMinutes: routeDetail?.total_duration_min ?? routeMetrics.totalTravelTime ?? 0,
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

  const recommendedTop = driverRecommendations[0] || null
  const selectedRanked = selectedDriverId ? rankedByDriverId.get(selectedDriverId) : null
  const selectedHardBlocked = Boolean(
    selectedRanked &&
      (selectedRanked.availability === "unavailable" ||
        (selectedRanked.availability === "busy" && selectedRanked.active_route_code))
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
          ? t("route_detail.assignment_driver_on_leave", "This driver is on leave for the route service date.")
          : t("route_detail.assignment_driver_in_route", "This driver is currently executing another route.")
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

  function renderRecommendationReason(reason) {
    return t(`route_detail.recommend_reason_${reason}`, reason.replaceAll("_", " "))
  }

  function renderRecommendationHighlight(highlight) {
    return t(`route_detail.recommend_highlight_${highlight}`, highlight.replaceAll("_", " "))
  }

  function summarizeRecommendation(driver) {
    const summaryReasons = driver.reasons
      .filter((reason) => ["no_active_route", "default_vehicle_match", "no_same_date_route", "light_same_date_load"].includes(reason))
      .slice(0, 2)

    if (!summaryReasons.length) {
      return t("route_detail.recommendation_summary_fallback", "Available for route assignment.")
    }

    return summaryReasons.map((reason) => renderRecommendationReason(reason)).join(" • ")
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
                Optimization Evidence
              </p>
              <h2 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                Route efficiency proof
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                Review how the selected route compares against the nearest-neighbor baseline using the same travel matrix.
              </p>
            </div>
            <div className="w-full sm:w-auto">
              <Button
                onClick={() => navigate(`/admin/route/${routeDetail?.route_id || routeId}/evidence${backSearch ? `?${backSearch}` : ""}`)}
                disabled={!routeDetail?.route_id}
                className="w-full px-5 text-sm font-semibold sm:w-auto"
              >
                View Optimization Evidence
              </Button>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard compact label="Selected Method" value={evidenceSummary.method} />
            <StatCard compact label="Matrix Source" value={evidenceSummary.source} />
            <StatCard compact label="Objective" value={evidenceSummary.objective} />
            <StatCard
              compact
              label="Distance Improvement"
              value={evidenceSummary.improvement}
              helper={evidenceSummary.available ? "Compared with NN + 2-Opt baseline" : "Available after the route is generated with evidence metadata"}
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

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">

          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{t("route_detail.stop_sequence", "Stop Sequence")}</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-700/70">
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

          <div className="space-y-6">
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
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t("route_detail.recommendation_title", "Recommended Drivers")}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        {t(
                          "route_detail.recommendation_help",
                          "Use this shortlist first, then confirm manually if operational conditions require a different driver."
                        )}
                      </p>
                    </div>
                    {loadingRecommendations ? (
                      <span className="text-xs font-medium text-slate-500">
                        {t("route_detail.recommendation_loading", "Loading recommendations...")}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 grid gap-3">
                    {driverRecommendations.length === 0 && !loadingRecommendations ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {t(
                          "route_detail.recommendation_empty",
                          "No recommendation is available yet. You can still assign manually from the full active driver list."
                        )}
                      </p>
                    ) : null}

                    {driverRecommendations.map((driver) => {
                      const isSelected = selectedDriverId === driver.driver_id
                      const unfinishedHint = unfinishedPreviousRouteHint(driver, t)
                      return (
                        <button
                          key={driver.driver_id}
                          type="button"
                          onClick={() => setSelectedDriverId(driver.driver_id)}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            isSelected
                              ? "border-teal-500 bg-white shadow-sm ring-2 ring-teal-100 dark:bg-slate-950 dark:ring-teal-400/25"
                              : "border-teal-200 bg-white hover:border-teal-300 hover:bg-teal-50/60 dark:border-teal-400/35 dark:bg-slate-950 dark:hover:bg-teal-400/10"
                          } ${assignmentBlockedByStatus ? "cursor-not-allowed opacity-60" : ""}`}
                          disabled={assignmentBlockedByStatus}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-base font-semibold text-slate-900 dark:text-white">
                                {driver.driver_code} - {driver.full_name}
                                {unfinishedHint ? (
                                  <span
                                    className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-xs font-bold text-amber-700 align-middle"
                                    title={unfinishedHint}
                                    aria-label={unfinishedHint}
                                  >
                                    !
                                  </span>
                                ) : null}
                              </p>
                              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                {t("route_detail.default_vehicle", "Default Vehicle")}: {driver.default_vehicle_code || "-"}
                              </p>
                              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                {t("route_detail.same_date_load", "Routes on this service date")}: {driver.same_date_assignment_count}
                              </p>
                              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{summarizeRecommendation(driver)}</p>
                            </div>
                            <span className="inline-flex w-fit rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-700">
                              {isSelected
                                ? t("route_detail.recommendation_selected", "Selected")
                                : t("route_detail.recommendation_pick", "Use Recommendation")}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {driver.highlights.map((highlight) => (
                              <span
                                key={`${driver.driver_id}-${highlight}`}
                                className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-700"
                              >
                                {renderRecommendationHighlight(highlight)}
                              </span>
                            ))}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <Select
                  value={selectedDriverId}
                  onChange={(event) => setSelectedDriverId(event.target.value)}
                  className="w-full rounded-2xl px-4 py-3 text-sm"
                  disabled={assignmentBlockedByStatus}
                >
                  <option value="">{t("route_detail.select_active_driver", "Select active driver")}</option>
                  {drivers.map((driver) => {
                    const ranked = rankedByDriverId.get(driver.id)
                    let suffix = ""
                    if (ranked) {
                      if (ranked.availability === "unavailable") {
                        suffix = ` · ${t("route_detail.dropdown_on_leave", "on leave (locked)")}`
                      } else if (ranked.availability === "busy" && ranked.active_route_code) {
                        suffix = ` · ${t("route_detail.dropdown_in_route", "in route now (locked)")}`
                      } else {
                        suffix = ` · #${ranked.rank} · ${t("route_detail.dropdown_score", "score")} ${ranked.score} · ${ranked.same_date_assignment_count} ${t("route_detail.dropdown_today", "other routes on this date")}`
                      }
                    }
                    return (
                      <option key={driver.id} value={driver.id}>
                        {driver.driver_code} - {driver.full_name}{suffix}
                      </option>
                    )
                  })}
                </Select>

                {isRiskySelection ? (
                  <div className="rounded-2xl border-l-4 border-amber-400 bg-amber-50 px-4 py-3 dark:border-amber-500/70 dark:bg-amber-500/10">
                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                      {t("route_detail.override_warning_title", "You are choosing outside the recommendation")}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-amber-700 dark:text-amber-300">
                      {selectedRanked && recommendedTop
                        ? t(
                            "route_detail.override_warning_body",
                            "This driver is rank #{rank} (score {score}) vs. the top recommendation (score {topScore}). It has {load} route(s) on this service date."
                          )
                            .replace("{rank}", selectedRanked.rank)
                            .replace("{score}", selectedRanked.score)
                            .replace("{topScore}", recommendedTop.score)
                            .replace("{load}", selectedRanked.same_date_assignment_count)
                        : t("route_detail.override_warning_generic", "This driver is not on the recommended shortlist.")}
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
                      ? t("route_detail.assignment_driver_on_leave", "This driver is on leave for the route service date.")
                      : t("route_detail.assignment_driver_in_route", "This driver is currently executing another route.")}
                  </p>
                ) : null}

                <div className="max-w-xs">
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
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("route_detail.total_stops", "Total Stops")}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{routeMetrics.totalStops}</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("route_detail.visible_inter_stop_distance", "Visible Inter-stop Distance")}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{routeMetrics.totalLegDistance} km</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("route_detail.travel_time_between_stops", "Travel Time Between Stops")}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{minutesToText(routeMetrics.totalTravelTime, language)}</p>
                </div>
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

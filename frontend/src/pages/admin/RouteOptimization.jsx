import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import DashboardIcon from "../../components/layout/DashboardIcon"
import ClusterOverviewMap from "../../components/maps/ClusterOverviewMap"
import Button from "../../components/ui/Button"
import ConfirmDialog from "../../components/ui/ConfirmDialog"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import NoticeBanner from "../../components/ui/NoticeBanner"
import Select from "../../components/ui/Select"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { getTodayInJakartaDate } from "../../lib/date"
import {
  LOW_EGRESS_MODE_ENABLED,
  LOW_EGRESS_NOTICE,
  LOW_EGRESS_OPTIMIZATION_POLL_INTERVAL_MS,
} from "../../lib/egressMode"
import { getPickupJobs, resetPickupBatch, validatePickupBatch } from "../../lib/pickupApi"
import { getVehicles } from "../../lib/resourceApi"
import {
  adjustCluster,
  createOptimizationRun,
  generateClusters,
  getOptimizationRun,
  getOptimizationRunByServiceDate,
  getOptimizationStatus,
  runRouteOptimization,
} from "../../lib/routeApi"

const ROUTE_OPTIMIZATION_CACHE_TTL_MS = 60_000
const ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY = "route_optimization_cache_invalidated_dates"
const ROUTE_OPTIMIZATION_LAST_DATE_KEY = "route_optimization_last_service_date"
const SHOW_OPTIMIZATION_SCHEDULER =
  import.meta.env.VITE_SHOW_OPTIMIZATION_SCHEDULER === "true"
const routeOptimizationRunCache = new Map()
let routeOptimizationPageCache = null

function getStoredOptimizationServiceDate() {
  try {
    return window.sessionStorage.getItem(ROUTE_OPTIMIZATION_LAST_DATE_KEY) || ""
  } catch {
    return ""
  }
}

function storeOptimizationServiceDate(serviceDate) {
  if (!serviceDate) return
  try {
    window.sessionStorage.setItem(ROUTE_OPTIMIZATION_LAST_DATE_KEY, serviceDate)
  } catch {
    // URL state still preserves the selection when session storage is unavailable.
  }
}

function getCachedOptimizationPage(serviceDate, runId) {
  if (!routeOptimizationPageCache) return null
  if (serviceDate && routeOptimizationPageCache.selectedServiceDate !== serviceDate) return null
  if (runId && routeOptimizationPageCache.currentRun?.run_id !== runId) return null
  return routeOptimizationPageCache
}

function getRouteOptimizationCacheKey(serviceDate) {
  return serviceDate || "__no_service_date__"
}

function getCachedOptimizationRun(serviceDate) {
  const cacheEntry = routeOptimizationRunCache.get(getRouteOptimizationCacheKey(serviceDate))
  if (!cacheEntry) return null
  if (Date.now() - cacheEntry.cachedAt > ROUTE_OPTIMIZATION_CACHE_TTL_MS) {
    routeOptimizationRunCache.delete(getRouteOptimizationCacheKey(serviceDate))
    return null
  }
  return cacheEntry.run
}

function setCachedOptimizationRun(serviceDate, run) {
  if (!serviceDate || !run) return
  routeOptimizationRunCache.set(getRouteOptimizationCacheKey(serviceDate), {
    cachedAt: Date.now(),
    run,
  })
}

function clearOptimizationCache(serviceDate) {
  if (!serviceDate || routeOptimizationPageCache?.selectedServiceDate === serviceDate) {
    routeOptimizationPageCache = null
  }
  if (serviceDate) {
    routeOptimizationRunCache.delete(getRouteOptimizationCacheKey(serviceDate))
    return
  }
  routeOptimizationRunCache.clear()
}

function consumeRouteOptimizationInvalidations() {
  try {
    const raw = window.sessionStorage.getItem(ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY)
    const dates = JSON.parse(raw || "[]")
    window.sessionStorage.removeItem(ROUTE_OPTIMIZATION_CACHE_INVALIDATION_KEY)
    return Array.isArray(dates) ? dates.filter(Boolean) : []
  } catch {
    return []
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

function minutesToText(value, language) {
  if (!value && value !== 0) return "-"
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  if (language === "id") {
    return hours > 0 ? `${hours}j ${minutes}m` : `${minutes}m`
  }
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

const STATUS_LABEL_KEYS = {
  idle: "status.idle",
  queued: "status.queued",
  running: "status.running",
  clustering: "status.clustering",
  clustered: "status.clustered",
  optimizing: "status.optimizing",
  success: "status.success",
  partial_success: "status.partial_success",
  superseded: "status.superseded",
  optimized: "status.optimized",
  adjusted: "status.adjusted",
  draft: "status.draft",
  pending_driver_confirmation: "status.pending_driver_confirmation",
  confirmed: "status.confirmed",
  in_progress: "status.in_progress",
}

function StatusBadge({ value }) {
  const { t } = usePreferences()
  const tones = {
    idle: "bg-slate-100 text-slate-700",
    queued: "bg-slate-100 text-slate-700",
    running: "bg-amber-100 text-amber-700",
    clustering: "bg-sky-100 text-sky-700",
    clustered: "bg-teal-100 text-teal-700",
    optimizing: "bg-amber-100 text-amber-700",
    success: "bg-emerald-100 text-emerald-700",
    partial_success: "bg-sky-100 text-sky-700",
    superseded: "bg-slate-200 text-slate-700",
    optimized: "bg-emerald-100 text-emerald-700",
    adjusted: "bg-amber-100 text-amber-700",
    draft: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {value ? t(STATUS_LABEL_KEYS[value], value.replaceAll("_", " ")) : "-"}
    </span>
  )
}

function SectionCard({ title, subtitle, icon, children, className = "" }) {
  return (
    <div className={`rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none ${className}`}>
      <div className="flex items-start gap-4">
        {icon ? (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100 dark:bg-teal-400/10 dark:text-teal-200 dark:ring-teal-400/25">
            <DashboardIcon name={icon} className="h-5 w-5" />
          </div>
        ) : null}
        <div className="border-l-4 border-teal-600 pl-4">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h2>
          {subtitle ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </div>
  )
}

function StatCard({ label, value, hint, icon, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200",
    teal: "border-teal-200",
    amber: "border-amber-200",
    emerald: "border-emerald-200",
  }

  return (
    <div className={`rounded-[24px] border bg-white p-5 shadow-sm dark:bg-slate-950 dark:shadow-none ${tones[tone] || tones.slate}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-2 text-[28px] font-semibold leading-none text-slate-900 dark:text-white">{value}</p>
        </div>
        {icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-50 text-teal-700 dark:bg-white/8 dark:text-teal-200">
            <DashboardIcon name={icon} className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      {hint ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}

function ActionTile({ step, title, description, children, tone = "primary" }) {
  const toneClass =
    tone === "secondary"
      ? "border-slate-200 bg-slate-50/80 dark:border-slate-700/70 dark:bg-slate-950"
      : "border-teal-200 bg-white dark:border-teal-400/40 dark:bg-slate-950"

  return (
    <div className={`rounded-[24px] border p-4 shadow-sm ${toneClass}`}>
      {step ? (
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          {step}
        </p>
      ) : null}
      <p className="mt-2 text-lg font-semibold leading-7 text-slate-900 dark:text-white">{title}</p>
      <div className="mt-3">{children}</div>
      <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
    </div>
  )
}

function ResultProcessingNotice({ title, description, tone = "teal" }) {
  const tones = {
    teal: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/60 dark:bg-slate-950 dark:text-teal-100",
    amber: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-300/60 dark:bg-slate-950 dark:text-amber-100",
  }

  return (
    <div className={`mb-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${tones[tone] || tones.teal}`}>
      <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      </span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-1 leading-6 opacity-90">{description}</p>
      </div>
    </div>
  )
}

function InlineLoadingBanner({ title, description }) {
  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sky-700 shadow-sm dark:border-sky-300/60 dark:bg-slate-950 dark:text-sky-100">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-sky-300 border-t-sky-600" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-sm leading-6 text-sky-700/90 dark:text-sky-100/80">{description}</p>
        </div>
      </div>
    </div>
  )
}

function InlineNextAction({
  title,
  description,
  buttonLabel,
  onClick,
  disabled = false,
  loading = false,
  tone = "teal",
  eyebrow,
}) {
  const toneClasses = {
    teal: "border-teal-200/90 bg-gradient-to-r from-teal-50 to-white dark:border-teal-400/55 dark:from-slate-950 dark:to-slate-950",
    amber: "border-amber-200/90 bg-gradient-to-r from-amber-50 to-white dark:border-amber-300/55 dark:from-slate-950 dark:to-slate-950",
  }
  const eyebrowClasses = {
    teal: "bg-teal-100 text-teal-700",
    amber: "bg-amber-100 text-amber-700",
  }
  const buttonToneClass =
    loading || disabled
      ? "px-5 py-3 text-sm font-semibold shadow-sm"
      : `px-5 py-3 text-sm font-semibold shadow-sm ${
          tone === "amber" ? "bg-amber-600 hover:bg-amber-700" : "bg-teal-600 hover:bg-teal-700"
        }`

  return (
    <div
      className={`mb-4 rounded-[22px] border px-4 py-4 shadow-sm sm:px-5 ${toneClasses[tone] || toneClasses.teal}`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${eyebrowClasses[tone] || eyebrowClasses.teal}`}
            >
              {eyebrow}
            </span>
          ) : null}
          <p className="mt-3 text-base font-semibold text-slate-900 dark:text-white sm:text-lg">{title}</p>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
        </div>
        <div className="w-full lg:w-auto lg:shrink-0">
          <Button
            onClick={onClick}
            disabled={disabled}
            loading={loading}
            className={`w-full sm:w-auto sm:min-w-[176px] ${buttonToneClass}`}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function MapStage({ run, jobs }) {
  const { t } = usePreferences()

  return (
    <SectionCard
      title={t("route_opt.map_title", "Map View")}
      subtitle={t(
        "route_opt.map_subtitle",
        "Use the map to review pickup distribution and cluster placement before moving to detailed results."
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-[20px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            {t("route_opt.map_pickup_points", "Pickup points")}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 ring-1 ring-slate-200">
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-bold text-white">
              C
            </span>
            {t("route_opt.map_cluster_centroids", "Cluster centroids")}
          </span>
          <span className="text-slate-500">
            {t(
              "route_opt.map_help",
              "Use scroll, pinch, or double-click to zoom. The map now preserves your zoom level until the underlying data changes."
            )}
          </span>
        </div>

        <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white">
          <ClusterOverviewMap jobs={jobs} run={run} />
        </div>
      </div>
    </SectionCard>
  )
}

function buildClusterAdjustmentState(cluster, labelBase = "Cluster") {
  return {
    action: "reassign_vehicle",
    vehicleCode: cluster?.vehicle_code || "",
    splitLabelA: `${cluster?.area_label || labelBase} A`,
    splitLabelB: `${cluster?.area_label || labelBase} B`,
    reason: "",
  }
}

function buildSplitLabelOptions(cluster, labelBase = "Cluster") {
  const options = []
  const seen = new Set()

  const pushOption = (label) => {
    const normalized = String(label || "").trim()
    const key = normalized.toLowerCase()
    if (!normalized || seen.has(key)) return
    seen.add(key)
    options.push(normalized)
  }

  const baseLabel = cluster?.area_label || labelBase
  pushOption(`${baseLabel} A`)
  pushOption(`${baseLabel} B`)

  if (options.length === 0) {
    pushOption(`${labelBase} A`)
    pushOption(`${labelBase} B`)
  }

  return options
}

function AdjustClusterModalContent({
  cluster,
  vehicleOptions = [],
  vehicleAssignments = new Map(),
  onClose,
  onSubmit,
  loading,
}) {
  const { t } = usePreferences()
  const [formState, setFormState] = useState(() =>
    buildClusterAdjustmentState(cluster, t("route_opt.cluster", "Cluster"))
  )
  const { action, vehicleCode, splitLabelA, splitLabelB, reason } = formState
  const canSplitCluster = (cluster?.total_jobs || 0) >= 2
  const splitLabelOptions = useMemo(
    () => buildSplitLabelOptions(cluster, t("route_opt.cluster", "Cluster")),
    [cluster, t]
  )
  const selectedVehicleAssignment = vehicleAssignments.get(vehicleCode)
  const selectedVehicleMessage =
    selectedVehicleAssignment?.cluster_id && selectedVehicleAssignment.cluster_id !== cluster.cluster_id
      ? t(
          "route_opt.reassign_vehicle_swap_hint",
          "{vehicleCode} is currently assigned to {clusterCode}. Saving this adjustment will swap the vehicle between both clusters.",
          {
            vehicleCode,
            clusterCode: selectedVehicleAssignment.cluster_code || selectedVehicleAssignment.area_label || "-",
          }
        )
      : t(
          "route_opt.reassign_vehicle_available_hint",
          "{vehicleCode} will be assigned to this cluster.",
          { vehicleCode: vehicleCode || "-" }
        )

  useEffect(() => {
    if (!canSplitCluster || splitLabelOptions.length === 0) return

    setFormState((current) => {
      let nextSplitLabelA = current.splitLabelA
      let nextSplitLabelB = current.splitLabelB

      if (!splitLabelOptions.includes(nextSplitLabelA)) {
        nextSplitLabelA = splitLabelOptions[0]
      }

      const availableForSecondLabel = splitLabelOptions.filter((option) => option !== nextSplitLabelA)
      if (
        !nextSplitLabelB ||
        nextSplitLabelB === nextSplitLabelA ||
        !availableForSecondLabel.includes(nextSplitLabelB)
      ) {
        nextSplitLabelB = availableForSecondLabel[0] || nextSplitLabelA
      }

      if (
        nextSplitLabelA === current.splitLabelA &&
        nextSplitLabelB === current.splitLabelB
      ) {
        return current
      }

      return {
        ...current,
        splitLabelA: nextSplitLabelA,
        splitLabelB: nextSplitLabelB,
      }
    })
  }, [canSplitCluster, splitLabelOptions])

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 px-4">
      <div className="relative z-[1001] w-full max-w-3xl rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">
              {t("route_opt.adjust_title", "Adjust Cluster")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "route_opt.adjust_subtitle",
                "Review capacity distribution and apply an operational adjustment before final routing."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t(
            "route_opt.capacity_review",
            "Capacity review for {clusterCode}: {bagCount} bags assigned, estimated load {capacityUsage}%, vehicle {vehicleCode}.",
            {
              clusterCode: cluster.cluster_code,
              bagCount: cluster.total_bag_count,
              capacityUsage: cluster.estimated_capacity_usage,
              vehicleCode: cluster.vehicle_code || "-",
            }
          )}
        </div>

        <div className="mt-6 space-y-4">
          <label className="flex items-start gap-3 rounded-2xl border border-slate-200 px-4 py-4">
            <input
              type="radio"
              checked={action === "reassign_vehicle"}
              onChange={() =>
                setFormState((current) => ({ ...current, action: "reassign_vehicle" }))
              }
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1">
              <p className="font-semibold text-slate-900">
                {t("route_opt.reassign_vehicle", "Reassign Vehicle")}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {t(
                  "route_opt.reassign_vehicle_desc",
                  "Choose a vehicle from the generated cluster result so you do not need to type the code manually."
                )}
              </p>
              {action === "reassign_vehicle" && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      {t("route_opt.select_vehicle", "Select Vehicle")}
                    </label>
                    <Select
                      className="border-gray-200 text-sm"
                      value={vehicleCode}
                      onChange={(event) =>
                        setFormState((current) => ({
                          ...current,
                          vehicleCode: event.target.value,
                        }))
                      }
                    >
                      {vehicleOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.assignmentLabel === "current"
                            ? t(
                                "route_opt.vehicle_option_current",
                                "{vehicleCode} - current in this cluster",
                                { vehicleCode: option.label }
                              )
                            : option.assignmentLabel === "available"
                            ? t(
                                "route_opt.vehicle_option_available",
                                "{vehicleCode} - available",
                                { vehicleCode: option.label }
                              )
                            : t(
                                "route_opt.vehicle_option_assigned",
                                "{vehicleCode} - from {clusterCode}",
                                { vehicleCode: option.label, clusterCode: option.assignmentLabel }
                              )}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    <p className="font-medium text-slate-900">
                      {t("route_opt.selected_vehicle_summary", "Selected vehicle")}
                    </p>
                    <p className="mt-1 leading-6">{selectedVehicleMessage}</p>
                  </div>
                </div>
              )}
            </div>
          </label>

          <label
            className={`flex items-start gap-3 rounded-2xl border px-4 py-4 ${
              canSplitCluster ? "border-slate-200" : "border-slate-100 bg-slate-50/70"
            }`}
          >
            <input
              type="radio"
              checked={action === "split_cluster"}
              disabled={!canSplitCluster}
              onChange={() =>
                setFormState((current) => ({ ...current, action: "split_cluster" }))
              }
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1">
              <p className={`font-semibold ${canSplitCluster ? "text-slate-900" : "text-slate-400"}`}>
                {t("route_opt.split_cluster", "Split Cluster")}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {canSplitCluster
                  ? t(
                      "route_opt.split_cluster_desc",
                      "Create two operational clusters. The system will keep the current vehicle on one split and assign the best spare active vehicle to the other."
                    )
                  : t(
                      "route_opt.split_cluster_blocked",
                      "This cluster needs at least 2 jobs before it can be split."
                    )}
              </p>
              {action === "split_cluster" && canSplitCluster && (
                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    <p className="font-medium text-slate-900">
                      {t("route_opt.split_cluster_summary", "How split works")}
                    </p>
                    <p className="mt-1 leading-6">
                      {t(
                        "route_opt.split_cluster_summary_desc",
                        "This action creates one additional cluster, redistributes the jobs, and clears the existing route result so optimization can be rerun with the new cluster structure."
                      )}
                    </p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        {t("route_opt.select_split_label_a", "Select Split Label A")}
                      </label>
                      <Select
                        className="border-gray-200 text-sm"
                        value={splitLabelA}
                        onChange={(event) =>
                          setFormState((current) => {
                            const nextSplitLabelA = event.target.value
                            const availableForSecondLabel = splitLabelOptions.filter(
                              (option) => option !== nextSplitLabelA
                            )
                            const nextSplitLabelB =
                              current.splitLabelB === nextSplitLabelA
                                ? availableForSecondLabel[0] || current.splitLabelB
                                : current.splitLabelB

                            return {
                              ...current,
                              splitLabelA: nextSplitLabelA,
                              splitLabelB: nextSplitLabelB,
                            }
                          })
                        }
                      >
                        {splitLabelOptions
                          .filter((option) => option !== splitLabelB || option === splitLabelA)
                          .map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                      </Select>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        {t("route_opt.select_split_label_b", "Select Split Label B")}
                      </label>
                      <Select
                        className="border-gray-200 text-sm"
                        value={splitLabelB}
                        onChange={(event) =>
                          setFormState((current) => ({
                            ...current,
                            splitLabelB: event.target.value,
                          }))
                        }
                      >
                        {splitLabelOptions
                          .filter((option) => option !== splitLabelA || option === splitLabelB)
                          .map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                      </Select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </label>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {t("common.reason", "Reason")}
            </label>
            <textarea
            rows={3}
            value={reason}
            onChange={(event) =>
              setFormState((current) => ({ ...current, reason: event.target.value }))
            }
            placeholder={t("route_opt.reason_placeholder", "Optional note for the adjustment log")}
            className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
          />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <div className="w-44">
            <Button
              onClick={() =>
                onSubmit({
                  action,
                  vehicle_code: action === "reassign_vehicle" ? vehicleCode || null : null,
                  split_label_a: action === "split_cluster" ? splitLabelA || null : null,
                  split_label_b: action === "split_cluster" ? splitLabelB || null : null,
                  reason: reason || null,
                })
              }
              loading={loading}
            >
              {t("route_opt.apply_adjustment", "Apply Adjustment")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function AdjustClusterModal({ open, cluster, generatedClusters = [], availableVehicles = [], onClose, onSubmit, loading }) {
  if (!open || !cluster) return null

  const vehicleAssignments = new Map()
  generatedClusters.forEach((item) => {
    if (item?.vehicle_code && !vehicleAssignments.has(item.vehicle_code)) {
      vehicleAssignments.set(item.vehicle_code, item)
    }
  })

  const vehicleOptions = []
  const seenVehicleCodes = new Set()
  const pushVehicleOption = (vehicle) => {
    const code = vehicle?.vehicle_code
    if (!code || seenVehicleCodes.has(code)) return
    seenVehicleCodes.add(code)

    const assignedCluster = vehicleAssignments.get(code)
    const assignmentLabel =
      assignedCluster?.cluster_id === cluster.cluster_id
        ? "current"
        : assignedCluster?.cluster_code || assignedCluster?.area_label || "available"

    vehicleOptions.push({
      value: code,
      label: code,
      assignmentLabel,
    })
  }

  generatedClusters.forEach((item) =>
    pushVehicleOption({
      vehicle_code: item?.vehicle_code,
    })
  )
  availableVehicles.forEach((item) => pushVehicleOption(item))
  pushVehicleOption({ vehicle_code: cluster.vehicle_code })

  return (
    <AdjustClusterModalContent
      key={cluster.cluster_id}
      cluster={cluster}
      vehicleOptions={vehicleOptions}
      vehicleAssignments={vehicleAssignments}
      onClose={onClose}
      onSubmit={onSubmit}
      loading={loading}
    />
  )
}

export default function RouteOptimizationPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const requestedServiceDate =
    searchParams.get("date") || getStoredOptimizationServiceDate() || getTodayInJakartaDate()
  const requestedRunId = searchParams.get("run") || ""
  const [cachedInitialPage] = useState(() =>
    getCachedOptimizationPage(requestedServiceDate, requestedRunId)
  )
  const [optimizationStatus, setOptimizationStatus] = useState(
    cachedInitialPage?.optimizationStatus || null
  )
  const [pickupJobs, setPickupJobs] = useState(cachedInitialPage?.pickupJobs || [])
  const [loading, setLoading] = useState(!cachedInitialPage)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(Boolean(cachedInitialPage))
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [availableVehicles, setAvailableVehicles] = useState(
    cachedInitialPage?.availableVehicles || []
  )
  const [selectedServiceDate, setSelectedServiceDate] = useState(
    cachedInitialPage?.selectedServiceDate || requestedServiceDate
  )
  const [currentRun, setCurrentRun] = useState(cachedInitialPage?.currentRun || null)
  const [selectedRunId, setSelectedRunId] = useState(
    requestedRunId || cachedInitialPage?.selectedRunId || ""
  )
  const [actionLoading, setActionLoading] = useState("")
  const [adjustingCluster, setAdjustingCluster] = useState(null)
  const [confirmAction, setConfirmAction] = useState("")
  const [resetReason, setResetReason] = useState("")
  const [isDateHydrating, setIsDateHydrating] = useState(false)
  const [highlightedResult, setHighlightedResult] = useState("")
  const persistedRunId = searchParams.get("run")
  const isActiveRun = ["queued", "clustering", "optimizing"].includes(currentRun?.status || "")
  const hasHydratedPersistedRunRef = useRef(false)
  const clusterResultRef = useRef(null)
  const routeResultRef = useRef(null)
  const lastAutoFocusKeyRef = useRef("")
  const suppressAutoFocusRef = useRef(false)
  const shouldRefreshCachedPageRef = useRef(Boolean(cachedInitialPage))
  // Tracks the last run status we reacted to, so the heavy run detail is
  // re-hydrated only on an actual status transition (not on every poll tick).
  const lastPolledStatusRef = useRef(null)

  const scrollToSection = useCallback((ref) => {
    window.requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }, [])

  useEffect(() => {
    consumeRouteOptimizationInvalidations().forEach(clearOptimizationCache)
  }, [])

  const loadPageData = useCallback(async ({ background = false, refreshCachedRun = false, skipRunHydration = false } = {}) => {
    if (!background) setLoading(true)
    setError("")

    try {
      const [statusResponse, jobsResponse, vehiclesResponse] = await Promise.allSettled([
        getOptimizationStatus(),
        getPickupJobs(),
        getVehicles(),
      ])

      const statusResult =
        statusResponse.status === "fulfilled" ? statusResponse.value : optimizationStatus
      const jobsResult = jobsResponse.status === "fulfilled" ? jobsResponse.value : pickupJobs

      if (statusResponse.status === "fulfilled") {
        setOptimizationStatus(statusResponse.value)
      }

      if (jobsResponse.status === "fulfilled") {
        setPickupJobs(jobsResponse.value)
      }

      if (vehiclesResponse.status === "fulfilled") {
        setAvailableVehicles(
          (vehiclesResponse.value || []).filter(
            (vehicle) => vehicle?.active && vehicle?.vehicle_code
          )
        )
      }

      if (statusResponse.status === "rejected" || jobsResponse.status === "rejected") {
        const firstError =
          statusResponse.status === "rejected"
            ? statusResponse.reason
            : jobsResponse.reason
        throw firstError
      }

      const firstDate = [...new Set(jobsResult.map((item) => item.service_date).filter(Boolean))].sort()[0]

      if (!selectedServiceDate) {
        setSelectedServiceDate(firstDate || "")
      }

      const runIdToHydrate = skipRunHydration
        ? ""
        : persistedRunId || (refreshCachedRun ? currentRun?.run_id : "")

      if (!skipRunHydration && runIdToHydrate && (!hasHydratedPersistedRunRef.current || refreshCachedRun)) {
        try {
          const persistedRun = await getOptimizationRun(runIdToHydrate)
          setCurrentRun(persistedRun)
          setSelectedRunId(persistedRun.run_id)
          if (persistedRun?.service_date) {
            setSelectedServiceDate(persistedRun.service_date)
          }
          hasHydratedPersistedRunRef.current = true
        } catch {
          setCurrentRun(null)
          hasHydratedPersistedRunRef.current = true
        }
      } else if (!skipRunHydration && !selectedServiceDate && statusResult?.latest_run) {
        const candidateDate = selectedServiceDate || firstDate || ""

        if (!candidateDate || statusResult.latest_run.service_date === candidateDate) {
          try {
            const latestRun = await getOptimizationRun(statusResult.latest_run.run_id)
            setCurrentRun(latestRun)
            setSelectedRunId(latestRun.run_id)
            if (latestRun?.service_date) {
              setSelectedServiceDate(latestRun.service_date)
            }
          } catch {
            setCurrentRun(null)
            setSelectedRunId("")
          }
        }
      }
      setHasLoadedOnce(true)
    } catch (err) {
      if (hasLoadedOnce) {
        setError(
          err.message ||
            t(
              "route_opt.load_error_retry",
              "The backend is temporarily unavailable. The most recent data is still shown. Please try refreshing again."
            )
        )
      } else {
        setError(
          err.message ||
            t("route_opt.load_error_initial", "Failed to load route optimization data.")
        )
      }
    } finally {
      if (!background) setLoading(false)
    }
  }, [currentRun?.run_id, hasLoadedOnce, optimizationStatus, persistedRunId, pickupJobs, selectedServiceDate, t])

  useEffect(() => {
    if (!hasLoadedOnce) {
      void loadPageData()
      return
    }

    if (shouldRefreshCachedPageRef.current) {
      shouldRefreshCachedPageRef.current = false
      void loadPageData({ background: true, refreshCachedRun: true })
    }
  }, [hasLoadedOnce, loadPageData])

  useEffect(() => {
    if (!hasLoadedOnce) return

    routeOptimizationPageCache = {
      optimizationStatus,
      pickupJobs,
      availableVehicles,
      selectedServiceDate,
      currentRun,
      selectedRunId,
    }
  }, [
    availableVehicles,
    currentRun,
    hasLoadedOnce,
    optimizationStatus,
    pickupJobs,
    selectedRunId,
    selectedServiceDate,
  ])

  useEffect(() => {
    storeOptimizationServiceDate(selectedServiceDate)
  }, [selectedServiceDate])

  useEffect(() => {
    if (!hasLoadedOnce || !selectedServiceDate) return undefined
    if (
      selectedRunId &&
      currentRun?.run_id === selectedRunId &&
      currentRun?.service_date === selectedServiceDate
    ) {
      setIsDateHydrating(false)
      return undefined
    }

    let cancelled = false
    let resolvedRun = null

    setIsDateHydrating(true)

    const hydrateRunForSelectedDate = async () => {
      try {
        const cachedRun = getCachedOptimizationRun(selectedServiceDate)
        if (cachedRun && (!selectedRunId || cachedRun.run_id === selectedRunId)) {
          resolvedRun = cachedRun
          setCurrentRun(cachedRun)
          setSelectedRunId(cachedRun.run_id)
          return
        }

        if (selectedRunId) {
          let explicitRun = null
          try {
            explicitRun = await getOptimizationRun(selectedRunId)
          } catch {
            explicitRun = null
          }
          if (cancelled) return

          if (explicitRun?.service_date === selectedServiceDate) {
            resolvedRun = explicitRun
            setCurrentRun(explicitRun || null)
            setCachedOptimizationRun(selectedServiceDate, explicitRun)
            return
          }

          setSelectedRunId("")
          setCurrentRun(null)
        }

        const runForDate = await getOptimizationRunByServiceDate(selectedServiceDate)
        if (cancelled) return
        resolvedRun = runForDate || null
        setCurrentRun(runForDate || null)
        setSelectedRunId(runForDate?.run_id || "")
        setCachedOptimizationRun(selectedServiceDate, runForDate)
      } catch (err) {
        if (cancelled) return
        setError(
          err.message ||
            t("route_opt.load_run_for_date_error")
        )
      } finally {
        if (!cancelled) {
          setIsDateHydrating(false)
          if (!resolvedRun || !["clustered", "success"].includes(resolvedRun.status || "")) {
            suppressAutoFocusRef.current = false
          }
        }
      }
    }

    void hydrateRunForSelectedDate()

    return () => {
      cancelled = true
    }
  }, [currentRun?.run_id, currentRun?.service_date, hasLoadedOnce, selectedRunId, selectedServiceDate, t])

  useEffect(() => {
    if (!currentRun?.run_id || !isActiveRun) return undefined

    const runId = currentRun.run_id
    // Re-sync the tracked status whenever the effect (re)starts for this run.
    lastPolledStatusRef.current = currentRun.status

    // Poll ONLY the lightweight status endpoint to detect progress; hydrate the
    // full run detail (which carries route geometry) once, on status transition.
    // Skip polling while the tab is hidden to avoid wasted Supabase egress.
    const intervalId = window.setInterval(async () => {
      if (document.hidden) return

      let statusValue
      try {
        statusValue = await getOptimizationStatus()
      } catch {
        return
      }

      setOptimizationStatus(statusValue)

      const latestRun = statusValue?.latest_run
      const newStatus = latestRun?.status
      const isSameRun = latestRun?.run_id === runId

      if (isSameRun && newStatus && newStatus !== lastPolledStatusRef.current) {
        try {
          const runResponse = await getOptimizationRun(runId)
          if (runResponse) {
            setCurrentRun(runResponse)
            setSelectedRunId(runResponse.run_id)
            setCachedOptimizationRun(runResponse.service_date, runResponse)
            // Advance the marker only after a successful hydrate so a failed
            // fetch is retried on the next tick.
            lastPolledStatusRef.current = newStatus
          }
        } catch {
          // Leave the marker unchanged; the next tick will retry the hydrate.
        }
      }
    }, LOW_EGRESS_OPTIMIZATION_POLL_INTERVAL_MS)

    return () => window.clearInterval(intervalId)
  }, [currentRun?.run_id, currentRun?.status, isActiveRun])

  useEffect(() => {
    if (!highlightedResult) return undefined

    const timeoutId = window.setTimeout(() => {
      setHighlightedResult("")
    }, 1800)

    return () => window.clearTimeout(timeoutId)
  }, [highlightedResult])

  useEffect(() => {
    if (!currentRun?.run_id) return

    if (
      suppressAutoFocusRef.current &&
      currentRun?.service_date === selectedServiceDate &&
      ["clustered", "success"].includes(currentRun.status || "")
    ) {
      suppressAutoFocusRef.current = false
      const target = currentRun.status === "success" ? "route" : "cluster"
      setHighlightedResult(target)
      window.setTimeout(() => {
        scrollToSection(target === "route" ? routeResultRef : clusterResultRef)
      }, 180)
      return
    }

    if (currentRun.status === "clustered" && (currentRun.clusters || []).length > 0) {
      const focusKey = `${currentRun.run_id}:clustered:${currentRun.total_clusters}`
      if (lastAutoFocusKeyRef.current !== focusKey) {
        lastAutoFocusKeyRef.current = focusKey
        scrollToSection(clusterResultRef)
      }
      return
    }

    if (currentRun.status === "success" && (currentRun.routes || []).length > 0) {
      const focusKey = `${currentRun.run_id}:success:${currentRun.total_routes}`
      if (lastAutoFocusKeyRef.current !== focusKey) {
        lastAutoFocusKeyRef.current = focusKey
        scrollToSection(routeResultRef)
      }
    }
  }, [
    currentRun?.clusters,
    currentRun?.routes,
    currentRun?.run_id,
    currentRun?.service_date,
    currentRun?.status,
    currentRun?.total_clusters,
    currentRun?.total_routes,
    selectedServiceDate,
    scrollToSection,
  ])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)

    if (selectedServiceDate) {
      nextParams.set("date", selectedServiceDate)
    } else {
      nextParams.delete("date")
    }

    if (selectedRunId || currentRun?.run_id) {
      nextParams.set("run", selectedRunId || currentRun.run_id)
    } else {
      nextParams.delete("run")
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [currentRun?.run_id, searchParams, selectedRunId, selectedServiceDate, setSearchParams])

  const batchJobs = useMemo(
    () => pickupJobs.filter((item) => item.service_date === selectedServiceDate),
    [pickupJobs, selectedServiceDate]
  )

  const waitingJobs = useMemo(
    () => batchJobs.filter((item) => item.optimization_status === "waiting"),
    [batchJobs]
  )

  const draftJobs = useMemo(
    () => batchJobs.filter((item) => item.request_status === "draft"),
    [batchJobs]
  )

  const validatedJobs = useMemo(
    () => batchJobs.filter((item) => item.request_status === "validated"),
    [batchJobs]
  )
  const showValidateStep = draftJobs.length > 0
  const isBatchReady =
    Boolean(selectedServiceDate) &&
    draftJobs.length === 0 &&
    waitingJobs.length > 0 &&
    !isActiveRun
  const validateStepLabel = t("route_opt.step_validate", "Step 2")
  const generateStepLabel = showValidateStep
    ? t("route_opt.step_generate_with_validate", "Step 3")
    : t("route_opt.step_generate", "Step 2")
  const optimizeStepLabel = showValidateStep
    ? t("route_opt.step_optimize_with_validate", "Step 4")
    : t("route_opt.step_optimize", "Step 3")
  const isClusterQueuedOrRunning =
    actionLoading === "clusters" ||
    currentRun?.status === "queued" ||
    currentRun?.status === "clustering"
  const isRouteOptimizationRunning =
    actionLoading === "optimize" || currentRun?.status === "optimizing"
  const canRunOptimization =
    Boolean(currentRun?.clusters?.length) &&
    ["clustered", "partial_success"].includes(currentRun?.status || "") &&
    !isActiveRun
  const runOptimizationLabel =
    currentRun?.status === "partial_success"
      ? t("route_opt.rerun_optimization", "Optimize Routes Again")
      : currentRun?.status === "success"
        ? t("route_opt.optimization_complete", "Optimization Complete")
        : t("route_opt.run_optimization", "Optimize Routes")
  const clusterProcessingTitle =
    currentRun?.status === "queued"
      ? t("route_opt.cluster_processing_queued_title", "Cluster job is queued")
      : t("route_opt.cluster_processing_title", "Cluster generation is in progress")
  const clusterProcessingDescription =
    currentRun?.status === "queued"
      ? t(
          "route_opt.cluster_processing_queued_description",
          "The cluster request has been submitted to the worker queue. The result table will update automatically as soon as processing starts."
        )
      : t(
          "route_opt.cluster_processing_description",
          "Pickup jobs are currently being grouped into operational clusters. This result table will fill automatically when processing finishes."
        )
  const routeProcessingTitle = t(
    "route_opt.route_processing_title",
    "Route optimization is in progress"
  )
  const routeProcessingDescription = t(
    "route_opt.route_processing_description",
    "The GA engine is currently calculating route order, distance, and fuel estimates. This table will update automatically when the final route output is ready."
  )
  const firstRoute = currentRun?.routes?.[0] || null
  const routeOptimizationSnapshot = useMemo(() => {
    const nextRecommendedStep = !selectedServiceDate
      ? "Select Service Date"
      : loading
        ? "Wait for page data"
        : draftJobs.length > 0
          ? "Validate Pickup Batch"
          : waitingJobs.length === 0
            ? "Prepare Waiting Jobs"
            : !currentRun?.clusters?.length
              ? "Generate Clusters"
              : !currentRun?.routes?.length
                ? "Run Route Optimization"
                : "Review Generated Routes"

    return {
      pageTitle: "Route Optimization",
      visibleActions: [
        "Select Service Date",
        ...(showValidateStep ? ["Validate Pickup Batch"] : []),
        "Generate Clusters",
        "Run Route Optimization",
        ...(firstRoute ? ["Open Route Detail"] : []),
      ],
      summaryCards: [
        { label: "Service Date", value: selectedServiceDate || "-" },
        { label: "Run Status", value: currentRun?.status || "idle" },
        { label: "Waiting Jobs", value: waitingJobs.length },
        { label: "Routes", value: currentRun?.total_routes ?? 0 },
      ],
      pageState: {
        status: error
          ? "error"
          : loading
            ? "loading"
            : currentRun?.status || (waitingJobs.length > 0 ? "ready" : "idle"),
        loading,
        error: error || "",
      },
      pageData: {
        serviceDate: selectedServiceDate || null,
        runCode: currentRun?.run_code || null,
        runStatus: currentRun?.status || "idle",
        waitingJobs: waitingJobs.length,
        draftJobs: draftJobs.length,
        validatedJobs: validatedJobs.length,
        totalClusters: currentRun?.total_clusters ?? 0,
        totalRoutes: currentRun?.total_routes ?? 0,
        lowEgressMode: LOW_EGRESS_MODE_ENABLED,
        nextRecommendedStep,
      },
    }
  }, [
    currentRun?.clusters?.length,
    currentRun?.run_code,
    currentRun?.routes?.length,
    currentRun?.status,
    currentRun?.total_clusters,
    currentRun?.total_routes,
    draftJobs.length,
    error,
    firstRoute,
    loading,
    selectedServiceDate,
    showValidateStep,
    validatedJobs.length,
    waitingJobs.length,
  ])
  useRegisterPageSnapshot(routeOptimizationSnapshot)

  async function handleCreateRunAndGenerateClusters() {
    if (!selectedServiceDate) {
      setError(
        t(
          "route_opt.error_select_service_date_generate",
          "Select a service date before starting cluster generation."
        )
      )
      return
    }

    if (waitingJobs.length === 0) {
      setError(
        t(
          "route_opt.error_no_waiting_jobs",
          "No waiting pickup jobs are available for the selected service date."
        )
      )
      return
    }

    setActionLoading("clusters")
    setError("")
    setSuccess("")

    try {
      clearOptimizationCache(selectedServiceDate)
      const run = await createOptimizationRun({
        service_date: selectedServiceDate,
        trigger_type: "manual",
        job_codes: waitingJobs.map((job) => job.job_code),
        force_run: false,
      })

      const queuedRun = await generateClusters(run.run_id)
      setCurrentRun(queuedRun)
      setSelectedRunId(queuedRun.run_id)
      setCachedOptimizationRun(queuedRun.service_date, queuedRun)
      setSuccess(
        t(
          "route_opt.success_generate_started",
          "Cluster generation has started for {count} pickup jobs. The page will refresh automatically.",
          { count: queuedRun.total_jobs }
        )
      )
      scrollToSection(clusterResultRef)
      try {
        const refreshedStatus = await getOptimizationStatus()
        setOptimizationStatus(refreshedStatus)
      } catch {
        // Keep the queued run visible even if the status endpoint hiccups.
      }
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_generate", "Failed to generate clusters.")
      )
    } finally {
      setActionLoading("")
    }
  }

  async function handleRunOptimization() {
    if (!currentRun?.run_id) {
      setError(
        t(
          "route_opt.error_generate_first",
          "Generate clusters before running route optimization."
        )
      )
      return
    }
    if (!canRunOptimization) {
      setError(
        currentRun.status === "success"
          ? t(
              "route_opt.error_adjust_before_rerun",
              "This run is already complete. Adjust a cluster before optimizing routes again."
            )
          : t(
              "route_opt.error_run_not_ready",
              "The current run is not ready for route optimization."
            )
      )
      return
    }

    setActionLoading("optimize")
    setError("")
    setSuccess("")

    try {
      clearOptimizationCache(currentRun.service_date || selectedServiceDate)
      const optimizingRun = await runRouteOptimization(currentRun.run_id)
      setCurrentRun(optimizingRun)
      setSelectedRunId(optimizingRun.run_id)
      setCachedOptimizationRun(optimizingRun.service_date, optimizingRun)
      setSuccess(
        t(
          "route_opt.success_optimization_started",
          "Route optimization has started. This run will keep refreshing until the final result is ready."
        )
      )
      scrollToSection(routeResultRef)
      try {
        const refreshedStatus = await getOptimizationStatus()
        setOptimizationStatus(refreshedStatus)
      } catch {
        // Keep the optimizing run visible even if the status endpoint hiccups.
      }
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_optimization", "Failed to run route optimization.")
      )
    } finally {
      setActionLoading("")
    }
  }

  async function handleRefreshCurrentRun() {
    if (!currentRun?.run_id) {
      await loadPageData()
      return
    }

    setActionLoading("refresh")
    setError("")

    try {
      clearOptimizationCache(currentRun.service_date || selectedServiceDate)
      const refreshedRun = await getOptimizationRun(currentRun.run_id)
      const refreshedStatus = await getOptimizationStatus()
      setCurrentRun(refreshedRun)
      setSelectedRunId(refreshedRun.run_id)
      setCachedOptimizationRun(refreshedRun.service_date, refreshedRun)
      setOptimizationStatus(refreshedStatus)
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_refresh", "Failed to refresh the current optimization run.")
      )
    } finally {
      setActionLoading("")
    }
  }

  async function handleResetBatch() {
    if (!selectedServiceDate) {
      setError(
        t(
          "route_opt.error_select_service_date_reset",
          "Select a service date before resetting the batch."
        )
      )
      return
    }

    setResetReason("")
    setConfirmAction("reset")
  }

  async function confirmResetBatch() {
    const reason = resetReason.trim()
    if (!reason) {
      setError(t("route_opt.reset_reason_required", "A reset reason is required."))
      return
    }
    setConfirmAction("")

    setActionLoading("reset")
    setError("")
    setSuccess("")

    try {
      clearOptimizationCache(selectedServiceDate)
      const result = await resetPickupBatch(selectedServiceDate, reason)
      setCurrentRun(null)
      setSelectedRunId("")
      setHighlightedResult("")
      setAdjustingCluster(null)
      hasHydratedPersistedRunRef.current = true
      suppressAutoFocusRef.current = true
      lastAutoFocusKeyRef.current = ""
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete("run")
      setSearchParams(nextParams, { replace: true })
      setSuccess(
        t(
          "route_opt.success_reset_batch",
          "{count} pickup jobs were reset to waiting for {serviceDate}. Generate clusters to start a new run.",
          { count: result.total_queued, serviceDate: selectedServiceDate }
        )
      )
      await loadPageData({ skipRunHydration: true })
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_reset", "Failed to reset the pickup batch.")
      )
    } finally {
      setActionLoading("")
      setResetReason("")
    }
  }

  async function handleValidateBatch() {
    if (!selectedServiceDate) {
      setError(
        t(
          "route_opt.error_select_service_date_validate",
          "Select a service date before validating the batch."
        )
      )
      return
    }

    if (draftJobs.length === 0) {
      setError(
        t(
          "route_opt.error_all_validated",
          "All pickup jobs in this batch are already validated."
        )
      )
      return
    }

    setConfirmAction("validate")
  }

  async function confirmValidateBatch() {
    setConfirmAction("")

    setActionLoading("validate")
    setError("")
    setSuccess("")

    try {
      clearOptimizationCache(selectedServiceDate)
      const result = await validatePickupBatch(selectedServiceDate)
      setSuccess(
        t(
          "route_opt.success_validate_batch",
          "{count} pickup jobs were updated to validated for {serviceDate}.",
          { count: result.total_queued, serviceDate: selectedServiceDate }
        )
      )
      await loadPageData()
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_validate", "Failed to validate the pickup batch.")
      )
    } finally {
      setActionLoading("")
    }
  }

  async function handleAdjustCluster(payload) {
    if (!adjustingCluster) return

    setActionLoading("adjust")
    setError("")
    setSuccess("")

    try {
      clearOptimizationCache(currentRun.service_date || selectedServiceDate)
      await adjustCluster(adjustingCluster.cluster_id, payload)
      const refreshedRun = await getOptimizationRun(currentRun.run_id)
      setCurrentRun(refreshedRun)
      setSelectedRunId(refreshedRun.run_id)
      setCachedOptimizationRun(refreshedRun.service_date, refreshedRun)
      setSuccess(
        t(
          "route_opt.success_adjust_applied",
          "The adjustment has been applied to {clusterCode}.",
          { clusterCode: adjustingCluster.cluster_code }
        )
      )
      setAdjustingCluster(null)
    } catch (err) {
      setError(
        err.message ||
          t("route_opt.error_failed_adjust", "Failed to adjust the cluster.")
      )
    } finally {
      setActionLoading("")
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <SectionCard
          icon="route"
          title={t("route_opt.title", "Route Optimization")}
          subtitle={t(
            "route_opt.subtitle",
            "Prepare a single service date, review operational readiness, then generate cluster and route outputs for dispatch review."
          )}
        >
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-2xl">
              {/* <p className="text-sm leading-6 text-slate-600">
                {t(
                  "route_opt.summary_intro",
                  "Use this workspace to confirm the service date, review map distribution, and finalize route output without losing operational context."
                )}
              </p> */}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[520px] xl:grid-cols-4">
              <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{t("route_opt.summary_date", "Date")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900">{selectedServiceDate || "-"}</p>
              </div>
              <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{t("route_opt.summary_run", "Run")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900">{currentRun?.run_code || "-"}</p>
                <div className="mt-2">
                  <StatusBadge value={currentRun?.status || "idle"} />
                </div>
              </div>
              <div className="rounded-[22px] border border-teal-200 bg-teal-50/40 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{t("route_opt.summary_waiting", "Waiting")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900">{waitingJobs.length}</p>
              </div>
              <div className="rounded-[22px] border border-amber-200 bg-amber-50/40 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{t("route_opt.summary_routes", "Routes")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900">{currentRun?.total_routes ?? 0}</p>
              </div>
            </div>
          </div>
        </SectionCard>

        <ErrorAlert
          message={error}
          onRefresh={loadPageData}
          onClose={() => setError("")}
        />

        {LOW_EGRESS_MODE_ENABLED ? (
          <NoticeBanner
            message={`${LOW_EGRESS_NOTICE} Active optimization runs now poll less often to reduce repeated reads.`}
            tone="info"
          />
        ) : null}

        <ConfirmDialog
          open={confirmAction === "reset" || confirmAction === "validate"}
          title={
            confirmAction === "reset"
              ? t("route_opt.reset_batch", "Reset Batch")
              : t("route_opt.validate_batch", "Validate Batch")
          }
          message={
            confirmAction === "reset"
              ? t(
                  "route_opt.confirm_reset_batch",
                  "Reset pickup jobs for {serviceDate} to waiting and close the current optimization run? Previous results remain available in history.",
                  { serviceDate: selectedServiceDate }
                )
              : t(
                  "route_opt.confirm_validate_batch",
                  "Validate all draft pickup jobs for {serviceDate} so the batch is ready for operations review?",
                  { serviceDate: selectedServiceDate }
                )
          }
          confirmLabel={
            confirmAction === "reset"
              ? t("route_opt.reset_batch", "Reset Batch")
              : t("route_opt.validate_batch", "Validate Batch")
          }
          cancelLabel={t("admin.cancel", "Cancel")}
          loading={actionLoading === "reset" || actionLoading === "validate"}
          confirmDisabled={confirmAction === "reset" && !resetReason.trim()}
          onConfirm={() => {
            if (confirmAction === "reset") {
              void confirmResetBatch()
              return
            }
            void confirmValidateBatch()
          }}
          onClose={() => {
            if (!actionLoading) {
              setConfirmAction("")
              setResetReason("")
            }
          }}
          tone={confirmAction === "reset" ? "slate" : "teal"}
        >
          {confirmAction === "reset" ? (
            <div>
              <label htmlFor="reset-batch-reason" className="text-sm font-medium text-slate-700">
                {t("route_opt.reset_reason_label", "Reset reason")}
              </label>
              <textarea
                id="reset-batch-reason"
                rows={3}
                maxLength={1000}
                value={resetReason}
                onChange={(event) => setResetReason(event.target.value)}
                placeholder={t(
                  "route_opt.reset_reason_placeholder",
                  "Explain why this batch must be optimized again"
                )}
                className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              />
            </div>
          ) : null}
        </ConfirmDialog>

        {success && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t(
              "route_opt.syncing",
              "Synchronizing the pickup batch, active run, and latest map summary."
            )}
          </div>
        )}

        {isDateHydrating && !loading && (
          <InlineLoadingBanner
            title={t("route_opt.loading_saved_title", "Loading saved result")}
            description={t(
              "route_opt.loading_saved_description",
              "The system is checking whether this service date already has cluster and route outputs."
            )}
          />
        )}

        <SectionCard
          icon="layers"
          title={t("route_opt.workflow_title", "Workflow")}
          subtitle={t(
            "route_opt.workflow_subtitle",
            "Select the service date first, then complete the operational steps in sequence before reviewing the map and final outputs."
          )}
        >
          <div
            className={`grid gap-4 ${
              showValidateStep
                ? "xl:grid-cols-[260px_repeat(4,minmax(0,1fr))] xl:items-start"
                : "xl:grid-cols-[260px_repeat(3,minmax(0,1fr))] xl:items-start"
            }`}
          >
            <div className="space-y-3 rounded-[20px] border border-slate-200 bg-slate-50 p-4">
              <div className="rounded-[18px] border border-slate-200 bg-white px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-400">{t("route_opt.current_run", "Current Run")}</p>
                <p className="mt-2 text-base font-semibold text-slate-900">{currentRun?.run_code || t("route_opt.no_active_run", "No active run")}</p>
                <div className="mt-2">
                  <StatusBadge value={currentRun?.status || "idle"} />
                </div>
              </div>
              {SHOW_OPTIMIZATION_SCHEDULER && (
                <div className="rounded-[18px] border border-slate-200 bg-white px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-400">{t("route_opt.scheduler", "Scheduler")}</p>
                  <p className="mt-2 text-base font-semibold text-slate-900">{formatDateTime(optimizationStatus?.next_run_at, language)}</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Every {optimizationStatus?.batch_window_minutes || 0} minutes
                  </p>
                </div>
              )}
              {isBatchReady && (
                <div className="rounded-[18px] border border-emerald-200 bg-emerald-50 px-2 py-2 text-sm text-emerald-700">
                  {t(
                    "route_opt.batch_ready",
                    "Batch ready for clustering."
                  )}
                </div>
              )}
            </div>

            <div className="rounded-[24px] border border-teal-200 bg-teal-50/40 p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                {t("route_opt.step_service_date", "Step 1")}
              </p>
              <label className="mt-2 block text-lg font-semibold text-slate-900">{t("route_opt.select_service_date", "Select Service Date")}</label>
              <div className="mt-4">
                <DatePicker
                  value={selectedServiceDate}
                  onChange={(event) => {
                    suppressAutoFocusRef.current = true
                    setIsDateHydrating(true)
                    setSelectedServiceDate(event.target.value)
                    setSelectedRunId("")
                    setCurrentRun(null)
                  }}
                  className="route-date-input w-full rounded-[20px] border-teal-200 px-4 py-4 text-lg font-semibold text-slate-900 shadow-sm"
                />
              </div>
              {isDateHydrating && (
                <p className="mt-3 text-sm text-sky-700">
                  {t(
                    "route_opt.loading_saved_short",
                    "Loading saved cluster and route results for this date..."
                  )}
                </p>
              )}
              {/* <p className="mt-4 text-sm leading-6 text-slate-600">
                {t(
                  "route_opt.select_service_date_help",
                  "Choose the service date so the system can load the pickup batch that will be used for clustering."
                )}
              </p> */}
            </div>

            {showValidateStep && (
              <ActionTile
                step={validateStepLabel}
                title={t("route_opt.validate_batch", "Validate Batch")}
                description={t(
                  "route_opt.validate_desc",
                  "Confirm any remaining draft pickup jobs before they enter the optimization workflow."
                )}
              >
                <div className="space-y-4">
                  <StatCard
                    label={t("route_opt.validated", "Validated")}
                    value={validatedJobs.length}
                    hint={t("route_opt.validated_hint", "{draftCount} draft jobs remaining", {
                      draftCount: draftJobs.length,
                    })}
                    icon="check"
                    tone="emerald"
                  />
                  <Button
                    onClick={handleValidateBatch}
                    loading={actionLoading === "validate"}
                    disabled={!selectedServiceDate || draftJobs.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    {t("route_opt.validate_batch", "Validate Batch")}
                  </Button>
                </div>
              </ActionTile>
            )}

            <ActionTile
              step={generateStepLabel}
              title={t("route_opt.generate_clusters", "Generate Clusters")}
              // description={t(
              //   "route_opt.generate_desc",
              //   "Group waiting pickup jobs into operational clusters that are ready for map review and routing."
              // )}
            >
              <div className="space-y-4">
                <StatCard
                  label={t("route_opt.waiting_jobs", "Waiting Jobs")}
                  value={waitingJobs.length}
                  hint={t("route_opt.waiting_hint", "Ready to clustering ")}
                  icon="layers"
                  tone="teal"
                />
                <Button
                  onClick={handleCreateRunAndGenerateClusters}
                  loading={actionLoading === "clusters"}
                  disabled={!selectedServiceDate || waitingJobs.length === 0 || isActiveRun}
                >
                  {t("route_opt.generate_clusters", "Generate Clusters")}
                </Button>
              </div>
            </ActionTile>

            <ActionTile
              step={optimizeStepLabel}
              title={t("route_opt.run_optimization", "Run Optimization")}
              // description={t(
              //   "route_opt.optimize_desc",
              //   "Finalize the route order after the cluster output has been reviewed and confirmed."
              // )}
            >
              <div className="space-y-4">
                <StatCard
                  label={t("route_opt.routes_ready", "Routes Ready")}
                  value={currentRun?.total_routes ?? 0}
                  hint={
                    currentRun?.optimization_summary?.total_distance_km
                      ? `${currentRun.optimization_summary.total_distance_km} km total distance`
                      : t("route_opt.not_optimized", "Not optimized yet")
                  }
                  icon="map"
                  tone="amber"
                />
                <Button
                  onClick={handleRunOptimization}
                  loading={actionLoading === "optimize"}
                  disabled={!canRunOptimization}
                >
                  {runOptimizationLabel}
                </Button>
              </div>
            </ActionTile>

          </div>

          <div className="mt-4 rounded-[24px] border border-slate-200 bg-slate-50 p-4 shadow-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t("route_opt.preview_title", "Pickup Batch Preview")}
                </p>
                <p className="text-sm text-slate-500">
                  {t(
                    "route_opt.preview_subtitle",
                    "A concise preview of the source batch before you continue to the map and final operational outputs."
                  )}
                </p>
              </div>
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                {t("route_opt.preview_jobs_count", "{count} jobs", { count: batchJobs.length })}
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                <p className="text-sm text-slate-500">
                  {t("route_opt.selected_service_date", "Selected Service Date")}
                </p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{selectedServiceDate || "-"}</p>
              </div>
              <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                <p className="text-sm text-slate-500">
                  {t("route_opt.batch_health", "Batch Health")}
                </p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
                  {t("route_opt.batch_health_value", "{validated}/{total} validated", {
                    validated: validatedJobs.length,
                    total: batchJobs.length,
                  })}
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="max-h-[360px] overflow-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.job_code", "Job Code")}</th>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.node", "Node")}</th>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.area", "Area")}</th>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.bags", "Bags")}</th>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.request", "Request")}</th>
                      <th className="px-4 py-3 font-semibold">{t("route_opt.optimization", "Optimization")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {batchJobs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          {t("route_opt.preview_empty", "No pickup jobs are available for the selected service date.")}
                        </td>
                      </tr>
                    )}
                    {batchJobs.map((job) => (
                      <tr key={job.job_code}>
                        <td className="px-4 py-3 font-medium text-slate-900">{job.job_code}</td>
                        <td className="px-4 py-3">{job.node_code}</td>
                        <td className="px-4 py-3">{job.service_area || "-"}</td>
                        <td className="px-4 py-3">{job.estimated_bag_count}</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={job.request_status} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={job.optimization_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px_220px] xl:items-start">
            <div className="rounded-[20px] border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">{t("route_opt.output_snapshot", "Output Snapshot")}</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {currentRun?.total_clusters ?? 0} clusters and {currentRun?.total_routes ?? 0} routes
              </p>
              <p className="mt-2 text-sm text-slate-500">
                {t(
                  "route_opt.output_snapshot_help",
                  "The primary cluster and route outputs remain available in the main result tables below the map."
                )}
              </p>
            </div>

            <Button
              onClick={handleRefreshCurrentRun}
              loading={actionLoading === "refresh"}
              className="bg-slate-700 hover:bg-slate-800"
            >
              {t("route_opt.refresh_run", "Refresh Run")}
            </Button>
            <Button
              onClick={handleResetBatch}
              loading={actionLoading === "reset"}
              className="bg-rose-600 hover:bg-rose-700"
            >
              {t("route_opt.reset_batch", "Reset Batch")}
            </Button>
          </div>
        </SectionCard>

        <MapStage run={currentRun} jobs={batchJobs} />

        <div className="grid gap-6 2xl:grid-cols-2">
          <SectionCard
            className="scroll-mt-24"
            ref={undefined}
            icon="layers"
            title={t("route_opt.cluster_result_title", "Cluster Result")}
            subtitle={t(
              "route_opt.cluster_result_subtitle",
              "Primary output from cluster generation. Review capacity balance and adjust assignments directly from this table."
            )}
          >
            {(currentRun?.clusters || []).length > 0 && !isClusterQueuedOrRunning ? (
              <InlineNextAction
                tone="teal"
                eyebrow={t("route_opt.quick_action_label", "Quick action")}
                title={t("route_opt.cluster_next_action_title", "Cluster review is ready")}
                description={t(
                  "route_opt.cluster_next_action_desc",
                  "Keep the main action in the workflow panel as the source of truth, but use this shortcut after reviewing the table if you are ready to continue to route optimization."
                )}
                buttonLabel={runOptimizationLabel}
                onClick={handleRunOptimization}
                disabled={!canRunOptimization}
                loading={actionLoading === "optimize"}
              />
            ) : null}
            {isClusterQueuedOrRunning && (
              <ResultProcessingNotice
                tone="teal"
                title={clusterProcessingTitle}
                description={clusterProcessingDescription}
              />
            )}
            <div
              ref={clusterResultRef}
              className={`scroll-mt-24 max-h-[520px] overflow-auto rounded-2xl border transition-all duration-500 ${
                highlightedResult === "cluster"
                  ? "border-teal-300 ring-4 ring-teal-100"
                  : "border-slate-100"
              }`}
            >
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.cluster", "Cluster")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.area", "Area")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.total_jobs", "Total Jobs")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.vehicle", "Vehicle")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.capacity", "Capacity")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.status", "Status")}</th>
                    <th className="sticky right-0 z-10 border-l border-slate-200 bg-teal-50 px-4 py-3 font-semibold text-teal-700 shadow-[-8px_0_16px_rgba(15,23,42,0.06)]">
                      {t("route_opt.action", "Action")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {(currentRun?.clusters || []).length === 0 && !isClusterQueuedOrRunning && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        {t(
                          "route_opt.cluster_empty",
                          "Generate clusters first to review operational grouping and capacity balance."
                        )}
                      </td>
                    </tr>
                  )}
                  {(currentRun?.clusters || []).map((cluster) => (
                    <tr key={cluster.cluster_id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{cluster.cluster_code}</td>
                      <td className="px-4 py-3">{cluster.area_label}</td>
                      <td className="px-4 py-3">{cluster.total_jobs}</td>
                      <td className="px-4 py-3">{cluster.vehicle_code || "-"}</td>
                      <td className="px-4 py-3">{cluster.estimated_capacity_usage}%</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={cluster.cluster_status} />
                      </td>
                      <td className="sticky right-0 border-l border-slate-200 bg-white px-4 py-3 shadow-[-8px_0_16px_rgba(15,23,42,0.05)]">
                        <button
                          type="button"
                          onClick={() => setAdjustingCluster(cluster)}
                          className="w-full rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-100"
                        >
                          {t("route_opt.adjust_cluster", "Adjust")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard
            className="scroll-mt-24"
            icon="map"
            title={t("route_opt.route_result_title", "Route Result")}
            subtitle={t(
              "route_opt.route_result_subtitle",
              "Primary route output for dispatch review after optimization has completed."
            )}
          >
            {firstRoute ? (
              <InlineNextAction
                tone="amber"
                eyebrow={t("route_opt.quick_action_label", "Quick action")}
                title={t("route_opt.route_next_action_title", "Route output is ready for map review")}
                description={t(
                  "route_opt.route_next_action_desc",
                  "After checking the table, open a route detail to inspect the road-following geometry and depot-to-stop path directly on the map."
                )}
                buttonLabel={t("route_opt.view_first_route_map", "Open First Route Map")}
                onClick={() =>
                  navigate(
                    `/admin/route/${firstRoute.route_id}?${new URLSearchParams({
                      ...Object.fromEntries(searchParams.entries()),
                      date: selectedServiceDate || searchParams.get("date") || "",
                      focus: "map",
                      run: currentRun?.run_id || searchParams.get("run") || "",
                    }).toString()}`
                  )
                }
              />
            ) : null}
            {isRouteOptimizationRunning && (
              <ResultProcessingNotice
                tone="amber"
                title={routeProcessingTitle}
                description={routeProcessingDescription}
              />
            )}
            <div
              ref={routeResultRef}
              className={`scroll-mt-24 max-h-[520px] overflow-auto rounded-2xl border transition-all duration-500 ${
                highlightedResult === "route"
                  ? "border-teal-300 ring-4 ring-teal-100"
                  : "border-slate-100"
              }`}
            >
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.route", "Route")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.vehicle", "Vehicle")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.distance", "Distance")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.time", "Time")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.fuel", "Fuel")}</th>
                    <th className="px-4 py-3 font-semibold">{t("route_opt.status", "Status")}</th>
                    <th className="sticky right-0 z-10 border-l border-slate-200 bg-amber-50 px-4 py-3 font-semibold text-amber-700 shadow-[-8px_0_16px_rgba(15,23,42,0.06)]">
                      {t("route_opt.action", "Action")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {(currentRun?.routes || []).length === 0 && !isRouteOptimizationRunning && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        {t(
                          "route_opt.route_empty",
                          "Run route optimization to review the finalized route output."
                        )}
                      </td>
                    </tr>
                  )}
                  {(currentRun?.routes || []).map((route) => (
                    <tr key={route.route_id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{route.route_code}</td>
                      <td className="px-4 py-3">{route.vehicle_code || "-"}</td>
                      <td className="px-4 py-3">{route.total_distance_km} km</td>
                        <td className="px-4 py-3">{minutesToText(route.estimated_duration_min, language)}</td>
                      <td className="px-4 py-3">{route.estimated_fuel_l} L</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={route.route_status} />
                      </td>
                      <td className="sticky right-0 border-l border-slate-200 bg-white px-4 py-3 shadow-[-8px_0_16px_rgba(15,23,42,0.05)]">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/admin/route/${route.route_id}?${new URLSearchParams({
                                ...Object.fromEntries(searchParams.entries()),
                                date: selectedServiceDate || searchParams.get("date") || "",
                                focus: "map",
                                run: currentRun?.run_id || searchParams.get("run") || "",
                              }).toString()}`
                            )
                          }
                          className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100"
                        >
                          {t("route_opt.view_detail", "View Detail")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

      </div>

    <AdjustClusterModal
        open={Boolean(adjustingCluster)}
        cluster={adjustingCluster}
        generatedClusters={currentRun?.clusters || []}
        availableVehicles={availableVehicles}
        onClose={() => setAdjustingCluster(null)}
        onSubmit={handleAdjustCluster}
        loading={actionLoading === "adjust"}
      />
    </AdminLayout>
  )
}

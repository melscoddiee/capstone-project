import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useLocation, useNavigate } from "react-router-dom"

import DriverLayout from "../../components/layout/DriverLayout"
import DashboardIcon from "../../components/layout/DashboardIcon"
import RouteExecutionMap from "../../components/maps/RouteExecutionMap"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { DriverProfileWorkspace } from "./CompleteProfile"
import {
  completeAssignedStop,
  closeAssignedRoute,
  getCachedDriverDashboard,
  getDriverDashboard,
  interruptAssignedRoute,
  pushDriverLocation,
  rejectAssignedRoute,
  refreshDriverDashboard,
  startAssignedRoute,
} from "../../lib/driverApi"
import { uploadDriverRouteEvidenceToStorage } from "../../lib/storage"
import { useAuth } from "../../hooks/useAuth"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { canAccessEcoBaliRouteModule, formatSiteLabel } from "../../utils/authFlow"

const DRIVER_MENU = [
  { labelKey: "common.dashboard", label: "Dashboard", path: "/driver/dashboard", icon: "dashboard" },
  { labelKey: "common.history", label: "History", path: "/driver/history", icon: "clock" },
  { labelKey: "common.route", label: "Route", path: "/driver/route", icon: "route" },
  { labelKey: "common.notifications", label: "Notifications", path: "/driver/notifications", icon: "bell" },
  { labelKey: "common.profile", label: "Profile", path: "/driver/profile", icon: "user" },
]

const ISSUE_TYPES = [
  { value: "driver_unavailable", labelKey: "driver.issue_unavailable", fallback: "Sudden unavailability", icon: "clock" },
  { value: "vehicle_problem", labelKey: "driver.issue_vehicle", fallback: "Vehicle problem", icon: "truck" },
  { value: "accident", labelKey: "driver.issue_accident", fallback: "Accident or safety incident", icon: "alert" },
  { value: "medical_emergency", labelKey: "driver.issue_medical", fallback: "Medical emergency", icon: "activity" },
  { value: "other", labelKey: "driver.issue_other", fallback: "Other", icon: "info" },
]

const PICKUP_CONDITIONS = [
  { value: "normal", label: "Normal", icon: "check" },
  { value: "partial", label: "Partial Pickup", icon: "layers" },
  { value: "closed", label: "Location Closed", icon: "building" },
  { value: "issue", label: "Other Issue", icon: "alert" },
]

const DRIVER_LOCATION_SEND_INTERVAL_MS = 16_000
const DRIVER_NOTIFICATION_READ_KEY = "driver_notification_read_ids"
const FINISHED_STOP_STATUSES = new Set(["completed", "cancelled"])

function isFinishedStop(stop) {
  return FINISHED_STOP_STATUSES.has(stop?.stop_status)
}

function isPendingWorkStop(stop) {
  return !isFinishedStop(stop)
}

function getPickupNodeName(stop, fallback = "-") {
  const nodeName = String(stop?.node_name || "").trim()
  const customerName = String(stop?.customer_name || "").trim()

  if (nodeName && (!customerName || nodeName.toLocaleLowerCase() !== customerName.toLocaleLowerCase())) {
    return nodeName
  }

  const nodeCode = String(stop?.node_code || "").trim()
  return nodeCode ? `Pickup Node ${nodeCode}` : nodeName || fallback
}

function shouldFocusRemainingRoute(route, stops) {
  return Boolean(
    route?.is_replacement_route &&
      stops.some((stop) => stop?.stop_status === "completed") &&
      stops.some(isPendingWorkStop)
  )
}

function buildRemainingRouteDetail(route, stops) {
  if (!route || !shouldFocusRemainingRoute(route, route?.stops || [])) return route
  return {
    ...route,
    stops,
  }
}

function toOptionalNumber(value) {
  return Number.isFinite(value) ? value : null
}

function loadDriverNotificationReadIds() {
  try {
    const raw = window.localStorage.getItem(DRIVER_NOTIFICATION_READ_KEY)
    const parsed = JSON.parse(raw || "[]")
    return Array.isArray(parsed) ? parsed.filter(Boolean) : []
  } catch {
    return []
  }
}

function saveDriverNotificationReadIds(ids) {
  try {
    window.localStorage.setItem(DRIVER_NOTIFICATION_READ_KEY, JSON.stringify([...new Set(ids)]))
  } catch {
    // Local storage can be unavailable in private browsing; notifications still render.
  }
}

function buildDriverLocationPayload(position) {
  const coords = position?.coords || {}
  const heading = toOptionalNumber(coords.heading)
  const speedMetersPerSecond = toOptionalNumber(coords.speed)

  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    heading: heading == null ? null : Math.min(360, Math.max(0, heading)),
    speed_kph: speedMetersPerSecond == null ? null : Math.max(0, Math.round(speedMetersPerSecond * 36) / 10),
    source: "driver_device",
  }
}

function ContentCard({ children, className = "" }) {
  return (
    <section className={`rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none sm:p-6 ${className}`}>
      {children}
    </section>
  )
}

function initialsFromName(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "DR"
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")
}

function formatDateTime(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleString(language === "id" ? "id-ID" : "en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatServiceDate(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatHistoryMonth(value, language) {
  if (!value) return language === "id" ? "Tanggal tidak tersedia" : "No date"
  return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-US", {
    month: "long",
    year: "numeric",
  })
}

function toUtcDate(value) {
  if (!value) return null
  const [year, month, day] = String(value).split("-").map(Number)
  if (!year || !month || !day) return null
  return new Date(Date.UTC(year, month - 1, day))
}

function toIsoDate(date) {
  if (!date) return ""
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-")
}

function startOfMonth(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

function addMonths(date, amount) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1))
}

function buildCalendarDays(monthDate) {
  const firstDay = startOfMonth(monthDate)
  const startOffset = firstDay.getUTCDay()
  const startDate = new Date(Date.UTC(firstDay.getUTCFullYear(), firstDay.getUTCMonth(), 1 - startOffset))

  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(startDate)
    day.setUTCDate(startDate.getUTCDate() + index)
    return day
  })
}

function StatusPill({ value }) {
  const { t } = usePreferences()
  const tones = {
    pending: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    pending_driver_confirmation: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    confirmed: "border-emerald-300 bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70",
    in_progress: "border-sky-300 bg-sky-50 text-sky-700 ring-sky-200 dark:bg-transparent dark:text-sky-100 dark:ring-sky-300/70",
    pickup_completed: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    completed: "border-teal-300 bg-teal-50 text-teal-700 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70",
    interrupted: "border-rose-300 bg-rose-50 text-rose-700 ring-rose-200 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70",
    rejected: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    optimized: "border-slate-300 bg-slate-50 text-slate-700 ring-slate-200 dark:bg-transparent dark:text-slate-200 dark:ring-slate-600",
    cancelled: "border-rose-300 bg-rose-50 text-rose-700 ring-rose-200 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70",
  }

  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ring-1 ${tones[value] || "border-slate-300 bg-slate-50 text-slate-700 ring-slate-200 dark:bg-transparent dark:text-slate-200 dark:ring-slate-600"}`}>
      {value ? t(`status.${value}`, value.replaceAll("_", " ")) : "-"}
    </span>
  )
}

function StatTile({ label, value, hint, tone = "teal" }) {
  const tones = {
    teal: "border-teal-200 bg-teal-50 text-teal-900",
    sky: "border-sky-200 bg-sky-50 text-sky-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-900",
    rose: "border-rose-200 bg-rose-50 text-rose-900",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-900",
    slate: "border-slate-200 bg-slate-50 text-slate-900",
  }

  return (
    <div className={`rounded-2xl border px-4 py-3 shadow-sm dark:bg-transparent dark:shadow-none ${tones[tone] || tones.teal}`}>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-75">{label}</p>
      <p className="mt-1 text-xl font-semibold leading-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs font-medium opacity-75">{hint}</p> : null}
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-sm font-semibold text-slate-900 dark:text-white">{value || "-"}</span>
    </div>
  )
}

function UnfinishedPreviousRouteNotice({ routes = [], language, t, onOpen }) {
  if (!routes.length) return null
  const route = routes[0]
  return (
    <button
      type="button"
      onClick={() => onOpen?.(route)}
      className="mt-3 flex w-full items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 transition hover:border-amber-300 hover:bg-amber-100/70 md:mb-4 md:mt-0"
      title={t("driver.unfinished_previous_route_hint", "Has unfinished previous route")}
    >
      <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-300 bg-white text-xs font-bold text-amber-700">
        !
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">
          {t("driver.unfinished_previous_route", "Unfinished previous route")}
        </span>
        <span className="mt-0.5 block text-xs font-medium text-amber-800">
          {route.route_code} · {formatServiceDate(route.service_date, language)} · {route.completed_stops ?? 0}/{route.total_stops ?? 0}
        </span>
      </span>
    </button>
  )
}

function PhotoPreviewTile({ file, onRemove }) {
  const previewUrl = useMemo(() => {
    if (!file) return ""
    return URL.createObjectURL(file)
  }, [file])

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700/70 dark:bg-slate-950">
      {previewUrl ? (
        <img src={previewUrl} alt={file.name} className="h-24 w-full object-cover" />
      ) : (
        <div className="flex h-24 items-center justify-center text-sm font-semibold text-slate-500">
          {file.name}
        </div>
      )}
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow transition hover:bg-white dark:border-slate-700/70 dark:bg-slate-950/95 dark:text-slate-200 dark:hover:bg-slate-900"
        aria-label="Remove photo"
      >
        <DashboardIcon name="x" className="h-4 w-4" />
      </button>
    </div>
  )
}

function PhotoUploadBox({
  inputId,
  title,
  hint,
  files,
  onAddFiles,
  onRemoveFile,
  required = false,
  multiple = false,
}) {
  const cameraInputId = `${inputId}-camera`
  const uploadInputId = `${inputId}-upload`

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {title}
            {required ? <span className="ml-1 text-rose-600">*</span> : null}
          </p>
          {hint ? <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p> : null}
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-3">
          <label
            htmlFor={cameraInputId}
            className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-teal-300 bg-teal-50 px-4 py-4 text-center transition hover:border-teal-500 hover:bg-teal-100 dark:bg-transparent dark:hover:bg-teal-400/10"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-sm dark:border dark:border-teal-300/50 dark:bg-transparent dark:text-teal-100 dark:shadow-none">
              <DashboardIcon name="camera" className="h-5 w-5" />
            </span>
            <span className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Buka Kamera</span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">Default untuk foto driver di lapangan</span>
            <input
              id={cameraInputId}
              type="file"
              accept="image/*"
              capture="environment"
              multiple={multiple}
              className="hidden"
              onChange={onAddFiles}
            />
          </label>

          <label
            htmlFor={uploadInputId}
            className="flex min-h-[72px] cursor-pointer items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-center transition hover:bg-slate-50 dark:border-slate-700/70 dark:bg-slate-950 dark:hover:bg-white/5"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <DashboardIcon name="upload" className="h-4 w-4" />
              Upload File
            </span>
            <input
              id={uploadInputId}
              type="file"
              accept="image/*"
              multiple={multiple}
              className="hidden"
              onChange={onAddFiles}
            />
          </label>
        </div>

        {files.map((file, index) => (
          <PhotoPreviewTile
            key={`${file.name}-${file.size}-${index}`}
            file={file}
            onRemove={() => onRemoveFile(index)}
          />
        ))}
      </div>
    </div>
  )
}

function RouteTimeline({ stops, nextStop, t, onNavigateStop }) {
  if (!stops.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
        {t("driver.stop_timeline_empty", "No route stops are available yet.")}
      </div>
    )
  }

  return (
    <div className="space-y-0">
      {stops.map((stop, index) => {
        const completed = stop.stop_status === "completed"
        const active = nextStop?.stop_id === stop.stop_id
        const isLast = index === stops.length - 1

        return (
          <div key={stop.stop_id || `${stop.job_code}-${stop.stop_order}`} className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                  completed
                    ? "border-teal-600 bg-teal-600 text-white dark:border-teal-300 dark:bg-teal-400/20 dark:text-teal-100"
                    : active
                    ? "border-[#1f6c78] bg-white text-[#1f6c78] dark:border-teal-300 dark:bg-slate-950 dark:text-teal-100"
                    : "border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-500"
                }`}
              >
                {completed ? "OK" : stop.stop_order}
              </div>
              {!isLast ? (
                <div className={`h-full min-h-14 w-0.5 ${completed ? "bg-teal-500 dark:bg-teal-400/80" : "bg-slate-300 dark:bg-slate-700"}`} />
              ) : null}
            </div>

            <div
              className={`mb-4 rounded-[24px] border px-4 py-4 ${
                completed
                  ? "border-teal-300 bg-teal-50 dark:border-teal-300/70 dark:bg-slate-950"
                  : active
                  ? "border-teal-500 bg-white shadow-sm dark:border-teal-300/80 dark:bg-slate-950 dark:shadow-none"
                  : "border-slate-200 bg-white dark:border-slate-700/70 dark:bg-slate-950"
              }`}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold leading-tight text-slate-900 dark:text-white">{getPickupNodeName(stop)}</p>
                    <StatusPill value={stop.stop_status} />
                    {active ? (
                      <span className="rounded-full border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200 dark:bg-transparent dark:text-sky-100 dark:ring-sky-300/70">
                        {t("driver.current_stop", "Current Stop")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stop.node_code} / {stop.job_code}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{stop.location}</p>
                </div>

                <div className="grid gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:grid-cols-2 lg:min-w-[15rem]">
                  <span>{t("route_opt.distance", "Distance")}: {stop.distance_from_prev_km ?? "-"} km</span>
                  <span>{t("driver.stop_order", "Stop Order")}: {stop.stop_order}</span>
                </div>
              </div>

              {active ? (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateStop(stop)}
                    disabled={!stop.latitude || !stop.longitude}
                    className="min-h-11 rounded-2xl border border-teal-300 bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-300 disabled:text-slate-500 dark:bg-teal-500/20 dark:text-teal-100 dark:hover:bg-teal-400/30 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                  >
                    {t("driver.navigate", "Navigate")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function IssueModal({ mode, onClose, onSubmit, loading }) {
  const { t } = usePreferences()
  const [reason, setReason] = useState("")
  const [issueType, setIssueType] = useState(ISSUE_TYPES[0].value)
  const [proofFiles, setProofFiles] = useState([])
  const [alsoUnavailable, setAlsoUnavailable] = useState(false)
  const isEmergency = mode === "interrupt"
  const autoUnavailable = isEmergency && ["accident", "medical_emergency"].includes(issueType)
  const selectedIssue = ISSUE_TYPES.find((item) => item.value === issueType) || ISSUE_TYPES[0]
  const reasonForSubmit = reason.trim() || t(selectedIssue.labelKey, selectedIssue.fallback)

  function handleAddFiles(event) {
    const selectedFiles = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"))
    if (!selectedFiles.length) return
    setProofFiles((current) => [...current, ...selectedFiles].slice(0, 3))
    event.target.value = ""
  }

  function removeFile(targetIndex) {
    setProofFiles((current) => current.filter((_, index) => index !== targetIndex))
  }

  return (
    <div className="fixed inset-0 z-[2000] isolate flex items-end justify-center bg-slate-950/55 px-0 pb-0 sm:items-center sm:px-4">
      <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] border border-slate-200/80 bg-white p-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl transition-all duration-300 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)] sm:rounded-[28px] sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold leading-tight text-slate-900 dark:text-white">
            {isEmergency
              ? t("driver.emergency_title", "Cannot Continue Route")
              : t("driver.reject_title", "Cannot Take This Route")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 dark:bg-white/10 dark:text-slate-300"
            aria-label={t("common.cancel", "Cancel")}
          >
            <DashboardIcon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="driver-issue-type" className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("driver.issue_type", "Issue Type")}
            </label>
            <select
              id="driver-issue-type"
              value={issueType}
              onChange={(event) => setIssueType(event.target.value)}
              className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
            >
              {ISSUE_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {t(item.labelKey, item.fallback)}
                </option>
              ))}
            </select>
          </div>

          <label className="block">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("common.reason", "Reason")} <span className="font-medium text-slate-400">({t("common.optional", "optional")})</span>
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder={t("driver.reason_placeholder", "Write a short reason for admin review.")}
              className="mt-2 w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-teal-400/20 sm:text-sm"
            />
          </label>

          <PhotoUploadBox
            inputId="driver-issue-proof-input"
            title={t("driver.issue_photo_title", "Upload Photo Proof")}
            hint={t("driver.issue_photo_hint", "Add at least one photo so admin can understand the issue faster. On mobile, this can open the rear camera directly.")}
            files={proofFiles}
            onAddFiles={handleAddFiles}
            onRemoveFile={removeFile}
            required
            multiple
          />

          <label className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/40 dark:bg-amber-500/10">
            <input
              type="checkbox"
              checked={alsoUnavailable || autoUnavailable}
              disabled={autoUnavailable}
              onChange={(event) => setAlsoUnavailable(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-amber-600 disabled:cursor-not-allowed disabled:opacity-70"
            />
            <span className="text-sm leading-6 text-amber-800 dark:text-amber-200">
              {t(
                "driver.issue_also_unavailable",
                "I also cannot work for the rest of today — release my other routes today and don't assign me new ones."
              )}
            </span>
          </label>
          {autoUnavailable ? (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">
              {t(
                "driver.issue_auto_unavailable",
                "Accident or medical emergency reports automatically mark you as emergency unavailable for today."
              )}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={() => onSubmit({ reason: reasonForSubmit, issue_type: issueType, evidenceFiles: proofFiles, also_unavailable: alsoUnavailable || autoUnavailable })}
            disabled={loading || !proofFiles.length}
            className={`min-h-12 rounded-2xl border px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500 ${
              isEmergency
                ? "border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:bg-rose-400/10"
                : "border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
            }`}
          >
            {loading
              ? t("common.processing", "Processing...")
              : isEmergency
              ? t("driver.submit_emergency", "Send Emergency Stop")
              : t("driver.submit_reject", "Send Route Rejection")}
          </button>
        </div>
      </div>
    </div>
  )
}

function AssignmentSheet({ route, nextStop, serviceDate, onClose, onReview, onReject, onStart, loading }) {
  const { t, language } = usePreferences()
  const routeStops = route?.stops || []
  const remainingStopCount = routeStops.filter(isPendingWorkStop).length
  const totalStopCount = routeStops.length
  const focusRemainingRoute = shouldFocusRemainingRoute(route, routeStops)

  return (
    <div className="driver-mobile-assignment-overlay fixed inset-0 z-[75] flex items-end justify-center overflow-y-auto bg-slate-950/45 px-3 pb-[calc(env(safe-area-inset-bottom)+5.25rem)] pt-[calc(env(safe-area-inset-top)+4.25rem)] sm:items-center sm:px-4 sm:py-6">
      <div className="driver-mobile-assignment-panel relative max-h-[calc(100dvh-10rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-2xl overflow-y-auto rounded-[24px] border border-slate-200/80 bg-white p-4 shadow-2xl dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)] sm:max-h-[calc(100dvh-3rem)] sm:rounded-[28px] sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="driver-mobile-assignment-close absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={t("common.close", "Close")}
        >
          <DashboardIcon name="x" className="h-4 w-4" />
        </button>
        <div className="driver-mobile-assignment-header">
          <p className="pr-11 text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
            {route?.is_replacement_route
              ? t("driver.replacement_assignment_badge", "Replacement Route")
              : t("driver.assignment_badge", "New Assignment")}
          </p>
          <h2 className="mt-2 pr-10 text-2xl font-semibold text-slate-950 dark:text-white sm:text-3xl">
            {t("driver.assignment_title", "Your route is ready")}
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
            {t(
              route?.is_replacement_route ? "driver.replacement_assignment_desc" : "driver.assignment_desc",
              route?.is_replacement_route
                ? "This route was reassigned from an earlier service date. Please confirm whether you accept this route."
                : "Review the route summary first. Because the current system starts the route when you accept it, the main action below will immediately begin execution."
            )}
          </p>
        </div>

        <div className="driver-mobile-assignment-stats mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:gap-3 lg:grid-cols-4">
          <StatTile label={t("driver.route_code", "Route")} value={route?.route_code || "-"} tone="teal" />
          <StatTile
            label={focusRemainingRoute ? t("driver.remaining_stops_label", "Remaining Stops") : t("driver.total_stops", "Stops")}
            value={focusRemainingRoute ? `${remainingStopCount} / ${totalStopCount}` : totalStopCount}
            tone="amber"
          />
          <StatTile label={t("route_opt.distance", "Distance")} value={route ? `${route.total_distance_km ?? 0} km` : "-"} tone="sky" />
          <StatTile
            label={route?.is_replacement_route ? t("driver.original_service_date", "Original Service Date") : t("driver.service_date", "Service Date")}
            value={route?.original_service_date || serviceDate || "-"}
            tone="indigo"
          />
        </div>
        {route?.is_replacement_route ? (
          <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            {t("driver.assigned_date", "Assigned date")}: {route?.assigned_at ? formatDateTime(route.assigned_at, language).split(",")[0] : serviceDate || "-"}
          </p>
        ) : null}

        <div className="driver-mobile-assignment-stop mt-4 rounded-[20px] border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950 sm:mt-5 sm:rounded-[24px] sm:p-4">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("driver.first_stop", "First Stop")}</p>
          <p className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">{getPickupNodeName(nextStop)}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{nextStop?.location || "-"}</p>
        </div>

        <div className="driver-mobile-assignment-actions sticky bottom-0 -mx-4 mt-4 flex flex-col-reverse gap-2 border-t border-slate-100 bg-white/95 px-4 pb-1 pt-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:static sm:mx-0 sm:mt-6 sm:flex-row sm:justify-end sm:gap-3 sm:border-t-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-0">
          <button
            type="button"
            onClick={onReview}
            className="min-h-12 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
          >
            {t("driver.review_route", "Review Route")}
          </button>
          <button
            type="button"
            onClick={onReject}
            className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200 transition hover:bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:bg-rose-400/10"
          >
            {t("driver.reject_button", "Cannot Take Route")}
          </button>
          <button
            type="button"
            onClick={onStart}
            disabled={loading}
            className="min-h-12 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500"
          >
            {loading
              ? t("common.processing", "Processing...")
              : t("driver.accept_and_start", "Accept & Start Route")}
          </button>
        </div>
      </div>
    </div>
  )
}

function StopCompletionSheet({ stop, loading, onClose, onSubmit }) {
  const { t } = usePreferences()
  const issueOptions = [
    { value: "Lokasi Tutup", label: t("driver.pickup_issue_location_closed", "Location closed") },
    { value: "Akses Terhalang", label: t("driver.pickup_issue_access_blocked", "Access blocked") },
    { value: "Kendaraan Rusak", label: t("driver.pickup_issue_vehicle_broken", "Vehicle issue") },
    { value: "Lainnya", label: t("driver.pickup_issue_other", "Other") },
  ]

  const [isReportingIssue, setIsReportingIssue] = useState(false)
  const [actualBagCount, setActualBagCount] = useState("")
  const [issueReason, setIssueReason] = useState("Lokasi Tutup")
  const [issueNote, setIssueNote] = useState("")
  const [proofFiles, setProofFiles] = useState([])

  function updateCount(nextValue) {
    const normalized = Math.max(0, Number(nextValue) || 0)
    setActualBagCount(String(normalized))
  }

  // --- FUNGSI BARU KHUSUS KAMERA HP NATIVE ---
  function handleNativeCamera(event) {
    const file = event.target.files?.[0]
    if (file) {
      setProofFiles([file])
    }
  }

  function removeFile() {
    setProofFiles([])
  }

  function handleSubmit() {
    if (isReportingIssue) {
      onSubmit({
        actual_bag_count: 0,
        issue_note: `Alasan: ${issueReason} | Catatan: ${issueNote.trim()}`,
        proofFiles,
        stop_status: 'issue_reported'
      })
    } else {
      const cleanCount = actualBagCount.trim() ? Number(actualBagCount) : null
      onSubmit({
        actual_bag_count: Number.isFinite(cleanCount) ? cleanCount : null,
        issue_note: null,
        proofFiles,
        stop_status: 'completed'
      })
    }
  }

  return (
    <div className="fixed inset-0 z-[9999] isolate flex items-end justify-center bg-slate-950/60 px-0 pb-0 sm:items-center sm:px-4">
      <div className="max-h-[95vh] w-full max-w-xl overflow-y-auto rounded-t-[24px] border border-slate-200 bg-white p-4 pb-[130px] shadow-2xl sm:rounded-[24px] transition-all duration-300">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 leading-none">
              {isReportingIssue ? "Lapor Kendala" : t("driver.complete_stop_title", "Finish Pickup")}
            </h2>
          </div>
          <button onClick={onClose} className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200">
            <DashboardIcon name="x" className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 border border-slate-100">
          <DashboardIcon name="pin" className="w-4 h-4 text-teal-600 flex-shrink-0" />
          <p className="text-xs font-bold text-slate-700 truncate w-full">{getPickupNodeName(stop, stop?.location || "-")}</p>
        </div>

        <div className="space-y-4">

          {!isReportingIssue && (
            <div className="animate-[fadeSlideUp_0.2s_ease-out]">
              <div className="flex items-center justify-between gap-3 bg-white p-1">
                <p className="text-sm font-bold text-slate-800">{t("driver.pickup_quantity", "Bag quantity:")}</p>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => updateCount((Number(actualBagCount) || 0) - 1)} className="h-10 w-10 rounded-lg border border-slate-200 text-lg font-bold text-slate-600 bg-slate-50 active:bg-slate-100">-</button>
                  <input inputMode="numeric" value={actualBagCount} onChange={(event) => setActualBagCount(event.target.value.replace(/[^\d]/g, ""))} placeholder="0" className="h-10 w-16 rounded-lg border border-slate-200 bg-white text-center text-lg font-bold text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
                  <button type="button" onClick={() => updateCount((Number(actualBagCount) || 0) + 1)} className="h-10 w-10 rounded-lg border border-slate-200 text-lg font-bold text-slate-600 bg-slate-50 active:bg-slate-100">+</button>
                </div>
              </div>
            </div>
          )}

          {isReportingIssue && (
            <div className="animate-[fadeSlideUp_0.2s_ease-out] space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {issueOptions.map((option) => (
                  <button key={option.value} type="button" onClick={() => setIssueReason(option.value)} className={`min-h-[2.5rem] rounded-lg border text-xs font-bold transition ${issueReason === option.value ? "border-rose-500 bg-rose-50 text-rose-700" : "border-slate-200 text-slate-600"}`}>
                    {option.label}
                  </button>
                ))}
              </div>
              <textarea value={issueNote} onChange={(event) => setIssueNote(event.target.value)} rows={2} placeholder={t("driver.pickup_issue_note_placeholder", "Explanation (required)...")} className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
            </div>
          )}

          <div>
            {proofFiles.length > 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50 p-2">
                <img src={URL.createObjectURL(proofFiles[0])} alt={t("driver.pickup_proof_alt", "Proof photo")} className="h-10 w-10 rounded-lg object-cover border border-teal-100" />
                <div className="flex-1">
                  <p className="text-xs font-bold text-teal-800">{t("driver.pickup_photo_saved", "Photo saved")}</p>
                  <p className="text-[10px] text-teal-600">{t("driver.pickup_photo_retake_hint", "Tap X to retake")}</p>
                </div>
                <button
                  type="button"
                  onClick={removeFile}
                  className="p-1 text-rose-500 transition hover:text-rose-700"
                >
                  <DashboardIcon name="x" className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="driver-native-camera" className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-sm font-bold text-slate-600 active:bg-slate-100">
                  <DashboardIcon name="camera" className="w-5 h-5 text-slate-400" />
                  {t("driver.pickup_take_proof_photo", "Take Proof Photo")} <span className="text-rose-500">*</span>
                </label>
                {/* Atribut capture="environment" akan memaksa HP membuka kamera belakang */}
                <input type="file" id="driver-native-camera" accept="image/*" capture="environment" className="hidden" onChange={handleNativeCamera} />
              </>
            )}
          </div>
        </div>

        {/* BOTTOM ACTION BUTTONS */}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !proofFiles.length || (isReportingIssue && !issueNote.trim())}
            className={`w-full min-h-[3rem] rounded-xl text-sm font-bold text-white transition disabled:opacity-50 ${
              isReportingIssue ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {loading
              ? t("common.processing", "Processing...")
              : isReportingIssue
                ? t("driver.pickup_submit_issue", "Submit Report")
                : t("driver.pickup_complete", "Complete Pickup")}
          </button>

          <div className="flex items-center justify-between px-1 mt-1">
            <button type="button" onClick={onClose} className="text-xs font-bold text-slate-400 hover:text-slate-600">
              {t("common.cancel", "Cancel")}
            </button>
            {!isReportingIssue && (
              <button type="button" onClick={() => setIsReportingIssue(true)} className="text-xs font-bold text-slate-400 underline decoration-slate-300 underline-offset-4 hover:text-slate-600">
                {t("driver.pickup_report_issue_link", "Issue at this stop? Report here")}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}

function MissionEmptyState({ driverName, onGoHistory }) {
  const { t } = usePreferences()

  return (
    <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
      <ContentCard className="border-teal-200 bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.18),_transparent_30%),linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] dark:bg-none">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
          {t("driver.waiting_badge", "Waiting Assignment")}
        </p>
        <h3 className="mt-3 text-3xl font-semibold leading-tight text-slate-950 dark:text-white">
          {t("driver.waiting_title", "No active route right now")}
        </h3>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
          {t(
            "driver.waiting_desc",
            "Keep this workspace open while waiting for admin to assign a route. When a new route comes in, the task sheet will appear here first so you can review it quickly."
          )}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onGoHistory}
            className="min-h-12 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
          >
            {t("driver.open_recent_history", "Open Recent History")}
          </button>
        </div>
      </ContentCard>

      <ContentCard>
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-[24px] bg-teal-700 text-lg font-bold text-white">
            {initialsFromName(driverName)}
          </div>
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("driver.current_driver", "Current Driver")}</p>
            <p className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{driverName}</p>
          </div>
        </div>

        <div className="mt-5 rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center dark:border-slate-700/70 dark:bg-slate-950">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-200 text-slate-500">
            <DashboardIcon name="route" className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t("driver.no_route_widget", "No route has been assigned yet")}
          </p>
        </div>
      </ContentCard>
    </div>
  )
}

function LocationSharingOverlay({
  activeRoute,
  locationTracking,
  open,
  onEnable,
  onDisable,
  onDismiss,
}) {
  const { t } = usePreferences()
  const routeIsInProgress = ["in_progress", "pickup_completed"].includes(activeRoute?.route_status)
  const trackingActive = locationTracking.status === "active"
  const requesting = locationTracking.status === "requesting"
  const canEnable = routeIsInProgress && !requesting
  // The location status now lives entirely as a compact warning icon inside the
  // current-stop card, so no floating pill covers the route content.
  const hasStatusPill = false
  const statusTone = trackingActive || requesting
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : "border-rose-200 bg-rose-50 text-rose-800"

  if (open) {
    return createPortal(
      <div className="fixed inset-x-0 top-0 z-[1900] flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+4.75rem)]">
        <div className="w-full max-w-sm rounded-2xl border border-white/80 bg-white/95 p-3 shadow-2xl backdrop-blur dark:border-slate-700 dark:bg-slate-950/95">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-100 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-300/40">
              <DashboardIcon name="pin" className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-700">
                {t("driver.live_location", "Live Location")}
              </p>
              <h3 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                {t("driver.location_prompt_title", "Allow location for route monitoring?")}
              </h3>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Close location prompt"
            >
              <DashboardIcon name="x" className="h-4 w-4" />
            </button>
          </div>
          {["denied", "error", "unsupported"].includes(locationTracking.status) ? (
            <p className="mt-2 text-xs leading-5 text-rose-600 dark:text-rose-300">
              {locationTracking.message ||
                t(
                  "driver.location_blocked_hint",
                  "Location is blocked in your browser. Allow it from the site settings (padlock icon in the address bar), then try again."
                )}
            </p>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-10 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5"
            >
              {t("common.later", "Later")}
            </button>
            <button
              type="button"
              onClick={onEnable}
              disabled={!canEnable}
              className="min-h-10 rounded-xl bg-sky-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {requesting
                ? t("driver.location_requesting", "Requesting...")
                : t("driver.allow_location", "Allow Location")}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )
  }

  if (!hasStatusPill) {
    return null
  }

  return (
    <div className="fixed left-4 right-20 top-[max(4.25rem,calc(env(safe-area-inset-top)+4rem))] z-[1500] md:left-auto md:right-6 md:w-full md:max-w-xs">
      <div className="rounded-xl border border-white/80 bg-white/95 px-3 py-2 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-950/95">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusTone}`}>
              {locationTracking.label}
            </span>
            <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {locationTracking.lastSentAt
                ? `${t("driver.last_location_update", "Last update")}: ${formatDateTime(locationTracking.lastSentAt)}`
                : locationTracking.message || t("driver.location_tracking_status", "Driver location monitoring")}
            </p>
          </div>
          {locationTracking.enabled ? (
            <button
              type="button"
              onClick={onDisable}
              className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/5"
            >
              {t("driver.stop_location", "Stop")}
            </button>
          ) : (
            <button
              type="button"
              onClick={onEnable}
              disabled={!canEnable}
              className="shrink-0 rounded-lg bg-sky-700 px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {t("driver.allow_location", "Allow")}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function AssignmentPreparationCard({ route, nextStop, progressPercent, completedStops, totalStops, onOpenRoute, onStart, onReject, starting, canReject }) {
  const { t } = usePreferences()
  const routeStops = route?.stops || []
  const remainingStopCount = routeStops.filter(isPendingWorkStop).length
  const focusRemainingRoute = shouldFocusRemainingRoute(route, routeStops)

  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
      <ContentCard className="border-amber-200 bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.16),_transparent_28%),linear-gradient(180deg,#ffffff_0%,#fffaf0_100%)] dark:bg-none">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
          {t("driver.prep_badge", "Ready To Start")}
        </p>
        <h3 className="mt-3 text-3xl font-semibold leading-tight text-slate-950 dark:text-white">
          {t("driver.prep_title", "Route accepted flow starts here")}
        </h3>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
          {t(
            "driver.prep_desc",
            "Check the route summary and first stop before starting. In the current logic, starting the route also confirms the assignment."
          )}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label={t("driver.route_code", "Route")} value={route?.route_code || "-"} tone="teal" />
          <StatTile
            label={focusRemainingRoute ? t("driver.remaining_stops_label", "Remaining Stops") : t("driver.total_stops", "Total Stops")}
            value={focusRemainingRoute ? `${remainingStopCount} / ${totalStops}` : totalStops}
            tone="amber"
          />
          <StatTile label={t("route_opt.distance", "Distance")} value={`${route?.total_distance_km ?? 0} km`} tone="sky" />
          <StatTile label={t("driver.progress", "Progress")} value={`${progressPercent}%`} hint={`${completedStops}/${totalStops}`} tone="indigo" />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenRoute}
            className="min-h-12 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
          >
            {t("driver.review_route", "Review Route")}
          </button>
          <button
            type="button"
            onClick={onReject}
            disabled={!canReject}
            className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500 disabled:ring-0 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:bg-rose-400/10 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500"
          >
            {t("driver.reject_button", "Cannot Take Route")}
          </button>
          <button
            type="button"
            onClick={onStart}
            disabled={starting}
            className="min-h-12 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500"
          >
            {starting
              ? t("common.processing", "Processing...")
              : t("driver.accept_and_start", "Accept & Start Route")}
          </button>
        </div>
      </ContentCard>

      <ContentCard>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
          {t("driver.first_stop", "First Stop")}
        </p>
        <p className="mt-3 text-2xl font-semibold text-slate-950 dark:text-white">{getPickupNodeName(nextStop)}</p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{nextStop?.location || "-"}</p>

        <div className="mt-5 space-y-3">
          <InfoRow label={t("driver.stop_order", "Stop Order")} value={nextStop?.stop_order || "-"} />
          <InfoRow label={t("route_opt.distance", "Distance")} value={nextStop ? `${nextStop.distance_from_prev_km} km` : "-"} />
          <InfoRow label={t("driver.cluster_label", "Cluster")} value={route?.cluster_code || "-"} />
        </div>
      </ContentCard>
    </div>
  )
}

function ActiveMissionCard({
  activeRoute,
  displayRouteDetail,
  nextStop,
  completedStops,
  remainingStops,
  progressPercent,
  mapProgressMode = "manual",
  onNavigate,
  onArrive,
  onCloseRoute,
  onOpenRoute,
  onIssue,
  routeLoading,
  confirmLoading,
  issueEnabled,
  canCloseRoute,
}) {
  const { t } = usePreferences()

  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
      <ContentCard className="border-teal-200 bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.18),_transparent_30%),linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] dark:bg-none">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
            {t("driver.active_route", "Active Route")}
          </span>
          <StatusPill value={activeRoute?.route_status} />
        </div>

        <h3 className="mt-4 text-3xl font-semibold leading-tight text-slate-950 dark:text-white">
          {getPickupNodeName(nextStop, t("driver.no_pending_stop", "No pending stop"))}
        </h3>
        <p className="mt-2 text-base font-medium text-slate-600 dark:text-slate-400">
          {nextStop?.node_code || activeRoute?.route_code || "-"}
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
          {nextStop?.location || t("driver.route_clear", "Current route is clear")}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <StatTile label={t("driver.completed", "Completed")} value={completedStops} tone="emerald" />
          <StatTile label={t("driver.remaining", "Remaining")} value={remainingStops} tone="amber" />
          <StatTile
            label={t("driver.next_distance", "Next Distance")}
            value={nextStop ? `${nextStop.distance_from_prev_km} km` : "-"}
            tone="sky"
          />
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
            <span>{t("driver.progress", "Progress")}</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="mt-2 h-3 rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-teal-600" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onNavigate}
            disabled={!nextStop}
            className="min-h-14 rounded-2xl bg-teal-700 px-5 py-3 text-base font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {t("driver.navigate", "Navigate")}
          </button>
          <button
            type="button"
            onClick={onArrive}
            disabled={!nextStop || confirmLoading}
            className="min-h-14 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-base font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-white/5 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {confirmLoading
              ? t("common.processing", "Processing...")
              : t("driver.i_arrived", "I Have Arrived")}
          </button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {canCloseRoute ? (
            <button
              type="button"
              onClick={onCloseRoute}
              disabled={routeLoading}
              className="min-h-12 rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {routeLoading ? t("common.processing", "Processing...") : t("driver.close_route", "Close Route")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenRoute}
            className="min-h-12 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {t("driver.open_route_detail", "Open Route Detail")}
          </button>
          <button
            type="button"
            onClick={onIssue}
            disabled={!issueEnabled || routeLoading}
            className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500 dark:bg-transparent dark:text-rose-100 dark:hover:bg-rose-400/10 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {["in_progress", "pickup_completed"].includes(activeRoute?.route_status)
              ? t("driver.emergency_button", "Emergency Stop")
              : t("driver.reject_button", "Cannot Take Route")}
          </button>
        </div>
      </ContentCard>

      <div className="space-y-4">
        <ContentCard className="p-0 overflow-hidden">
          <div className="h-[280px]">
            <RouteExecutionMap routeDetail={displayRouteDetail || activeRoute} compact progressMode={mapProgressMode} />
          </div>
        </ContentCard>

        <ContentCard>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {t("driver.route_snapshot", "Route Snapshot")}
          </p>
          <div className="mt-4 space-y-3">
            <InfoRow label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={[activeRoute?.vehicle_code || "-", activeRoute?.vehicle_plate].filter(Boolean).join(" • ")} />
            <InfoRow label={t("route_opt.cluster", "Cluster")} value={activeRoute?.cluster_code || "-"} />
            <InfoRow label={t("route_opt.distance", "Distance")} value={activeRoute ? `${activeRoute.total_distance_km ?? 0} km` : "-"} />
            <InfoRow label={t("driver.total_stops", "Total Stops")} value={activeRoute?.stops?.length || 0} />
          </div>
        </ContentCard>
      </div>
    </div>
  )
}

function MobileDashboardHome({
  activeRoute,
  nextStop,
  routeStops,
  completedStops,
  progressPercent,
  unfinishedPreviousRoutes = [],
  language,
  onOpenPreviousRoute,
  onPrimary,
  primaryLabel,
  primaryDisabled,
  primaryLoading,
  showStickyAction = true,
}) {
  const { t } = usePreferences()
  const isPendingAssignment = activeRoute?.route_status === "pending_driver_confirmation"
  const totalStops = routeStops.length
  const carryOverRoutes = activeRoute?.is_carry_over_route
    ? [activeRoute]
    : unfinishedPreviousRoutes
  const nextStopOrder = nextStop?.stop_order || Math.min(completedStops + 1, totalStops || 1)
  const progressLabel = t("driver.progress_hint", "{done}/{total} stops completed", {
    done: completedStops,
    total: totalStops,
  })

  return (
    <div className="driver-mobile-home md:hidden">
      <div className="flex items-center justify-between gap-3">
        <h2>
          {isPendingAssignment
            ? activeRoute?.is_replacement_route
              ? t("driver.replacement_assignment_badge", "Replacement Route")
              : activeRoute?.is_carry_over_route
              ? t("driver.unfinished_previous_route", "Unfinished previous route")
              : t("driver.new_assignment", "New Assignment")
            : activeRoute?.is_carry_over_route
            ? t("driver.unfinished_previous_route", "Unfinished previous route")
            : t("driver.today_route", "Today's Route")}
        </h2>
        <StatusPill value={activeRoute?.route_status} />
      </div>

      <UnfinishedPreviousRouteNotice
        routes={carryOverRoutes}
        language={language}
        t={t}
        onOpen={onOpenPreviousRoute}
      />

      <section className="driver-mobile-progress-card">
        <div className="flex items-center justify-between gap-4">
          <span>
            {isPendingAssignment
              ? t("driver.assignment_status", "Assignment Status")
              : t("driver.route_progress", "Route Progress")}
          </span>
          <strong>
            {isPendingAssignment
              ? t("driver.waiting_to_start", "Waiting to start")
              : `${progressLabel} (${progressPercent}%)`}
          </strong>
        </div>
        <div className="mt-4 h-3 rounded-full bg-slate-200/80 dark:bg-slate-800">
          <div className="h-full rounded-full bg-teal-500" style={{ width: `${progressPercent}%` }} />
        </div>
      </section>

      <section className="driver-mobile-section">
        <p className="driver-mobile-section-title">
          {isPendingAssignment
            ? t("driver.first_stop", "First Stop")
            : t("driver.next_task", "Next Task")}
        </p>
        <div className="driver-mobile-next-card">
          <div className="flex items-center gap-3">
            <span className="driver-mobile-next-icon">
              <DashboardIcon name="chevronRight" />
            </span>
            <span className="driver-mobile-next-label">
              {isPendingAssignment
                ? t("driver.review_before_start", "Review before start")
                : `${t("driver.go_to_stop", "Go to Stop")} #${nextStopOrder}`}
            </span>
          </div>

          <h3>{getPickupNodeName(nextStop, t("driver.no_pending_stop", "No pending stop"))}</h3>
          <p>{nextStop?.location || t("driver.route_clear", "Current route is clear")}</p>
        </div>
      </section>

      <section className="driver-mobile-section">
        <p className="driver-mobile-section-title">{t("driver.route_snapshot", "Route Snapshot")}</p>
        <div className="driver-mobile-snapshot-grid">
          <div>
            <DashboardIcon name="truck" />
            <span>{t("driver.assigned_vehicle", "Assigned Vehicle")}</span>
            <strong>{[activeRoute?.vehicle_code || "-", activeRoute?.vehicle_plate].filter(Boolean).join(" • ")}</strong>
          </div>
          <div>
            <DashboardIcon name="layers" />
            <span>{t("route_opt.cluster", "Cluster")}</span>
            <strong>{activeRoute?.cluster_code || "-"}</strong>
          </div>
          <div>
            <DashboardIcon name="pin" />
            <span>{t("driver.total_stops", "Total Stops")}</span>
            <strong>{totalStops ? `${totalStops} ${t("driver.points_label", "Points")}` : "-"}</strong>
          </div>
          <div>
            <DashboardIcon name="route" />
            <span>{t("route_opt.distance", "Distance")}</span>
            <strong>{activeRoute ? `${activeRoute.total_distance_km ?? 0} km` : "-"}</strong>
          </div>
        </div>
      </section>

      {showStickyAction ? (
        <div className="driver-mobile-sticky-action">
          <button type="button" onClick={onPrimary} disabled={primaryDisabled || primaryLoading}>
            <DashboardIcon name="route" className="w-5 h-5" />
            {primaryLoading ? t("common.processing", "Processing...") : primaryLabel}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function CustomerPickupDetailSheet({ stop, onClose }) {
  const { t } = usePreferences()
  if (!stop) return null

  const detailRows = [
    [t("driver.customer_name", "Customer name"), stop.customer_name],
    [t("driver.customer_phone", "WhatsApp / phone"), stop.customer_phone],
    [t("driver.house_number", "House / building number"), stop.house_number],
    [t("driver.pickup_address", "Pickup address"), stop.location],
    [t("driver.house_landmark", "House identification / landmark"), stop.address_note],
    [t("driver.waste_placement", "Waste placement"), stop.waste_placement_instruction],
  ]

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-slate-950/60 sm:items-center sm:px-4" role="presentation" onClick={onClose}>
      <section className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] shadow-2xl dark:bg-slate-950 sm:rounded-[28px] sm:p-6" role="dialog" aria-modal="true" aria-label={t("driver.pickup_detail_title", "Customer Pickup Details")} onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-600">{t("driver.current_stop", "Current Stop")}</p>
            <h2 className="mt-1 text-xl font-bold text-slate-950 dark:text-white">{t("driver.pickup_detail_title", "Customer Pickup Details")}</h2>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-200" aria-label={t("common.close", "Close")}>
            <DashboardIcon name="x" className="h-4 w-4" />
          </button>
        </div>

        {stop.pickup_point_photo_signed_url ? (
          <img src={stop.pickup_point_photo_signed_url} alt={t("driver.pickup_point_photo", "Customer pickup point")} className="mt-4 max-h-64 w-full rounded-2xl border border-slate-200 object-cover dark:border-slate-700" />
        ) : (
          <div className="mt-4 flex min-h-28 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center text-sm font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900">
            {t("driver.pickup_photo_unavailable", "Pickup point photo is not available for this customer.")}
          </div>
        )}

        <dl className="mt-5 divide-y divide-slate-200 dark:divide-slate-800">
          {detailRows.map(([label, value]) => (
            <div key={label} className="py-3.5">
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="mt-1 whitespace-pre-line text-base font-extrabold leading-6 text-slate-950 dark:text-white">{value || "-"}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <a href={stop.customer_phone ? `tel:${stop.customer_phone}` : undefined} aria-disabled={!stop.customer_phone} className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 text-center text-sm font-bold ${stop.customer_phone ? "border-teal-300 text-teal-700" : "pointer-events-none border-slate-200 text-slate-400"}`}>
            {t("driver.call_customer", "Call Customer")}
          </a>
          <a href={stop.latitude && stop.longitude ? `https://www.google.com/maps/dir/?api=1&destination=${stop.latitude},${stop.longitude}` : undefined} target="_blank" rel="noreferrer" aria-disabled={!stop.latitude || !stop.longitude} className={`inline-flex min-h-12 items-center justify-center rounded-2xl px-4 text-center text-sm font-bold text-white ${stop.latitude && stop.longitude ? "bg-teal-600" : "pointer-events-none bg-slate-300"}`}>
            {t("driver.open_maps", "Open Maps")}
          </a>
        </div>
      </section>
    </div>
  )
}

function MobileRoutePanel({
  activeRoute,
  displayRouteDetail,
  nextStop,
  routeStops,
  completedStops,
  remainingStops,
  totalStops,
  focusRemainingRoute = false,
  submitting,
  mapProgressMode = "manual",
  onStart,
  onArrive,
  onCloseRoute,
  onIssue,
  issueEnabled = false,
  canCloseRoute = false,
  locationTracking,
  onEnableLocation,
}) {
  const { t, language } = usePreferences()
  const locationActive = locationTracking?.status === "active"
  const locationRequesting = locationTracking?.status === "requesting"
  const [mapExpanded, setMapExpanded] = useState(false)
  const [detailStop, setDetailStop] = useState(null)
  const currentStopCardRef = useRef(null)
  const timelineCardRef = useRef(null)
  const currentStopRef = useRef(null)
  const nextDistance = nextStop?.distance_from_prev_km ?? activeRoute?.remaining_distance_km ?? activeRoute?.total_distance_km ?? 0
  const routeStatus = activeRoute?.route_status
  const isPendingConfirmation = routeStatus === "pending_driver_confirmation"
  const routeIsStarted = ["in_progress", "pickup_completed"].includes(routeStatus)
  const scheduledPickupDate = activeRoute?.original_service_date || activeRoute?.service_date

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      currentStopCardRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [activeRoute?.route_id])

  useEffect(() => {
    const card = timelineCardRef.current
    const item = currentStopRef.current
    if (!card || !item) return

    const frame = window.requestAnimationFrame(() => {
      const nextTop = item.offsetTop - card.offsetTop - (card.clientHeight / 2) + (item.clientHeight / 2)
      card.scrollTo({ top: Math.max(0, nextTop), behavior: "smooth" })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [nextStop?.stop_id, routeStops.length])

  useEffect(() => {
    document.body.classList.toggle("driver-mobile-map-expanded", mapExpanded)

    return () => {
      document.body.classList.remove("driver-mobile-map-expanded")
    }
  }, [mapExpanded])

  return (
    <div className="driver-mobile-route md:hidden">
      <section className="driver-mobile-route-stats">
        <div>
          <span>{t("driver.completed", "Completed")}</span>
          <strong>{completedStops} / {totalStops || routeStops.length || 0}</strong>
        </div>
        <div>
          <span>{t("driver.remaining", "Remaining")}</span>
          <strong className="text-amber-500">{remainingStops}</strong>
        </div>
        <div>
          <span>{t("driver.remaining_distance", "Distance")}</span>
          <strong>{nextDistance} km</strong>
        </div>
      </section>

      <section ref={currentStopCardRef} className="driver-mobile-current-stop relative">
        {focusRemainingRoute ? (
          <p className="mb-3 rounded-2xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold leading-5 text-sky-800">
            {t("driver.remaining_route_notice", "Previous driver completed {done} stops. Continue the remaining {remaining} stops.", {
              done: completedStops,
              remaining: remainingStops,
            })}
          </p>
        ) : null}
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="driver-mobile-current-badge whitespace-nowrap">
            {formatServiceDate(scheduledPickupDate, language)}
          </span>
          {isPendingConfirmation ? (
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/40"
              title={t("driver.waiting_to_start", "Waiting to start")}
            >
              <DashboardIcon name="clipboard" className="h-4 w-4" />
            </span>
          ) : routeIsStarted && onEnableLocation ? (
            <button
              type="button"
              onClick={locationActive ? undefined : onEnableLocation}
              disabled={locationActive || locationRequesting}
              aria-label={locationActive ? t("driver.location_on", "Location on") : t("driver.location_enable", "Enable location")}
              title={
                locationActive
                  ? t("driver.location_on_hint", "Location on — visible to admin")
                  : t("driver.location_off_hint", "Location off — tap to enable")
              }
              className={`driver-mobile-location-toggle ${locationActive ? "is-active" : "needs-attention"}`}
            >
              <DashboardIcon name={locationActive ? "pin" : "alert"} className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <h2>{getPickupNodeName(nextStop, t("driver.no_pending_stop", "No pending stop"))}</h2>
        <p>{nextStop?.location || t("driver.route_clear", "Current route is clear")}</p>

        <div className="driver-mobile-stop-meta">
          {activeRoute?.vehicle_code ? (
            <p className="driver-mobile-vehicle-pill inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <DashboardIcon name="truck" className="h-3.5 w-3.5" />
              {[activeRoute.vehicle_code, activeRoute.vehicle_plate].filter(Boolean).join(" • ")}
            </p>
          ) : null}
          {nextStop ? (
            <button type="button" onClick={() => setDetailStop(nextStop)} className="driver-mobile-customer-detail-link" aria-label={t("driver.view_pickup_detail", "View customer pickup details")}>
              <DashboardIcon name="info" className="h-3.5 w-3.5" />
              {t("driver.pickup_detail_button", "Customer Detail")}
            </button>
          ) : null}
        </div>

        {detailStop ? <CustomerPickupDetailSheet stop={detailStop} onClose={() => setDetailStop(null)} /> : null}

        <div className="driver-mobile-route-map-area">
          <div className={`driver-mobile-map-frame relative${mapExpanded ? " expanded" : ""}`}>
            <RouteExecutionMap routeDetail={displayRouteDetail || activeRoute} compact progressMode={mapProgressMode} />
            <button
              type="button"
              onClick={() => setMapExpanded((current) => !current)}
              className="driver-mobile-map-expand-button"
              aria-label={mapExpanded ? t("driver.close_large_map", "Close large map") : t("driver.expand_map", "Expand map")}
            >
              <DashboardIcon name={mapExpanded ? "x" : "maximize"} />
            </button>
          </div>

          <div className="driver-mobile-route-actions">
            <button
              type="button"
              onClick={() => nextStop?.latitude ? window.open(`https://www.google.com/maps/dir/?api=1&destination=${nextStop.latitude},${nextStop.longitude}`, "_blank") : null}
              disabled={!nextStop?.latitude}
              className="driver-mobile-nav-external-btn"
            >
              <DashboardIcon name="map" />
              {t("driver.open_navigation_maps", "Open Navigation (Maps)")}
            </button>

            {isPendingConfirmation ? (
              <button
                type="button"
                onClick={onStart}
                disabled={submitting === "start"}
                className="driver-mobile-complete-button"
              >
                <DashboardIcon name="route" />
                {submitting === "start"
                  ? t("common.processing", "Processing...")
                  : t("driver.accept_and_start", "Accept & Start Route")}
              </button>
            ) : (
              <button
                type="button"
                onClick={onArrive}
                disabled={!nextStop || submitting === "confirm"}
                className="driver-mobile-complete-button"
              >
                <DashboardIcon name="check" />
                {submitting === "confirm"
                  ? t("common.processing", "Processing...")
                  : t("driver.confirm_pickup", "Confirm Pickup")}
              </button>
            )}

            {canCloseRoute ? (
              <button
                type="button"
                onClick={onCloseRoute}
                disabled={submitting === "close"}
                className="driver-mobile-complete-button"
              >
                <DashboardIcon name="check" />
                {submitting === "close"
                  ? t("common.processing", "Processing...")
                  : t("driver.close_route", "Close Route")}
              </button>
            ) : null}

            {onIssue ? (
              <button
                type="button"
                onClick={onIssue}
                disabled={!issueEnabled}
                className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 dark:border-rose-500/50 dark:bg-transparent dark:text-rose-200 dark:hover:bg-rose-500/10"
              >
                {["in_progress", "pickup_completed"].includes(activeRoute?.route_status)
                  ? t("driver.emergency_button", "Emergency Stop")
                  : t("driver.reject_button", "Cannot Take Route")}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="driver-mobile-timeline-section">
        <p className="driver-mobile-section-title">{t("driver.stop_timeline", "Stop Timeline")}</p>
        <div ref={timelineCardRef} className="driver-mobile-timeline-card">
          {routeStops.map((stop, index) => {
            const completed = stop.stop_status === "completed"
            const active = nextStop?.stop_id === stop.stop_id

            return (
              <div
                key={stop.stop_id || `${stop.job_code}-${stop.stop_order}`}
                ref={active ? currentStopRef : null}
                className={`driver-mobile-timeline-item${completed ? " completed" : ""}${active ? " current" : ""}`}
              >
                <span className={completed ? "done" : active ? "active" : ""}>
                  {completed ? <DashboardIcon name="check" /> : stop.stop_order || index + 1}
                </span>
                <div>
                  <strong>{getPickupNodeName(stop)}</strong>
                  <p>{completed ? t("driver.completed_at_sample", "Completed") : stop.location || stop.node_code}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

    </div>
  )
}

function MobileHistoryCalendarModal({ value, onChange, onClose, language, historyDates }) {
  const selectedDate = useMemo(() => toUtcDate(value), [value])
  const today = useMemo(() => new Date(), [])
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(selectedDate || today))
  const days = useMemo(() => buildCalendarDays(visibleMonth), [visibleMonth])
  const locale = language === "id" ? "id-ID" : "en-US"
  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => ({
        value: index,
        label: new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, index, 1))),
      })),
    [locale]
  )
  const yearOptions = useMemo(() => {
    const anchorYear = (selectedDate || today).getUTCFullYear()
    const start = Math.min(anchorYear - 5, 2023)
    const end = Math.max(anchorYear + 6, 2035)
    return Array.from({ length: end - start + 1 }, (_, index) => start + index)
  }, [selectedDate, today])
  const monthTitle = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(visibleMonth)
  const dayLabels = language === "id" ? ["Mg", "Sn", "Sl", "Rb", "Km", "Jm", "Sb"] : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

  useEffect(() => {
    document.body.classList.add("driver-mobile-datepicker-open")

    return () => {
      document.body.classList.remove("driver-mobile-datepicker-open")
    }
  }, [])

  function selectDate(day) {
    onChange?.({ target: { value: toIsoDate(day) } })
    onClose()
  }

  return (
    <div className="driver-mobile-history-calendar-overlay" role="dialog" aria-modal="true">
      <button type="button" className="driver-mobile-history-calendar-backdrop" onClick={onClose} aria-label="Close calendar" />
      <div className="driver-mobile-history-calendar-panel">
        <div className="driver-mobile-history-calendar-controls">
          <button type="button" onClick={() => setVisibleMonth((current) => addMonths(current, -1))} aria-label="Previous month">
            <DashboardIcon name="arrowLeft" />
          </button>
          <select
            value={visibleMonth.getUTCMonth()}
            onChange={(event) => setVisibleMonth(new Date(Date.UTC(visibleMonth.getUTCFullYear(), Number(event.target.value), 1)))}
          >
            {monthOptions.map((month) => (
              <option key={month.value} value={month.value}>{month.label}</option>
            ))}
          </select>
          <select
            value={visibleMonth.getUTCFullYear()}
            onChange={(event) => setVisibleMonth(new Date(Date.UTC(Number(event.target.value), visibleMonth.getUTCMonth(), 1)))}
          >
            {yearOptions.map((year) => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
          <button type="button" onClick={() => setVisibleMonth((current) => addMonths(current, 1))} aria-label="Next month">
            <DashboardIcon name="arrowRight" />
          </button>
        </div>

        <p className="driver-mobile-history-calendar-title">{monthTitle}</p>

        <div className="driver-mobile-history-calendar-grid">
          {dayLabels.map((label) => (
            <span key={label}>{label}</span>
          ))}
          {days.map((day) => {
            const iso = toIsoDate(day)
            const inMonth = day.getUTCMonth() === visibleMonth.getUTCMonth()
            const selected = value === iso
            const hasHistory = inMonth && historyDates?.has(iso)

            return (
              <button
                key={iso}
                type="button"
                onClick={() => selectDate(day)}
                className={`${inMonth ? "in-month" : ""}${selected ? " selected" : ""}${hasHistory ? " has-history" : ""}`}
                title={hasHistory ? (language === "id" ? "Ada riwayat rute" : "Has route history") : undefined}
              >
                {day.getUTCDate()}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function getMobileHistoryStatus(route) {
  const status = String(route?.route_status || "").toLowerCase()
  const issueCount = Number(route?.issue_count ?? route?.issues_count ?? route?.route_issue_count ?? 0)

  if (["pending_driver_confirmation", "confirmed"].includes(status)) {
    return { icon: "clipboard", tone: "waiting" }
  }
  if (["in_progress", "pickup_completed"].includes(status)) {
    return { icon: "clock", tone: "active" }
  }
  if (status === "completed") {
    return { icon: "check", tone: "completed" }
  }
  if (issueCount > 0 || ["interrupted", "cancelled", "rejected"].includes(status)) {
    return { icon: "alert", tone: "issue" }
  }
  return { icon: "clipboard", tone: "pending" }
}

function formatRouteIssueSummary(route, t) {
  const type = String(route?.latest_issue_type || "").trim()
  const note = String(route?.latest_issue_note || "").trim()
  if (!type && !note) return ""

  const labels = {
    driver_emergency_stop: t("driver.issue_driver_emergency_stop", "Emergency Stop"),
    driver_rejected_route: t("driver.issue_driver_rejected_route", "Route Rejected"),
    driver_cannot_continue: t("driver.issue_driver_cannot_continue", "Cannot Continue"),
    driver_unavailable: t("driver.issue_route_reassignment", "Route reassignment"),
    vehicle_problem: t("driver.issue_vehicle", "Vehicle problem"),
    accident: t("driver.issue_accident", "Accident or safety incident"),
    medical_emergency: t("driver.issue_medical", "Medical emergency"),
    other: t("driver.issue_other", "Other"),
    "Lokasi Tutup": t("driver.pickup_issue_location_closed", "Location closed"),
    "Akses Terhalang": t("driver.pickup_issue_access_blocked", "Access blocked"),
    "Kendaraan Rusak": t("driver.pickup_issue_vehicle_broken", "Vehicle issue"),
    "Lainnya": t("driver.pickup_issue_other", "Other"),
  }

  return labels[type] || note || type.replaceAll("_", " ")
}

function MobileHistoryPanel({
  routeHistoryGroups,
  selectedServiceDate,
  onDateChange,
  onShowAllHistory,
  onOpenRoute,
  openingRouteId,
  language,
  t,
}) {
  const [calendarOpen, setCalendarOpen] = useState(false)
  const routes = routeHistoryGroups.flatMap((group) => group.routes || [])
  const historyDates = useMemo(
    () => new Set(routes.map((route) => route.service_date).filter(Boolean)),
    [routes]
  )
  const visibleRoutes = selectedServiceDate
    ? routes.filter((route) => route.service_date === selectedServiceDate)
    : routes
  const groupedRoutes = useMemo(() => {
    const groups = []
    const groupIndex = new Map()
    visibleRoutes.forEach((route) => {
      const routeDate = route.service_date ? new Date(route.service_date) : null
      const key = selectedServiceDate
        ? "selected-date"
        : routeDate
          ? `${routeDate.getFullYear()}-${routeDate.getMonth()}`
          : "no-date"
      const label = selectedServiceDate
        ? formatServiceDate(selectedServiceDate, language)
        : formatHistoryMonth(route.service_date, language)
      if (!groupIndex.has(key)) {
        groupIndex.set(key, groups.length)
        groups.push({ key, label, routes: [] })
      }
      groups[groupIndex.get(key)].routes.push(route)
    })
    return groups
  }, [language, selectedServiceDate, visibleRoutes])

  return (
    <div className="driver-mobile-list-page md:hidden">
      <section className="driver-mobile-date-card">
        <div>
          <span>{t("driver.pick_date", "Pick Date")}</span>
          <div className="driver-mobile-history-date-row">
            <p className="driver-mobile-history-date-trigger">
              {selectedServiceDate ? formatServiceDate(selectedServiceDate, language) : t("driver.all_history", "Semua History")}
            </p>
            <div className="driver-mobile-history-picker-shell">
              <button
                type="button"
                onClick={() => setCalendarOpen(true)}
                className="driver-mobile-history-picker-button"
                aria-label={t("driver.pick_date", "Pick Date")}
              >
                <DashboardIcon name="calendar" />
              </button>
            </div>
          </div>
          {selectedServiceDate ? (
            <button
              type="button"
              onClick={onShowAllHistory}
              className="driver-mobile-history-all-button"
            >
              {t("driver.show_all_history", "Lihat Semua History")}
            </button>
          ) : null}
        </div>
      </section>

      <p className="driver-mobile-section-title">{t("driver.route_history", "Route History")}</p>
      {calendarOpen ? (
        <MobileHistoryCalendarModal
          value={selectedServiceDate}
          onChange={onDateChange}
          onClose={() => setCalendarOpen(false)}
          language={language}
          historyDates={historyDates}
        />
      ) : null}
      <div className="driver-mobile-history-list">
        {visibleRoutes.length ? groupedRoutes.map((group) => (
          <section className="driver-mobile-history-month" key={group.key}>
            {!selectedServiceDate ? (
              <p className="driver-mobile-history-month-title">{group.label}</p>
            ) : null}
            <div className="driver-mobile-history-month-list">
              {group.routes.map((route) => {
                const statusIcon = getMobileHistoryStatus(route)
                const issueSummary = formatRouteIssueSummary(route, t)
                return (
                  <button
                    key={route.route_id || `${route.route_code}-${route.service_date}`}
                    type="button"
                    onClick={() => onOpenRoute(route)}
                    disabled={openingRouteId === route.route_id}
                    className={`${openingRouteId === route.route_id ? " loading" : ""}`}
                  >
                    <div>
                      <h3>{route.route_code || route.run_code || "-"}</h3>
                      <small>{formatServiceDate(route.service_date, language)}</small>
                      <p>
                        {openingRouteId === route.route_id
                          ? t("driver.loading_route", "Membuka rute...")
                          : issueSummary
                            ? `${issueSummary} • ${route.total_stops ?? 0} Stops • ${route.total_distance_km ?? 0} km`
                            : `${route.total_stops ?? 0} Stops • ${route.total_distance_km ?? 0} km • ${route.vehicle_code || "-"}`}
                      </p>
                    </div>
                    <span className={`driver-mobile-history-status-icon ${statusIcon.tone}`}>
                      {openingRouteId === route.route_id ? (
                        <span className="driver-mobile-loading-spinner" aria-hidden="true" />
                      ) : (
                        <DashboardIcon name={statusIcon.icon} />
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )) : (
          <article className="muted">
            <div>
              <h3>{t("driver.history_empty", "No assigned route history yet.")}</h3>
              <p>{t("driver.waiting_assignment", "Waiting Assignment")}</p>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}
function getNotificationTone(tone) {
  const normalized = String(tone || "").toLowerCase()
  if (["rose", "red", "danger", "error"].includes(normalized)) return "danger"
  if (["amber", "yellow", "warning"].includes(normalized)) return "warning"
  if (["sky", "blue", "info"].includes(normalized)) return "info"
  return "success"
}

function formatNotificationTime(value, language) {
  if (!value) return ""

  try {
    return new Date(value).toLocaleTimeString(language === "id" ? "id-ID" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return ""
  }
}

function buildDriverNotificationItem(item, index, language, t) {
  const type = item.type || item.notification_type
  const fallbackTitle = item.title || item.subject || t("common.notifications", "Notifications")
  const fallbackBody = item.message || item.body || item.description || ""
  const routeCode = item.route_code || "-"
  const areaLabel = item.area_label || "-"

  const localized = {
    replacement_route_assigned: {
      title: t("driver.notification_replacement_title", "Route reassigned to you"),
      body: t(
        "driver.notification_replacement_body",
        "Route reassigned to you: {route} for {area}. Original service date: {date}. Use this date to find the route in History.",
        { route: routeCode, area: areaLabel, date: item.original_service_date || "-" }
      ),
    },
    route_assigned: {
      title: t("driver.notification_route_title", "New route assigned"),
      body: t(
        "driver.notification_route_body",
        "New route assigned: {route} for {area}. Please confirm whether you accept this route.",
        { route: routeCode, area: areaLabel }
      ),
    },
    next_stop: {
      title: t("driver.notification_next_stop_title", "Next stop: {node}", { node: item.node_code || "-" }),
      body: t("driver.notification_next_stop_body", "Go to {name} following the planned stop order.", {
        name: item.node_name || "-",
      }),
    },
    history_summary: {
      title: t("driver.notification_history_title", "Route history updated"),
      body: t("driver.notification_history_body", "{count} completed route(s) are available in history.", {
        count: item.completed_count || 0,
      }),
    },
    competency_test_scheduled: {
      title: t("driver.competency_test_scheduled", "Competency test scheduled"),
      body: t(
        "driver.competency_test_scheduled_body",
        "Your {vehicle} driving test is scheduled for {date} at {location}. Assessor: {assessor}. Contact: {contact}.",
        {
          vehicle: String(item.vehicle_type || "vehicle").replaceAll("_", " "),
          date: item.scheduled_at ? new Date(item.scheduled_at).toLocaleString(language === "id" ? "id-ID" : "en-US") : "-",
          location: item.test_location || "-",
          assessor: item.assessor_name || "operations admin",
          contact: item.contact_phone || "-",
        }
      ),
    },
    competency_action_required: {
      title: t("driver.competency_action_required", "Competency follow-up required"),
      body: t(
        "driver.competency_action_required_body",
        "Your {vehicle} competency status is {status}. Contact operations to arrange the next step before route assignment.",
        {
          vehicle: String(item.vehicle_type || "vehicle").replaceAll("_", " "),
          status: String(item.competency_status || "review").replaceAll("_", " "),
        }
      ),
    },
  }[type] || { title: fallbackTitle, body: fallbackBody }

  return {
    id: item.id || item.notification_id || `${item.title || "notification"}-${index}`,
    tone: getNotificationTone(item.tone || item.type || item.notification_type),
    title: localized.title,
    time: formatNotificationTime(item.created_at || item.updated_at || item.timestamp || item.assigned_at, language),
    body: localized.body,
    targetPath: item.target_path || item.actionPath || "/driver/route",
  }
}

const DRIVER_COMPETENCY_BLOCKER_KEYS = {
  "SIM document has not been uploaded": "driver.competency_blocker_sim_missing",
  "SIM has not received final valid verification": "driver.competency_blocker_sim_unverified",
  "SIM is expired or its expiry date is missing": "driver.competency_blocker_sim_expired",
  "SIM class is not compatible with an active company vehicle": "driver.competency_blocker_sim_incompatible",
  "No current vehicle competency test has been passed": "driver.competency_blocker_test_missing",
  "No eligible company vehicle type is available": "driver.competency_blocker_vehicle_missing",
}

function formatDriverCompetencyStatus(value, t) {
  const status = String(value || "pending")
  return t(`driver.competency_status_${status}`, status.replaceAll("_", " "))
}

function localizeDriverCompetencyBlocker(value, t) {
  const key = DRIVER_COMPETENCY_BLOCKER_KEYS[value]
  return key ? t(key, value) : value
}

function formatDriverCompetencyVehicle(value, language) {
  const localizedTypes = language === "id"
    ? { pickup: "Pickup", van: "Van", truck: "Truk", box_truck: "Truk Boks", dump_truck: "Truk Jungkit" }
    : { pickup: "Pickup", van: "Van", truck: "Truck", box_truck: "Box Truck", dump_truck: "Dump Truck" }
  return localizedTypes[value] || String(value || "-").replaceAll("_", " ")
}

function DriverCompetencySummary({ competency, t, language }) {
  if (!competency) return null
  const verification = competency.sim_verification || {}
  const tests = competency.latest_tests || []
  const statusClass = competency.approval_ready
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-amber-200 bg-amber-50 text-amber-800"

  return (
    <section className="mb-6 rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-950">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-600">{t("driver.competency_label", "Driver competency")}</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{t("driver.competency_status_title", "Licence & vehicle eligibility")}</h2>
          <p className="mt-2 text-sm text-slate-500">{t("driver.competency_status_help", "This status determines which company vehicle you may receive during route assignment.")}</p>
        </div>
        <span className={`inline-flex w-fit rounded-full border px-3 py-1 text-xs font-semibold ${statusClass}`}>
          {competency.approval_ready ? t("driver.eligible", "Eligible") : t("driver.needs_action", "Needs action")}
        </span>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">SIM</p>
          <p className="mt-2 font-semibold text-slate-900 dark:text-white">{verification.sim_class || "-"} · {formatDriverCompetencyStatus(verification.validation_status, t)}</p>
          <p className="mt-1 text-xs text-slate-500">{t("driver.valid_until", "Valid until")}: {verification.expiry_date || "-"}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("driver.eligible_vehicles", "Eligible vehicles")}</p>
          <p className="mt-2 font-semibold capitalize text-slate-900 dark:text-white">{(competency.eligible_vehicle_types || []).map((item) => formatDriverCompetencyVehicle(item, language)).join(", ") || "-"}</p>
          <p className="mt-1 text-xs text-slate-500">{t("driver.company_vehicle_matching", "Matched against company fleet requirements")}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("driver.next_test", "Test / follow-up")}</p>
          {tests[0] ? <><p className="mt-2 font-semibold capitalize text-slate-900 dark:text-white">{formatDriverCompetencyVehicle(tests[0].vehicle_type, language)} · {formatDriverCompetencyStatus(tests[0].effective_status || tests[0].status, t)}</p><p className="mt-1 text-xs text-slate-500">{tests[0].scheduled_at ? new Date(tests[0].scheduled_at).toLocaleString(language === "id" ? "id-ID" : "en-US") : `${t("driver.valid_until", "Valid until")}: ${tests[0].valid_until || "-"}`}</p></> : <p className="mt-2 font-semibold text-slate-900 dark:text-white">{t("driver.not_scheduled", "Not scheduled")}</p>}
        </div>
      </div>
      {!competency.approval_ready && competency.blockers?.length ? <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{competency.blockers.map((blocker) => localizeDriverCompetencyBlocker(blocker, t)).join(" · ")}</div> : null}
    </section>
  )
}

function MobileNotificationsPanel({ notifications = [], language, t, onOpen }) {
  const items = notifications.map((item, index) => buildDriverNotificationItem(item, index, language, t))

  return (
    <div className="driver-mobile-notifications md:hidden">
      <div className="flex items-center justify-between gap-4">
        <p className="driver-mobile-section-title">{t("driver.latest_notifications", "Latest Notifications")}</p>
        <span>{items.length} {t("driver.notifications_count", "Updates")}</span>
      </div>
      {items.length ? items.map((item) => (
        <article key={item.id} className={item.tone} onClick={() => onOpen?.(item)} role="button" tabIndex={0}>
          <div className="flex items-start justify-between gap-4">
            <h3>{item.title}</h3>
            <span>{item.time}</span>
          </div>
          <p>{item.body}</p>
        </article>
      )) : (
        <article className="info">
          <div className="flex items-start justify-between gap-4">
            <h3>{t("driver.notifications_empty", "No active route notifications right now.")}</h3>
          </div>
          <p>{t("driver.notifications_empty_hint", "Admin route updates and operational reminders will appear here when available.")}</p>
        </article>
      )}
    </div>
  )
}

function RouteExecutionPanel({
  activeRoute,
  displayRouteDetail,
  nextStop,
  routeStops,
  completedStops,
  remainingStops,
  progressPercent,
  submitting,
  mapProgressMode = "manual",
  onStart,
  onNavigate,
  onArrive,
  onCloseRoute,
  onIssue,
  canReject,
  canInterrupt,
  canCloseRoute,
}) {
  const { t } = usePreferences()
  const totalStops = activeRoute?.stops?.length || routeStops.length
  const focusRemainingRoute = shouldFocusRemainingRoute(activeRoute, activeRoute?.stops || routeStops)

  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-4">
        <ContentCard>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-2xl font-semibold text-slate-950">
                  {activeRoute?.route_code || t("driver.waiting_assignment", "Waiting Assignment")}
                </h3>
                {activeRoute ? <StatusPill value={activeRoute.route_status} /> : null}
              </div>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
                {activeRoute?.route_status === "pending_driver_confirmation"
                  ? t("driver.route_detail_prep", "Review this route before starting. The current logic will confirm and start the route in one action.")
                  : t("driver.route_detail_desc", "Review route metrics and stop order before confirming pickup completion.")}
              </p>
            </div>

            {activeRoute && ["pending_driver_confirmation", "confirmed"].includes(activeRoute.route_status) ? (
              <button
                type="button"
                onClick={onStart}
                disabled={!activeRoute || activeRoute.route_status === "completed" || submitting === "start"}
                className="min-h-12 rounded-2xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {submitting === "start"
                  ? t("common.processing", "Processing...")
                  : t("driver.accept_and_start", "Accept & Start Route")}
              </button>
            ) : null}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={[activeRoute?.vehicle_code || "-", activeRoute?.vehicle_plate].filter(Boolean).join(" • ")} tone="teal" />
            <StatTile label={t("route_opt.cluster", "Cluster")} value={activeRoute?.cluster_code || "-"} tone="indigo" />
            <StatTile label={t("route_opt.distance", "Distance")} value={activeRoute ? `${activeRoute.total_distance_km ?? 0} km` : "-"} tone="sky" />
            <StatTile
              label={focusRemainingRoute ? t("driver.remaining_stops_label", "Remaining Stops") : t("driver.total_stops", "Total Stops")}
              value={focusRemainingRoute ? `${routeStops.length} / ${totalStops}` : routeStops.length}
              tone="amber"
            />
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
              <span>{t("driver.progress", "Progress")}</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="mt-2 h-3 rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-teal-600" style={{ width: `${progressPercent}%` }} />
            </div>
            <p className="mt-2 text-sm text-slate-500">
              {t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: totalStops })}
            </p>
          </div>
        </ContentCard>

        <ContentCard>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
                {t("driver.stop_timeline", "Stop Timeline")}
              </p>
              <h3 className="mt-1 text-xl font-semibold text-slate-950">
                {t("driver.stop_timeline_title", "Pickup Stop Order")}
              </h3>
            </div>
            <p className="text-sm font-semibold text-slate-600">
              {t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: totalStops })}
            </p>
          </div>

          <RouteTimeline stops={routeStops} nextStop={nextStop} t={t} onNavigateStop={onNavigate} />
        </ContentCard>
      </div>

      <div className="space-y-4">
        <ContentCard className="border-teal-200">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">
            {t("driver.next_stop", "Next Stop")}
          </p>
          <p className="mt-2 text-2xl font-semibold leading-tight text-slate-950">
            {getPickupNodeName(nextStop, t("driver.no_pending_stop", "No pending stop"))}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-500">{nextStop?.node_code || "-"}</p>
          <p className="mt-3 text-sm leading-6 text-slate-700">{nextStop?.location || "-"}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onNavigate(nextStop)}
              disabled={!nextStop}
              className="min-h-12 rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {t("driver.navigate", "Navigate")}
            </button>
            <button
              type="button"
              onClick={onArrive}
              disabled={!nextStop || submitting === "confirm"}
              className="min-h-12 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
            >
              {submitting === "confirm"
                ? t("common.processing", "Processing...")
                : t("driver.i_arrived", "I Have Arrived")}
            </button>
          </div>
        </ContentCard>

        <ContentCard className="p-0 overflow-hidden">
          <div className="h-[280px]">
            <RouteExecutionMap routeDetail={displayRouteDetail || activeRoute} compact progressMode={mapProgressMode} />
          </div>
        </ContentCard>

        <ContentCard>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {t("driver.route_progress", "Route Progress")}
          </p>
          <div className="mt-4 space-y-3">
            <InfoRow label={t("driver.completed", "Completed")} value={completedStops} />
            <InfoRow label={t("driver.remaining", "Remaining")} value={activeRoute ? remainingStops : 0} />
            <InfoRow label={t("driver.total_stops", "Total Stops")} value={totalStops} />
          </div>
          <div className="mt-4 grid gap-3">
            {canCloseRoute ? (
              <button
                type="button"
                onClick={onCloseRoute}
                disabled={submitting === "close"}
                className="min-h-12 rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {submitting === "close"
                  ? t("common.processing", "Processing...")
                  : t("driver.close_route", "Close Route")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onIssue}
              disabled={!activeRoute || (!canReject && !canInterrupt)}
              className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {["in_progress", "pickup_completed"].includes(activeRoute?.route_status)
                ? t("driver.emergency_button", "Emergency Stop")
                : t("driver.reject_button", "Cannot Take Route")}
            </button>
          </div>
        </ContentCard>
      </div>
    </div>
  )
}

function DriverDashboardContent({ currentLocation }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { language, t } = usePreferences()
  const cachedInitialDashboard = useMemo(() => getCachedDriverDashboard("", { allowExpired: true }), [])
  const [dashboard, setDashboard] = useState(cachedInitialDashboard)
  const [loading, setLoading] = useState(!cachedInitialDashboard)
  const dashboardRef = useRef(cachedInitialDashboard)
  const loadedServiceDateRef = useRef(cachedInitialDashboard?.selected_service_date || "")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [submitting, setSubmitting] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState("")
  const [historyFilterDate, setHistoryFilterDate] = useState("")
  const [issueMode, setIssueMode] = useState("")
  const [completionOpen, setCompletionOpen] = useState(false)
  const [dismissedAssignmentRouteId, setDismissedAssignmentRouteId] = useState("")
  const [dismissedLocationPromptRouteId, setDismissedLocationPromptRouteId] = useState("")
  const [locationPromptForced, setLocationPromptForced] = useState(false)
  const [historyOpeningRouteId, setHistoryOpeningRouteId] = useState("")
  const [historyRoutePreview, setHistoryRoutePreview] = useState(null)
  const [notificationReadIds, setNotificationReadIds] = useState(() => loadDriverNotificationReadIds())
  const [locationTrackingEnabled, setLocationTrackingEnabled] = useState(false)
  const [locationTrackingState, setLocationTrackingState] = useState({
    status: "idle",
    message: "",
    lastSentAt: "",
    speedKph: null,
  })
  const locationWatchIdRef = useRef(null)
  const lastLocationSentAtRef = useRef(0)
  const location = currentLocation

  const activePanel = useMemo(() => {
    if (location.pathname === "/driver/dashboard") return "dashboard"
    if (location.pathname === "/driver/history") return "history"
    if (location.pathname === "/driver/notifications") return "notifications"
    if (location.pathname === "/driver/profile") return "profile"
    return "route"
  }, [location.pathname])

  useEffect(() => {
    let active = true
    const requestedServiceDate = selectedServiceDate || ""
    const cachedDashboard = getCachedDriverDashboard(requestedServiceDate, { allowExpired: true })

    if (cachedDashboard) {
      dashboardRef.current = cachedDashboard
      loadedServiceDateRef.current = requestedServiceDate || cachedDashboard?.selected_service_date || ""
      setDashboard(cachedDashboard)
      setLoading(false)
      if (!selectedServiceDate && cachedDashboard?.selected_service_date) {
        setSelectedServiceDate(cachedDashboard.selected_service_date)
      }
    }

    if (getCachedDriverDashboard(requestedServiceDate) && dashboardRef.current && loadedServiceDateRef.current === requestedServiceDate) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    async function loadDashboard() {
      const shouldBlockWorkspace = !dashboardRef.current && !cachedDashboard

      if (shouldBlockWorkspace) {
        setLoading(true)
      }
      setError("")

      try {
        const result = await getDriverDashboard(selectedServiceDate)
        if (active) {
          dashboardRef.current = result
          loadedServiceDateRef.current = selectedServiceDate || result?.selected_service_date || ""
          setDashboard(result)
          if (!selectedServiceDate && result?.selected_service_date) {
            setSelectedServiceDate(result.selected_service_date)
          }
        }
      } catch (err) {
        if (active) {
          setError(err.message || t("driver.error_load", "Failed to load driver route"))
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [selectedServiceDate, t])

  useEffect(() => {
    const locationState = location.state || {}
    if (locationState.serviceDate && locationState.serviceDate !== selectedServiceDate) {
      setSelectedServiceDate(locationState.serviceDate)
    }
    if (locationState.historyRoute) {
      setHistoryRoutePreview(locationState.historyRoute)
      setHistoryOpeningRouteId("")
    }
  }, [location.state, selectedServiceDate])

  const activeRoute = useMemo(() => {
    const route = dashboard?.active_route
    if (!route) return null
    const assigned = dashboard?.assigned_vehicle
    const plate = assigned?.plate_number && assigned.plate_number !== "-" ? assigned.plate_number : null
    return {
      ...route,
      vehicle_code: route.vehicle_code || assigned?.vehicle_code || "-",
      vehicle_plate: plate,
    }
  }, [dashboard])
  const unfinishedPreviousRoutes = dashboard?.unfinished_previous_routes || []
  const nextStop = dashboard?.next_stop || null
  const routeStops = activeRoute?.stops || []
  const focusRemainingRoute = shouldFocusRemainingRoute(activeRoute, routeStops)
  const visibleRouteStops = focusRemainingRoute ? routeStops.filter(isPendingWorkStop) : routeStops
  const focusedRouteDetail = useMemo(
    () => buildRemainingRouteDetail(activeRoute, visibleRouteStops),
    [activeRoute, visibleRouteStops]
  )
  const availableServiceDates = useMemo(
    () => dashboard?.available_service_dates || [],
    [dashboard?.available_service_dates]
  )
  const completedStops = routeStops.filter((stop) => stop.stop_status === "completed").length
  const remainingStops = routeStops.filter(isPendingWorkStop).length
  const progressPercent = routeStops.length ? Math.round((completedStops / routeStops.length) * 100) : 0
  const canCloseRoute = Boolean(activeRoute && activeRoute.route_status === "pickup_completed")
  const canReject = Boolean(activeRoute && !["in_progress", "pickup_completed", "completed"].includes(activeRoute.route_status))
  const canInterrupt = Boolean(activeRoute && ["in_progress", "pickup_completed"].includes(activeRoute.route_status))
  const routeCanShareLocation = Boolean(activeRoute?.route_id && ["in_progress", "pickup_completed"].includes(activeRoute.route_status))
  const locationTracking = useMemo(() => {
    const labels = {
      idle: t("driver.location_idle", "Location not shared"),
      requesting: t("driver.location_requesting", "Requesting location permission"),
      active: t("driver.location_active_badge", "Live location active"),
      waiting: t("driver.location_waiting", "Waiting for active route"),
      denied: t("driver.location_denied", "Location permission denied"),
      unsupported: t("driver.location_unsupported", "Location unavailable"),
      error: t("driver.location_error", "Location update issue"),
    }

    return {
      ...locationTrackingState,
      enabled: locationTrackingEnabled,
      label: labels[locationTrackingState.status] || labels.idle,
    }
  }, [locationTrackingEnabled, locationTrackingState, t])
  const mapProgressMode = locationTracking.status === "active" ? "live" : "manual"
  const showLocationPrompt = Boolean(
    activeRoute &&
      ["dashboard", "route"].includes(activePanel) &&
      routeCanShareLocation &&
      !locationTracking.enabled &&
      !["requesting", "active", "denied", "unsupported", "error"].includes(locationTracking.status) &&
      dismissedLocationPromptRouteId !== activeRoute.route_id
  )
  const driverProfile = dashboard?.driver || {}
  const notificationItems = useMemo(
    () => (dashboard?.notifications || []).map((item, index) => buildDriverNotificationItem(item, index, language, t)),
    [dashboard?.notifications, language, t]
  )
  const driverName = driverProfile.full_name || user?.full_name || user?.username || t("role.driver", "Driver")
  const driverSiteLabel = formatSiteLabel(driverProfile.site || user?.site)
  const routeModuleEnabled = canAccessEcoBaliRouteModule({ site: driverProfile.site || user?.site })
  const activeRouteScopeLabel = routeModuleEnabled
    ? t("driver.route_scope_active", "Route module active")
    : t("driver.route_scope_restricted", "Route module restricted")
  const showRouteScopeGate = !routeModuleEnabled && activePanel !== "profile"
  const showAssignmentSheet = Boolean(
    activeRoute &&
      activeRoute.route_status === "pending_driver_confirmation" &&
      !historyRoutePreview &&
      dismissedAssignmentRouteId !== activeRoute.route_id &&
      ["dashboard", "route"].includes(activePanel)
  )
  const driverPageSnapshot = useMemo(() => {
    const pageTitles = {
      dashboard: "Driver Dashboard",
      route: "Driver Route",
      history: "Driver History",
      notifications: "Driver Notifications",
      profile: "Driver Profile",
    }

    const panelActions = {
      dashboard: ["Open Route Detail", "Start Route", "Navigate", "Confirm Pickup"],
      route: ["Navigate", "Confirm Pickup", "Cannot Take Route", "Emergency Stop"],
      history: ["Search Service Date", "Review Past Routes"],
      notifications: ["Review Notifications"],
      profile: ["Review Profile"],
    }

    const nextRecommendedStep = loading
      ? "Wait for driver data"
      : activePanel === "history"
        ? "Review Route History"
        : !activeRoute
          ? "Wait for Route Assignment"
          : activeRoute.route_status === "pending_driver_confirmation"
            ? "Start Route"
            : activeRoute.route_status === "in_progress"
              ? "Confirm Pickup"
              : "Review Active Route"

    return {
      pageTitle: pageTitles[activePanel] || "Driver Workspace",
      visibleActions: panelActions[activePanel] || [],
      summaryCards: [
        { label: "Panel", value: activePanel },
        { label: "Service Date", value: selectedServiceDate || "-" },
        { label: "Route Status", value: activeRoute?.route_status || "waiting_assignment" },
        { label: "Progress", value: `${progressPercent}%` },
      ],
      pageState: {
        status: error
          ? "error"
          : loading
            ? "loading"
            : activeRoute || activePanel === "history" || activePanel === "profile" || activePanel === "notifications"
              ? "ready"
              : "empty",
        loading,
        submitting,
        error: error || "",
      },
      pageData: {
        activePanel,
        serviceDate: selectedServiceDate || null,
        routeStatus: activeRoute?.route_status || null,
        routeCode: activeRoute?.route_code || null,
        nextStopName: nextStop?.node_name || null,
        nextStopCode: nextStop?.node_code || null,
        totalStops: routeStops.length,
        completedStops,
        remainingStops,
        progressPercent,
        routeScope: activeRouteScopeLabel,
        routeModuleEnabled,
        showAssignmentSheet,
        nextRecommendedStep,
      },
    }
  }, [
    activePanel,
    activeRoute,
    activeRouteScopeLabel,
    completedStops,
    error,
    loading,
    nextStop?.node_code,
    nextStop?.node_name,
    progressPercent,
    remainingStops,
    routeModuleEnabled,
    routeStops.length,
    selectedServiceDate,
    showAssignmentSheet,
    submitting,
  ])
  useRegisterPageSnapshot(driverPageSnapshot)

  function updateNotificationReadIds(nextIds) {
    const uniqueIds = [...new Set(nextIds)]
    setNotificationReadIds(uniqueIds)
    saveDriverNotificationReadIds(uniqueIds)
  }

  function openDriverNotification(notification) {
    updateNotificationReadIds([...notificationReadIds, notification.id])
    navigate(notification.targetPath || "/driver/route")
  }

  function markAllDriverNotificationsRead() {
    updateNotificationReadIds(notificationItems.map((item) => item.id))
  }

  useEffect(() => {
    setCompletionOpen(false)
  }, [nextStop?.stop_id])

  useEffect(() => {
    if (!activeRoute?.route_id || activeRoute.route_status !== "pending_driver_confirmation") {
      setDismissedAssignmentRouteId("")
    }
  }, [activeRoute?.route_id, activeRoute?.route_status])

  useEffect(() => {
    if (!activeRoute?.route_id || !["in_progress", "pickup_completed"].includes(activeRoute.route_status)) {
      setDismissedLocationPromptRouteId("")
    }
  }, [activeRoute?.route_id, activeRoute?.route_status])

  const refreshDashboardData = useCallback(async () => {
    const refreshed = await refreshDriverDashboard(selectedServiceDate)
    setDashboard(refreshed)
    dashboardRef.current = refreshed
    loadedServiceDateRef.current = selectedServiceDate || refreshed?.selected_service_date || ""
  }, [selectedServiceDate])

  const updateDashboardLatestLocation = useCallback((routeId, locationPayload) => {
    if (!routeId || !locationPayload) return

    setDashboard((current) => {
      if (!current?.active_route || current.active_route.route_id !== routeId) {
        return current
      }

      const nextDashboard = {
        ...current,
        active_route: {
          ...current.active_route,
          tracking: {
            ...(current.active_route.tracking || {}),
            latest_location: locationPayload,
          },
        },
      }

      dashboardRef.current = nextDashboard
      return nextDashboard
    })
  }, [])

  const handleEnableLocationTracking = useCallback(() => {
    if (!routeCanShareLocation) {
      setLocationTrackingState({
        status: "waiting",
        message: t("driver.location_start_route_first", "Start the route before sharing live location."),
        lastSentAt: "",
        speedKph: null,
      })
      return
    }

    if (!navigator.geolocation) {
      setLocationTrackingState({
        status: "unsupported",
        message: t("driver.location_browser_unsupported", "This browser or device does not support GPS location sharing."),
        lastSentAt: "",
        speedKph: null,
      })
      return
    }

    setLocationTrackingEnabled(true)
    setDismissedLocationPromptRouteId(activeRoute?.route_id || "")
    setLocationTrackingState((current) => ({
      ...current,
      status: "requesting",
      message: t("driver.location_permission_prompt", "Allow location access when the browser asks for permission."),
    }))
  }, [activeRoute?.route_id, routeCanShareLocation, t])

  const handleDismissLocationPrompt = useCallback(() => {
    setDismissedLocationPromptRouteId(activeRoute?.route_id || "")
  }, [activeRoute?.route_id])

  const handleDisableLocationTracking = useCallback(() => {
    setLocationTrackingEnabled(false)
    setLocationTrackingState((current) => ({
      ...current,
      status: "idle",
      message: t("driver.location_stopped", "Live location sharing is stopped."),
    }))
  }, [t])

  useEffect(() => {
    if (!locationTrackingEnabled) {
      if (locationWatchIdRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(locationWatchIdRef.current)
        locationWatchIdRef.current = null
      }
      lastLocationSentAtRef.current = 0
      return undefined
    }

    if (!routeCanShareLocation || !activeRoute?.route_id) {
      setLocationTrackingState((current) => ({
        ...current,
        status: "waiting",
        message: t("driver.location_wait_for_active_route", "Live location will start after this route is in progress."),
      }))
      return undefined
    }

    if (!navigator.geolocation) {
      setLocationTrackingState((current) => ({
        ...current,
        status: "unsupported",
        message: t("driver.location_browser_unsupported", "This browser or device does not support GPS location sharing."),
      }))
      setLocationTrackingEnabled(false)
      return undefined
    }

    let cancelled = false
    const routeId = activeRoute.route_id
    setLocationTrackingState((current) => ({
      ...current,
      status: "requesting",
      message: t("driver.location_waiting_signal", "Waiting for GPS signal from this device."),
    }))

    const sendLocation = async (position) => {
      const now = Date.now()
      if (now - lastLocationSentAtRef.current < DRIVER_LOCATION_SEND_INTERVAL_MS) {
        return
      }

      const payload = buildDriverLocationPayload(position)
      if (!Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude)) {
        return
      }

      lastLocationSentAtRef.current = now

      try {
        const savedLocation = await pushDriverLocation(routeId, payload)
        if (cancelled) return

        const latestLocation = savedLocation || {
          route_id: routeId,
          ...payload,
          recorded_at: new Date().toISOString(),
        }
        updateDashboardLatestLocation(routeId, latestLocation)
        setLocationTrackingState({
          status: "active",
          message: t("driver.location_sent", "Your latest position is available for admin monitoring."),
          lastSentAt: latestLocation.recorded_at || latestLocation.updated_at || new Date().toISOString(),
          speedKph: latestLocation.speed_kph ?? payload.speed_kph,
        })
      } catch (err) {
        if (cancelled) return
        setLocationTrackingState((current) => ({
          ...current,
          status: "error",
          message: err.message || t("driver.location_send_failed", "Failed to send the latest driver location."),
        }))
      }
    }

    const handleLocationError = (geoError) => {
      if (cancelled) return
      const permissionDenied = geoError?.code === 1
      if (permissionDenied) {
        setLocationTrackingEnabled(false)
      }
      setLocationTrackingState((current) => ({
        ...current,
        status: permissionDenied ? "denied" : "error",
        message: permissionDenied
          ? t("driver.location_permission_denied", "Location permission was denied. Enable location access in the browser to share live position.")
          : geoError?.message || t("driver.location_signal_failed", "Unable to read GPS signal from this device."),
      }))
    }

    const watchId = navigator.geolocation.watchPosition(
      sendLocation,
      handleLocationError,
      {
        enableHighAccuracy: true,
        maximumAge: 10_000,
        timeout: 20_000,
      }
    )
    locationWatchIdRef.current = watchId

    return () => {
      cancelled = true
      if (locationWatchIdRef.current != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(locationWatchIdRef.current)
        locationWatchIdRef.current = null
      }
    }
  }, [
    activeRoute?.route_id,
    locationTrackingEnabled,
    routeCanShareLocation,
    t,
    updateDashboardLatestLocation,
  ])

  const uploadRouteEvidence = useCallback(async ({ files, category, stopId = "general" }) => {
    if (!activeRoute?.route_id || !files?.length) {
      return []
    }

    const uploadedFiles = await Promise.all(
      files.map((file) =>
        uploadDriverRouteEvidenceToStorage(file, activeRoute.route_id, category, stopId)
      )
    )

    return uploadedFiles.map((item) => item.storageReference).filter(Boolean)
  }, [activeRoute?.route_id])

  function openStopNavigation(stop) {
  if (!stop?.latitude || !stop?.longitude) return;

  const lat = stop.latitude;
  const lng = stop.longitude;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  window.open(url, "_blank", "noopener,noreferrer");
}

  const routeHistoryGroups = useMemo(() => {
    const history = dashboard?.route_history || []
    if (!history.length) return []
    if (history[0]?.routes) return history

    return history.reduce((groups, route) => {
      const serviceDate = route.service_date || "-"
      const lastGroup = groups[groups.length - 1]
      if (!lastGroup || lastGroup.service_date !== serviceDate) {
        groups.push({ service_date: serviceDate, routes: [] })
      }
      groups[groups.length - 1].routes.push(route)
      return groups
    }, [])
  }, [dashboard?.route_history])

  const visibleRouteHistoryGroups = useMemo(() => {
    if (!historyFilterDate) return routeHistoryGroups
    return routeHistoryGroups
      .map((group) => ({
        ...group,
        routes: (group.routes || []).filter((route) => route.service_date === historyFilterDate),
      }))
      .filter((group) => group.routes.length)
  }, [historyFilterDate, routeHistoryGroups])

  const historicalRouteDetail = useMemo(() => {
    if (!historyRoutePreview) return null
    const flatHistory = dashboard?.route_history_flat || []
    return flatHistory.find((route) => route.route_id === historyRoutePreview.route_id) || historyRoutePreview
  }, [dashboard?.route_history_flat, historyRoutePreview])

  async function handleOpenHistoryRoute(route, source = "list") {
    if (!route) return

    setHistoryOpeningRouteId(source === "date" ? "__date__" : (route.route_id || "history"))

    if (route.service_date && route.service_date !== selectedServiceDate) {
      setSelectedServiceDate(route.service_date)
    }

    setHistoryRoutePreview(route)
    navigate("/driver/route", {
      state: {
        historyRoute: route,
        serviceDate: route.service_date || selectedServiceDate || "",
      },
    })
  }

  const handleStartRoute = useCallback(async () => {
    if (!activeRoute?.route_id) return

    setSubmitting("start")
    setError("")
    setNotice("")

    try {
      await startAssignedRoute(activeRoute.route_id)
      await refreshDashboardData()
      setDismissedAssignmentRouteId(activeRoute.route_id)
      setNotice(t("driver.notice_started", "Route started. Stay safe and follow the planned stop order."))
    } catch (err) {
      setError(err.message || t("driver.error_start", "Failed to start route"))
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, refreshDashboardData, t])

  const handleConfirmPickup = useCallback(async (payload = {}) => {
    if (!activeRoute?.route_id || !nextStop?.stop_id) return

    const { proofFiles = [], ...restPayload } = payload
    if (!proofFiles.length) {
      setError(t("driver.error_photo_required", "Pickup photo proof is required."))
      return
    }

    setSubmitting("confirm")
    setError("")
    setNotice("")

    try {
      const uploadedPhotoUrls = await uploadRouteEvidence({
        files: proofFiles,
        category: "stop-completion",
        stopId: nextStop.stop_id,
      })

      await completeAssignedStop(activeRoute.route_id, nextStop.stop_id, {
        ...restPayload,
        proof_photo_url: uploadedPhotoUrls[0] || null,
      })
      await refreshDashboardData()
      setCompletionOpen(false)
      setNotice(t("driver.notice_stop_completed", "Pickup stop confirmed."))
    } catch (err) {
      setError(err.message || t("driver.error_confirm", "Failed to confirm pickup"))
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, nextStop?.stop_id, refreshDashboardData, t, uploadRouteEvidence])

  const handleCloseRoute = useCallback(async () => {
    if (!activeRoute?.route_id) return

    setSubmitting("close")
    setError("")
    setNotice("")

    try {
      await closeAssignedRoute(activeRoute.route_id)
      await refreshDashboardData()
      setNotice(t("driver.notice_route_closed", "Route closed. This route is now completed."))
    } catch (err) {
      setError(err.message || t("driver.error_close_route", "Failed to close route"))
    } finally {
      setSubmitting("")
    }
  }, [activeRoute?.route_id, refreshDashboardData, t])

  async function handleIssueSubmit(payload) {
    if (!activeRoute?.route_id) return

    const { evidenceFiles = [], ...issuePayload } = payload
    if (!evidenceFiles.length) {
      setError(t("driver.error_issue_photo_required", "Issue photo proof is required."))
      return
    }

    setSubmitting(issueMode)
    setError("")
    setNotice("")

    try {
      const uploadedPhotoUrls = await uploadRouteEvidence({
        files: evidenceFiles,
        category: issueMode === "interrupt" ? "route-interruption" : "route-rejection",
        stopId: nextStop?.stop_id || "general",
      })

      if (issueMode === "interrupt") {
        await interruptAssignedRoute(activeRoute.route_id, {
          ...issuePayload,
          evidence_photo_urls: uploadedPhotoUrls,
        })
      } else {
        await rejectAssignedRoute(activeRoute.route_id, {
          ...issuePayload,
          evidence_photo_urls: uploadedPhotoUrls,
        })
      }

      await refreshDashboardData()
      setIssueMode("")
      setNotice(
        issueMode === "interrupt"
          ? t("driver.notice_emergency_sent", "Emergency stop sent to admin. The remaining route can be reassigned.")
          : t("driver.notice_reject_sent", "Route rejection sent to admin. This route can be reassigned.")
      )
    } catch (err) {
      setError(err.message || t("driver.error_issue", "Failed to submit route issue"))
    } finally {
      setSubmitting("")
    }
  }

  const panelContent = (() => {
    if (loading) {
      return (
        <ContentCard>
          <p className="text-sm text-slate-500">
            {t("driver.loading_workspace", "Loading driver workspace...")}
          </p>
        </ContentCard>
      )
    }

    if (showRouteScopeGate) {
      return (
        <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
          <ContentCard className="border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white">
            <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
              {t("driver.scope_badge", "EcoBali Pilot Scope")}
            </span>
            <h3 className="mt-4 text-3xl font-semibold leading-tight text-slate-950">
              {t("driver.scope_title", "Route workspace is not active for this site.")}
            </h3>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-700">
              {t(
                "driver.scope_desc",
                "Your driver account is registered under {site}. In this project version, route assignment, monitoring, and execution are intentionally limited to EcoBali operational scope.",
                { site: driverSiteLabel }
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                <DashboardIcon name="pin" className="h-3.5 w-3.5" />
                {t("driver.site_label", "Site")}: {driverSiteLabel}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                <DashboardIcon name="shield" className="h-3.5 w-3.5" />
                {activeRouteScopeLabel}
              </span>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              {t("driver.profile_snapshot", "Driver Snapshot")}
            </p>
            <div className="mt-4 flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-[24px] bg-teal-700 text-lg font-bold text-white">
                {initialsFromName(driverName)}
              </div>
              <div>
                <p className="text-xl font-semibold text-slate-950">{driverName}</p>
                <p className="mt-1 text-sm text-slate-500">{driverSiteLabel}</p>
              </div>
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "history") {
      return (
        <>
          <MobileHistoryPanel
            routeHistoryGroups={visibleRouteHistoryGroups}
            selectedServiceDate={historyFilterDate}
            onDateChange={(event) => setHistoryFilterDate(event.target.value)}
            onShowAllHistory={() => setHistoryFilterDate("")}
            onOpenRoute={(route) => handleOpenHistoryRoute(route, "list")}
            openingRouteId={historyOpeningRouteId}
            language={language}
            t={t}
          />
          <div className="hidden md:block">
            <ContentCard>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-2xl font-semibold text-slate-900">
                  {t("driver.history_title", "Route History")}
                </p>
                {historyFilterDate ? (
                  <button
                    type="button"
                    onClick={() => setHistoryFilterDate("")}
                    className="rounded-2xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    {t("driver.show_all_history", "Lihat Semua History")}
                  </button>
                ) : null}
              </div>
              <div className="mt-5 grid gap-4 text-sm text-slate-600">
                {visibleRouteHistoryGroups.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 p-5 text-slate-500">
                    {t("driver.history_empty", "No assigned route history yet.")}
                  </div>
                ) : (
                  visibleRouteHistoryGroups.map((group) => (
                    <section key={group.service_date} className="rounded-[24px] border border-slate-100 bg-slate-50 p-4">
                      <p className="text-sm font-semibold text-slate-900">{group.service_date}</p>
                      <div className="mt-3 grid gap-3">
                        {group.routes.map((route) => (
                          <div key={route.route_id} className="rounded-[24px] border border-slate-200 bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="font-semibold text-slate-900">{route.route_code}</p>
                                <p className="mt-1 text-xs text-slate-400">{route.service_date}</p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {route.has_warning ? (
                                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                                    {formatRouteIssueSummary(route, t)
                                      ? formatRouteIssueSummary(route, t)
                                      : t("driver.warning_badge", "Needs Review")}
                                  </span>
                                ) : null}
                                <StatusPill value={route.route_status} />
                              </div>
                            </div>

                            <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-3">
                              <span>{t("driver.completed", "Completed")}: <strong className="text-slate-900">{route.completed_stops ?? 0}/{route.total_stops ?? 0}</strong></span>
                              <span>{t("route_opt.distance", "Distance")}: <strong className="text-slate-900">{route.total_distance_km ?? 0} km</strong></span>
                              <span>{t("driver.issue_latest", "Latest Issue")}: <strong className="text-slate-900">{formatRouteIssueSummary(route, t) || "-"}</strong></span>
                              <span>{t("driver.started_at", "Started")}: <strong className="text-slate-900">{formatDateTime(route.started_at, language)}</strong></span>
                              <span>{t("driver.finished_at", "Finished")}: <strong className="text-slate-900">{formatDateTime(route.finished_at, language)}</strong></span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </ContentCard>
          </div>
        </>
      )
    }

    if (activePanel === "notifications") {
      return (
        <>
          <MobileNotificationsPanel
            notifications={dashboard?.notifications || []}
            language={language}
            t={t}
            onOpen={openDriverNotification}
          />
          <div className="hidden md:block">
            <ContentCard>
              <div className="flex items-center justify-between gap-4">
                <p className="text-2xl font-semibold text-slate-900">
                  {t("common.notifications", "Notifications")}
                </p>
                <button
                  type="button"
                  onClick={markAllDriverNotificationsRead}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  {t("driver.notifications_mark_read", "Mark all read")}
                </button>
              </div>
              <div className="mt-5 grid gap-3">
                {notificationItems.length ? notificationItems.map((item) => {
                  const unread = !notificationReadIds.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openDriverNotification(item)}
                      className={`rounded-2xl border px-5 py-4 text-left transition hover:border-teal-300 hover:bg-teal-50/50 ${
                        unread ? "border-teal-200 bg-teal-50/60" : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <p className="font-semibold text-slate-900">{item.title}</p>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${unread ? "bg-teal-100 text-teal-700" : "bg-slate-100 text-slate-500"}`}>
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-500">{item.body}</p>
                    </button>
                  )
                }) : (
                  <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
                    <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-200 text-slate-500">
                      <DashboardIcon name="mail" className="h-6 w-6" />
                    </span>
                    <p className="mt-4 text-lg font-semibold text-slate-900">
                      {t("driver.notifications_empty", "No active route notifications right now.")}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      {t("driver.notifications_empty_hint", "Admin route updates and operational reminders will appear here when available.")}
                    </p>
                  </div>
                )}
              </div>
            </ContentCard>
          </div>
        </>
      )
    }

    if (activePanel === "profile") {
      return (
        <>
          <DriverCompetencySummary competency={dashboard?.competency} t={t} language={language} />
          <DriverProfileWorkspace key="driver-profile-active" workspace="active" />
        </>
      )
    }

    if (activePanel === "route" && historicalRouteDetail && (!activeRoute || activeRoute.route_id !== historicalRouteDetail.route_id)) {
      return (
        <div className="driver-mobile-list-page">
          <section className="driver-mobile-current-stop md:hidden">
            <div className="flex items-center justify-between gap-3">
              <span className="driver-mobile-current-badge">{t("driver.history_preview", "History Route")}</span>
              <strong>{historicalRouteDetail.service_date || "-"}</strong>
            </div>
            <h2>{historicalRouteDetail.route_code || "-"}</h2>
            <p>
              {historicalRouteDetail.completed_stops ?? 0}/{historicalRouteDetail.total_stops ?? 0} Stops • {historicalRouteDetail.total_distance_km ?? 0} km
            </p>
            <div className="driver-mobile-history-preview-grid">
              <div>
                <span>{t("driver.assigned_vehicle", "Assigned Vehicle")}</span>
                <strong>{historicalRouteDetail.vehicle_code || "-"}</strong>
              </div>
              <div>
                <span>{t("driver.issue_latest", "Latest Issue")}</span>
                <strong>{formatRouteIssueSummary(historicalRouteDetail, t) || "-"}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/driver/history")}
              className="driver-mobile-complete-button"
            >
              <DashboardIcon name="clock" />
              {t("driver.back_to_history", "Back to History")}
            </button>
          </section>
          <div className="hidden md:block">
            <ContentCard>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
                    {t("driver.history_preview", "History Route")}
                  </p>
                  <h3 className="mt-2 text-3xl font-semibold text-slate-950 dark:text-white">
                    {historicalRouteDetail.route_code || "-"}
                  </h3>
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    {historicalRouteDetail.service_date || "-"} • {historicalRouteDetail.completed_stops ?? 0}/{historicalRouteDetail.total_stops ?? 0} Stops • {historicalRouteDetail.total_distance_km ?? 0} km
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/driver/history")}
                  className="rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
                >
                  {t("driver.back_to_history", "Back to History")}
                </button>
              </div>
            </ContentCard>
          </div>
        </div>
      )
    }

    if (!activeRoute) {
      return <MissionEmptyState driverName={driverName} onGoHistory={() => navigate("/driver/history")} />
    }

    if (activePanel === "dashboard") {
      if (activeRoute.route_status === "pending_driver_confirmation") {
        return (
          <>
            <MobileDashboardHome
              activeRoute={activeRoute}
              nextStop={nextStop}
              routeStops={routeStops}
              completedStops={completedStops}
              progressPercent={progressPercent}
              unfinishedPreviousRoutes={unfinishedPreviousRoutes}
              language={language}
              onOpenPreviousRoute={(route) => handleOpenHistoryRoute(route, "list")}
              onPrimary={handleStartRoute}
              primaryLabel={t("driver.accept_and_start", "Accept & Start Route")}
              primaryDisabled={!activeRoute || activeRoute.route_status === "completed"}
              primaryLoading={submitting === "start"}
              showStickyAction={false}
            />
            <div className="hidden md:block">
              <UnfinishedPreviousRouteNotice
                routes={unfinishedPreviousRoutes}
                language={language}
                t={t}
                onOpen={(route) => handleOpenHistoryRoute(route, "list")}
              />
              <AssignmentPreparationCard
                route={activeRoute}
                nextStop={nextStop}
                progressPercent={progressPercent}
                completedStops={completedStops}
                totalStops={routeStops.length}
                onOpenRoute={() => {
                  setDismissedAssignmentRouteId(activeRoute.route_id)
                  navigate("/driver/route")
                }}
                onStart={handleStartRoute}
                onReject={() => setIssueMode("reject")}
                starting={submitting === "start"}
                canReject={canReject}
              />
            </div>
          </>
        )
      }

      return (
        <>
          <MobileDashboardHome
            activeRoute={activeRoute}
            nextStop={nextStop}
            routeStops={routeStops}
            completedStops={completedStops}
            progressPercent={progressPercent}
            unfinishedPreviousRoutes={unfinishedPreviousRoutes}
            language={language}
            onOpenPreviousRoute={(route) => handleOpenHistoryRoute(route, "list")}
            onPrimary={() => navigate("/driver/route")}
            primaryLabel={t("driver.continue_route", "Continue Route")}
            primaryDisabled={!activeRoute}
            primaryLoading={false}
          />
          <div className="hidden md:block">
            <UnfinishedPreviousRouteNotice
              routes={unfinishedPreviousRoutes}
              language={language}
              t={t}
              onOpen={(route) => handleOpenHistoryRoute(route, "list")}
            />
            <ActiveMissionCard
              activeRoute={activeRoute}
              displayRouteDetail={focusedRouteDetail}
              nextStop={nextStop}
              completedStops={completedStops}
              remainingStops={remainingStops}
              progressPercent={progressPercent}
              mapProgressMode={mapProgressMode}
              onNavigate={() => openStopNavigation(nextStop)}
              onArrive={() => setCompletionOpen(true)}
              onCloseRoute={handleCloseRoute}
              onOpenRoute={() => navigate("/driver/route")}
              onIssue={() => setIssueMode(canInterrupt ? "interrupt" : "reject")}
              routeLoading={submitting === "start" || submitting === "close"}
              confirmLoading={submitting === "confirm"}
              issueEnabled={canReject || canInterrupt}
              canCloseRoute={canCloseRoute}
            />
          </div>
        </>
      )
    }

    return (
      <>
        <MobileRoutePanel
          activeRoute={activeRoute}
          displayRouteDetail={focusedRouteDetail}
          nextStop={nextStop}
          routeStops={visibleRouteStops}
          completedStops={completedStops}
          remainingStops={remainingStops}
          totalStops={routeStops.length}
          focusRemainingRoute={focusRemainingRoute}
          submitting={submitting}
          mapProgressMode={mapProgressMode}
          onStart={handleStartRoute}
          onArrive={() => setCompletionOpen(true)}
          onCloseRoute={handleCloseRoute}
          onIssue={() => setIssueMode(canInterrupt ? "interrupt" : "reject")}
          issueEnabled={canReject || canInterrupt}
          canCloseRoute={canCloseRoute}
          locationTracking={locationTracking}
          onEnableLocation={() => setLocationPromptForced(true)}
        />
        <div className="hidden md:block">
          <RouteExecutionPanel
            activeRoute={activeRoute}
            displayRouteDetail={focusedRouteDetail}
            nextStop={nextStop}
            routeStops={visibleRouteStops}
            completedStops={completedStops}
            remainingStops={remainingStops}
            progressPercent={progressPercent}
            submitting={submitting}
            mapProgressMode={mapProgressMode}
            onStart={handleStartRoute}
            onNavigate={openStopNavigation}
            onArrive={() => setCompletionOpen(true)}
            onCloseRoute={handleCloseRoute}
            onIssue={() => setIssueMode(canInterrupt ? "interrupt" : "reject")}
            canReject={canReject}
            canInterrupt={canInterrupt}
            canCloseRoute={canCloseRoute}
          />
        </div>
      </>
    )
  })()

  return (
    <DriverLayout
      key={location.pathname}
      brand={t("driver.workspace", "Driver Workspace")}
      accountLabel={t("driver.account_label", "Operational Driver")}
      menu={DRIVER_MENU}
      mobileTitle={
        activePanel === "dashboard"
          ? t("driver.dashboard_label", "Driver Dashboard")
          : activePanel === "route"
          ? t("driver.route_detail", "Route Detail")
          : activePanel === "history"
          ? t("driver.history_title", "Route History")
          : activePanel === "notifications"
          ? t("common.notifications", "Notifications")
          : t("driver.profile_title", "Driver Profile")
      }
      mobileSubtitle={
        activePanel === "dashboard" || activePanel === "route"
          ? activeRoute
            ? `${activeRoute.route_code || "Route"} • ${t(`status.${activeRoute.route_status}`, String(activeRoute.route_status || "waiting").replaceAll("_", " "))}`
            : t("driver.waiting_assignment", "Waiting Assignment")
          : activePanel === "profile"
          ? `${driverName} • ${driverProfile?.driver_code || "Driver Profile"}`
          : activePanel === "history"
          ? ""
          : activePanel === "notifications"
          ? t("driver.notification_updates_summary", "{count} Route Updates", { count: notificationItems.length })
          : t("driver.account_label", "Operational Driver")
      }
    >
      {historyOpeningRouteId
        ? createPortal(
            <div className="fixed inset-0 z-[3000] flex flex-col items-center justify-center gap-4 bg-white/85 backdrop-blur-sm dark:bg-slate-950/85">
              <span
                className="driver-mobile-loading-spinner"
                style={{ width: "2.75rem", height: "2.75rem", borderWidth: "3px" }}
                aria-hidden="true"
              />
              <p className="text-base font-semibold text-slate-700 dark:text-slate-100">
                {t("driver.loading_route", "Membuka rute...")}
              </p>
            </div>,
            document.body
          )
        : null}

      {showAssignmentSheet ? (
        <AssignmentSheet
          route={activeRoute}
          nextStop={nextStop}
          serviceDate={activeRoute?.service_date || selectedServiceDate}
          onClose={() => setDismissedAssignmentRouteId(activeRoute?.route_id || "")}
          onReview={() => {
            setDismissedAssignmentRouteId(activeRoute?.route_id || "")
            navigate("/driver/route")
          }}
          onReject={() => setIssueMode("reject")}
          onStart={handleStartRoute}
          loading={submitting === "start"}
        />
      ) : null}

      {issueMode ? (
        <IssueModal
          mode={issueMode}
          onClose={() => setIssueMode("")}
          onSubmit={handleIssueSubmit}
          loading={submitting === issueMode}
        />
      ) : null}

      {completionOpen ? (
        <StopCompletionSheet
          stop={nextStop}
          loading={submitting === "confirm"}
          onClose={() => setCompletionOpen(false)}
          onSubmit={handleConfirmPickup}
        />
      ) : null}

      {activeRoute && ["dashboard", "route"].includes(activePanel) ? (
        <LocationSharingOverlay
          activeRoute={activeRoute}
          locationTracking={locationTracking}
          open={showLocationPrompt || locationPromptForced}
          onEnable={() => {
            setLocationPromptForced(false)
            handleEnableLocationTracking()
          }}
          onDisable={handleDisableLocationTracking}
          onDismiss={() => {
            setLocationPromptForced(false)
            handleDismissLocationPrompt()
          }}
        />
      ) : null}

      <div key={location.pathname} className="space-y-4">
        <section className="hidden rounded-[26px] border border-slate-200/80 bg-white px-4 py-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none sm:px-5 sm:py-5 md:block">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-800">
                {t("driver.overview_label", "Daily Route Overview")}
              </p>
              <h2 className="mt-1 text-xl font-semibold leading-tight text-slate-950 dark:text-white sm:text-2xl">
                {activePanel === "dashboard"
                  ? t("driver.mission_control", "Mission Control")
                  : activePanel === "route"
                  ? t("driver.route_detail", "Route Detail")
                  : activePanel === "history"
                  ? t("driver.history_title", "Route History")
                  : activePanel === "notifications"
                  ? t("common.notifications", "Notifications")
                  : t("driver.profile_title", "Driver Profile")}
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700/70 dark:bg-transparent dark:text-slate-200">
                  <DashboardIcon name="pin" className="h-3.5 w-3.5" />
                  {t("driver.site_label", "Site")}: {driverSiteLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    routeModuleEnabled
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  <DashboardIcon name="shield" className="h-3.5 w-3.5" />
                  {activeRouteScopeLabel}
                </span>
                {selectedServiceDate ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700/70 dark:bg-transparent dark:text-slate-200">
                    <DashboardIcon name="calendar" className="h-3.5 w-3.5" />
                    {formatServiceDate(selectedServiceDate, language)}
                  </span>
                ) : null}
              </div>
            </div>

            {availableServiceDates.length > 0 && !showRouteScopeGate && activePanel !== "profile" ? (
              <label className="relative z-[1200] block w-full max-w-xs">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("driver.service_date", "Service Date")}
                </span>
                <DatePicker
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  containerClassName="driver-date-picker"
                  className="mt-1 min-h-11 rounded-2xl border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-slate-700/80 dark:text-slate-100"
                  placeholder={t("driver.service_date_placeholder", "Pick service date")}
                />
              </label>
            ) : null}
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => window.location.reload()}
          onClose={() => setError("")}
        />

        {notice ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-300/70 dark:bg-transparent dark:text-emerald-100">
            {notice}
          </div>
        ) : null}

        {panelContent}
      </div>
    </DriverLayout>
  )
}

export default function DriverDashboard() {
  const location = useLocation()

  return <DriverDashboardContent key={location.pathname} currentLocation={location} />
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import DriverLayout from "../../components/layout/DriverLayout"
import DashboardIcon from "../../components/layout/DashboardIcon"
import RouteExecutionMap from "../../components/maps/RouteExecutionMap"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { DriverProfileWorkspace } from "./CompleteProfile"
import {
  completeAssignedStop,
  getDriverDashboard,
  interruptAssignedRoute,
  rejectAssignedRoute,
  startAssignedRoute,
} from "../../lib/driverApi"
import { uploadDriverRouteEvidenceToStorage } from "../../lib/storage"
import { useAuth } from "../../hooks/useAuth"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { canAccessEcoBaliRouteModule, formatSiteLabel } from "../../utils/authFlow"

const DRIVER_MENU = [
  { labelKey: "common.dashboard", label: "Dashboard", path: "/driver/dashboard", icon: "dashboard" },
  { labelKey: "common.route", label: "Route", path: "/driver/route", icon: "route" },
  { labelKey: "common.history", label: "History", path: "/driver/history", icon: "clock" },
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

function StatusPill({ value }) {
  const { t } = usePreferences()
  const tones = {
    pending: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    pending_driver_confirmation: "border-amber-300 bg-amber-50 text-amber-700 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70",
    confirmed: "border-emerald-300 bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70",
    in_progress: "border-sky-300 bg-sky-50 text-sky-700 ring-sky-200 dark:bg-transparent dark:text-sky-100 dark:ring-sky-300/70",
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
                    <p className="font-semibold leading-tight text-slate-900 dark:text-white">{stop.node_name}</p>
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
  const isEmergency = mode === "interrupt"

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
    <div className="fixed inset-0 z-[2000] isolate flex items-end justify-center bg-slate-950/55 px-3 pb-3 sm:items-center sm:px-4 sm:pb-0">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-2xl dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
              {isEmergency
                ? t("driver.emergency_label", "Emergency")
                : t("driver.reject_label", "Route Assignment")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {isEmergency
                ? t("driver.emergency_title", "Cannot Continue Route")
                : t("driver.reject_title", "Cannot Take This Route")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {isEmergency
                ? t("driver.emergency_desc", "Tell admin why this route must stop so the remaining stops can be reassigned.")
                : t("driver.reject_desc", "Tell admin why you cannot take this assignment before starting the route.")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 rounded-full border border-transparent px-3 py-1 text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:border-slate-700/80 dark:hover:bg-white/5 dark:hover:text-white"
            aria-label={t("common.cancel", "Cancel")}
          >
            x
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("driver.issue_type", "Issue Type")}
            </span>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ISSUE_TYPES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setIssueType(item.value)}
                  className={`flex min-h-[92px] flex-col items-start justify-between rounded-2xl border px-4 py-4 text-left transition ${
                    issueType === item.value
                      ? "border-teal-500 bg-teal-50 text-teal-800 ring-1 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-white/5"
                  }`}
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm dark:border dark:border-slate-700/70 dark:bg-transparent dark:shadow-none">
                    <DashboardIcon name={item.icon} className="h-5 w-5" />
                  </span>
                  <span className="mt-3 text-sm font-semibold leading-5">
                    {t(item.labelKey, item.fallback)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("common.reason", "Reason")}
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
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
            onClick={() => onSubmit({ reason, issue_type: issueType, evidenceFiles: proofFiles })}
            disabled={loading || !reason.trim() || !proofFiles.length}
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

function AssignmentSheet({ route, nextStop, serviceDate, onReview, onReject, onStart, loading }) {
  const { t } = usePreferences()

  return (
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/45 px-3 pb-3 sm:items-center sm:px-4 sm:pb-0">
      <div className="w-full max-w-2xl rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-2xl dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)] sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          {t("driver.assignment_badge", "New Assignment")}
        </p>
        <h2 className="mt-2 text-3xl font-semibold text-slate-950 dark:text-white">
          {t("driver.assignment_title", "Your route is ready")}
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t(
            "driver.assignment_desc",
            "Review the route summary first. Because the current system starts the route when you accept it, the main action below will immediately begin execution."
          )}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label={t("driver.route_code", "Route")} value={route?.route_code || "-"} tone="teal" />
          <StatTile label={t("driver.total_stops", "Stops")} value={route?.stops?.length || 0} tone="amber" />
          <StatTile label={t("route_opt.distance", "Distance")} value={route ? `${route.total_distance_km ?? 0} km` : "-"} tone="sky" />
          <StatTile label={t("driver.service_date", "Service Date")} value={serviceDate || "-"} tone="indigo" />
        </div>

        <div className="mt-5 rounded-[24px] border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t("driver.first_stop", "First Stop")}</p>
          <p className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">{nextStop?.node_name || "-"}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{nextStop?.location || "-"}</p>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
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

function StopCompletionSheet({ stop, routeStatus, loading, onClose, onSubmit }) {
  const { t } = usePreferences()
  const [condition, setCondition] = useState("normal")
  const [actualBagCount, setActualBagCount] = useState("")
  const [issueNote, setIssueNote] = useState("")
  const [proofFiles, setProofFiles] = useState([])

  const isException = condition !== "normal"

  function updateCount(nextValue) {
    const normalized = Math.max(0, Number(nextValue) || 0)
    setActualBagCount(String(normalized))
  }

  function handleAddFiles(event) {
    const selectedFiles = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"))
    if (!selectedFiles.length) return
    setProofFiles([selectedFiles[0]])
    event.target.value = ""
  }

  function removeFile(targetIndex) {
    setProofFiles((current) => current.filter((_, index) => index !== targetIndex))
  }

  function handleSubmit() {
    const cleanCount = actualBagCount.trim() ? Number(actualBagCount) : null
    const parts = [
      condition !== "normal" ? `Condition: ${condition}` : "",
      issueNote.trim(),
    ].filter(Boolean)

    onSubmit({
      actual_bag_count: Number.isFinite(cleanCount) ? cleanCount : null,
      issue_note: parts.join(" | ") || null,
      proofFiles,
    })
  }

  return (
    <div className="fixed inset-0 z-[2000] isolate flex items-end justify-center bg-slate-950/55 px-3 pb-3 sm:items-center sm:px-4 sm:pb-0">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-2xl dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
              {routeStatus === "in_progress"
                ? t("driver.complete_stop_badge", "Complete Stop")
                : t("driver.arrival_badge", "Arrival Confirmation")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {t("driver.complete_stop_title", "Finish Pickup")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {t(
                "driver.complete_stop_desc",
                "Confirm the pickup quickly. The current system saves stop completion with timestamp, route progress, optional quantity, and note."
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 rounded-full border border-transparent px-3 py-1 text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:border-slate-700/80 dark:hover:bg-white/5 dark:hover:text-white"
          >
            x
          </button>
        </div>

        <div className="mt-5 rounded-[24px] border border-slate-100 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{stop?.node_name || "-"}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{stop?.location || "-"}</p>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("driver.pickup_quantity", "Picked Up Quantity")}</p>
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => updateCount((Number(actualBagCount) || 0) - 1)}
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 text-xl font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
              >
                -
              </button>
              <input
                inputMode="numeric"
                value={actualBagCount}
                onChange={(event) => setActualBagCount(event.target.value.replace(/[^\d]/g, ""))}
                placeholder="0"
                className="h-12 flex-1 rounded-2xl border border-slate-200 bg-white px-4 text-center text-lg font-semibold text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-white dark:focus:ring-teal-400/20"
              />
              <button
                type="button"
                onClick={() => updateCount((Number(actualBagCount) || 0) + 1)}
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 text-xl font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
              >
                +
              </button>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("driver.pickup_condition", "Pickup Condition")}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                ...PICKUP_CONDITIONS.map((item) => ({
                  ...item,
                  label:
                    item.value === "normal"
                      ? t("driver.condition_normal", item.label)
                      : item.value === "partial"
                      ? t("driver.condition_partial", item.label)
                      : item.value === "closed"
                      ? t("driver.condition_closed", item.label)
                      : t("driver.condition_issue", item.label),
                })),
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCondition(item.value)}
                  className={`flex min-h-[84px] flex-col items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                    condition === item.value
                      ? "border-teal-500 bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-white/5"
                  }`}
                >
                  <DashboardIcon name={item.icon} className="h-5 w-5" />
                  <span className="mt-2">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("driver.pickup_note", "Pickup Note")}
            </span>
            <textarea
              value={issueNote}
              onChange={(event) => setIssueNote(event.target.value)}
              rows={4}
              placeholder={
                isException
                  ? t("driver.pickup_note_placeholder_issue", "Explain what happened at this stop.")
                  : t("driver.pickup_note_placeholder", "Optional short note.")
              }
              className="mt-2 w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-teal-400/20 sm:text-sm"
            />
          </label>

          <PhotoUploadBox
            inputId="driver-stop-proof-input"
            title={t("driver.proof_photo_title", "Pickup Photo Proof")}
            hint={t("driver.proof_photo_hint", "A photo is required before this stop can be completed. On mobile, this can open the rear camera directly.")}
            files={proofFiles}
            onAddFiles={handleAddFiles}
            onRemoveFile={removeFile}
            required
          />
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
            onClick={handleSubmit}
            disabled={loading || !proofFiles.length}
            className="min-h-12 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500"
          >
            {loading
              ? t("common.processing", "Processing...")
              : t("driver.complete_stop_action", "Complete Stop")}
          </button>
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

function AssignmentPreparationCard({ route, nextStop, progressPercent, completedStops, totalStops, onOpenRoute, onStart, onReject, starting, canReject }) {
  const { t } = usePreferences()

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
          <StatTile label={t("driver.total_stops", "Total Stops")} value={totalStops} tone="amber" />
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
        <p className="mt-3 text-2xl font-semibold text-slate-950 dark:text-white">{nextStop?.node_name || "-"}</p>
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
  nextStop,
  completedStops,
  remainingStops,
  progressPercent,
  onNavigate,
  onArrive,
  onOpenRoute,
  onIssue,
  routeLoading,
  confirmLoading,
  issueEnabled,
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
          {nextStop?.node_name || t("driver.no_pending_stop", "No pending stop")}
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
            {activeRoute?.route_status === "in_progress"
              ? t("driver.emergency_button", "Emergency Stop")
              : t("driver.reject_button", "Cannot Take Route")}
          </button>
        </div>
      </ContentCard>

      <div className="space-y-4">
        <ContentCard className="p-0 overflow-hidden">
          <div className="h-[280px]">
            <RouteExecutionMap routeDetail={activeRoute} compact progressMode="manual" />
          </div>
        </ContentCard>

        <ContentCard>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {t("driver.route_snapshot", "Route Snapshot")}
          </p>
          <div className="mt-4 space-y-3">
            <InfoRow label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={activeRoute?.vehicle_code || "-"} />
            <InfoRow label={t("route_opt.cluster", "Cluster")} value={activeRoute?.cluster_code || "-"} />
            <InfoRow label={t("route_opt.distance", "Distance")} value={activeRoute ? `${activeRoute.total_distance_km ?? 0} km` : "-"} />
            <InfoRow label={t("driver.total_stops", "Total Stops")} value={activeRoute?.stops?.length || 0} />
          </div>
        </ContentCard>
      </div>
    </div>
  )
}

function RouteExecutionPanel({
  activeRoute,
  nextStop,
  routeStops,
  completedStops,
  remainingStops,
  progressPercent,
  submitting,
  onStart,
  onNavigate,
  onArrive,
  onIssue,
  canReject,
  canInterrupt,
}) {
  const { t } = usePreferences()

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

            {activeRoute?.route_status !== "in_progress" ? (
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
            <StatTile label={t("driver.assigned_vehicle", "Assigned Vehicle")} value={activeRoute?.vehicle_code || "-"} tone="teal" />
            <StatTile label={t("route_opt.cluster", "Cluster")} value={activeRoute?.cluster_code || "-"} tone="indigo" />
            <StatTile label={t("route_opt.distance", "Distance")} value={activeRoute ? `${activeRoute.total_distance_km ?? 0} km` : "-"} tone="sky" />
            <StatTile label={t("driver.total_stops", "Total Stops")} value={routeStops.length} tone="amber" />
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
              {t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: routeStops.length })}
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
              {t("driver.progress_hint", "{done}/{total} stops completed", { done: completedStops, total: routeStops.length })}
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
            {nextStop?.node_name || t("driver.no_pending_stop", "No pending stop")}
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
            <RouteExecutionMap routeDetail={activeRoute} compact progressMode="manual" />
          </div>
        </ContentCard>

        <ContentCard>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            {t("driver.route_progress", "Route Progress")}
          </p>
          <div className="mt-4 space-y-3">
            <InfoRow label={t("driver.completed", "Completed")} value={completedStops} />
            <InfoRow label={t("driver.remaining", "Remaining")} value={activeRoute ? remainingStops : 0} />
            <InfoRow label={t("driver.total_stops", "Total Stops")} value={routeStops.length} />
          </div>
          <div className="mt-4 grid gap-3">
            <button
              type="button"
              onClick={onIssue}
              disabled={!activeRoute || (!canReject && !canInterrupt)}
              className="min-h-12 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {activeRoute?.route_status === "in_progress"
                ? t("driver.emergency_button", "Emergency Stop")
                : t("driver.reject_button", "Cannot Take Route")}
            </button>
          </div>
        </ContentCard>
      </div>
    </div>
  )
}

export default function DriverDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { language, t } = usePreferences()
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const dashboardRef = useRef(null)
  const loadedServiceDateRef = useRef(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [submitting, setSubmitting] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState("")
  const [issueMode, setIssueMode] = useState("")
  const [completionOpen, setCompletionOpen] = useState(false)
  const [dismissedAssignmentRouteId, setDismissedAssignmentRouteId] = useState("")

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

    if (dashboardRef.current && loadedServiceDateRef.current === requestedServiceDate) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    async function loadDashboard() {
      const shouldBlockWorkspace = !dashboardRef.current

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

  const activeRoute = dashboard?.active_route || null
  const nextStop = dashboard?.next_stop || null
  const routeStops = activeRoute?.stops || []
  const availableServiceDates = useMemo(
    () => dashboard?.available_service_dates || [],
    [dashboard?.available_service_dates]
  )
  const completedStops = routeStops.filter((stop) => stop.stop_status === "completed").length
  const remainingStops = routeStops.filter((stop) => stop.stop_status !== "completed").length
  const progressPercent = routeStops.length ? Math.round((completedStops / routeStops.length) * 100) : 0
  const canReject = Boolean(activeRoute && activeRoute.route_status !== "in_progress" && activeRoute.route_status !== "completed")
  const canInterrupt = Boolean(activeRoute && activeRoute.route_status === "in_progress")
  const driverProfile = dashboard?.driver || {}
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

  useEffect(() => {
    setCompletionOpen(false)
  }, [nextStop?.stop_id])

  useEffect(() => {
    if (!activeRoute?.route_id || activeRoute.route_status !== "pending_driver_confirmation") {
      setDismissedAssignmentRouteId("")
    }
  }, [activeRoute?.route_id, activeRoute?.route_status])

  const refreshDashboardData = useCallback(async () => {
    const refreshed = await getDriverDashboard(selectedServiceDate)
    setDashboard(refreshed)
  }, [selectedServiceDate])

  const uploadRouteEvidence = useCallback(async ({ files, category, stopId = "general" }) => {
    if (!activeRoute?.route_id || !files?.length) {
      return []
    }

    const uploadedFiles = await Promise.all(
      files.map((file) =>
        uploadDriverRouteEvidenceToStorage(file, activeRoute.route_id, category, stopId)
      )
    )

    return uploadedFiles.map((item) => item.publicUrl).filter(Boolean)
  }, [activeRoute?.route_id])

  function openStopNavigation(stop) {
    if (!stop?.latitude || !stop?.longitude) return
    window.open(`https://www.google.com/maps?q=${stop.latitude},${stop.longitude}`, "_blank", "noopener,noreferrer")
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
        <ContentCard>
          <p className="text-2xl font-semibold text-slate-900">
            {t("driver.history_title", "Route History")}
          </p>
          <div className="mt-5 grid gap-4 text-sm text-slate-600">
            {routeHistoryGroups.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 p-5 text-slate-500">
                {t("driver.history_empty", "No assigned route history yet.")}
              </div>
            ) : (
              routeHistoryGroups.map((group) => (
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
                                {route.issue_count > 0
                                  ? t("driver.issue_report_badge", "{count} report", { count: route.issue_count })
                                  : t("driver.warning_badge", "Needs Review")}
                              </span>
                            ) : null}
                            <StatusPill value={route.route_status} />
                          </div>
                        </div>

                        <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-3">
                          <span>{t("driver.completed", "Completed")}: <strong className="text-slate-900">{route.completed_stops ?? 0}/{route.total_stops ?? 0}</strong></span>
                          <span>{t("route_opt.distance", "Distance")}: <strong className="text-slate-900">{route.total_distance_km ?? 0} km</strong></span>
                          <span>{t("driver.issue_count", "Issues")}: <strong className="text-slate-900">{route.issue_count ?? 0}</strong></span>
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
      )
    }

    if (activePanel === "notifications") {
      return (
        <ContentCard>
          <p className="text-2xl font-semibold text-slate-900">
            {t("common.notifications", "Notifications")}
          </p>
          <div className="mt-5 rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-200 text-slate-500">
              <DashboardIcon name="mail" className="h-6 w-6" />
            </span>
            <p className="mt-4 text-lg font-semibold text-slate-900">
              {t("driver.notification_hold_title", "Notification module is on hold")}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {t(
                "driver.notification_hold_desc",
                "Notifications will be rebuilt later as a shared advanced experience across all pages. For now, urgent route actions stay inside the active route workflow."
              )}
            </p>
          </div>
        </ContentCard>
      )
    }

    if (activePanel === "profile") {
      return <DriverProfileWorkspace workspace="active" />
    }

    if (!activeRoute) {
      return <MissionEmptyState driverName={driverName} onGoHistory={() => navigate("/driver/history")} />
    }

    if (activePanel === "dashboard") {
      if (activeRoute.route_status === "pending_driver_confirmation") {
        return (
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
        )
      }

      return (
        <ActiveMissionCard
          activeRoute={activeRoute}
          nextStop={nextStop}
          completedStops={completedStops}
          remainingStops={remainingStops}
          progressPercent={progressPercent}
          onNavigate={() => openStopNavigation(nextStop)}
          onArrive={() => setCompletionOpen(true)}
          onOpenRoute={() => navigate("/driver/route")}
          onIssue={() => setIssueMode(activeRoute?.route_status === "in_progress" ? "interrupt" : "reject")}
          routeLoading={submitting === "start"}
          confirmLoading={submitting === "confirm"}
          issueEnabled={canReject || canInterrupt}
        />
      )
    }

    return (
      <RouteExecutionPanel
        activeRoute={activeRoute}
        nextStop={nextStop}
        routeStops={routeStops}
        completedStops={completedStops}
        remainingStops={remainingStops}
        progressPercent={progressPercent}
        submitting={submitting}
        onStart={handleStartRoute}
        onNavigate={openStopNavigation}
        onArrive={() => setCompletionOpen(true)}
        onIssue={() => setIssueMode(activeRoute?.route_status === "in_progress" ? "interrupt" : "reject")}
        canReject={canReject}
        canInterrupt={canInterrupt}
      />
    )
  })()

  return (
    <DriverLayout
      brand={t("driver.workspace", "Driver Workspace")}
      accountLabel={t("driver.account_label", "Operational Driver")}
      menu={DRIVER_MENU}
    >
      {showAssignmentSheet ? (
        <AssignmentSheet
          route={activeRoute}
          nextStop={nextStop}
          serviceDate={selectedServiceDate}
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
          routeStatus={activeRoute?.route_status}
          loading={submitting === "confirm"}
          onClose={() => setCompletionOpen(false)}
          onSubmit={handleConfirmPickup}
        />
      ) : null}

      <div className="space-y-4">
        <section className="rounded-[26px] border border-slate-200/80 bg-white px-4 py-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none sm:px-5 sm:py-5">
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

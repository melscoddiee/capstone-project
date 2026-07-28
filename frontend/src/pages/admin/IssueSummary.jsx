import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { ColumnVisibilityMenu } from "../../components/admin/ReportTableTools"
import AdminLayout from "../../components/layout/AdminLayout"
import DataLoadingShowcase from "../../components/admin/DataLoadingShowcase"
import Button from "../../components/ui/Button"
import DatePicker from "../../components/ui/DatePicker"
import Input from "../../components/ui/Input"
import Select from "../../components/ui/Select"
import DashboardIcon from "../../components/layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteIssueEvidenceUrl, getRouteIssues } from "../../lib/routeApi"
import { createSignedDocumentUrl } from "../../lib/storage"
import { downloadReportCsv } from "../../utils/reportCsv"

const EVIDENCE_URL_TIMEOUT_MS = 12000
const UNRESOLVED_EVIDENCE_PREFIX = "storage-ref:"

function withTimeout(promise, timeoutMs = EVIDENCE_URL_TIMEOUT_MS) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error("Evidence URL timeout")), timeoutMs)
    }),
  ])
}

async function resolveEvidenceUrl(reference) {
  if (!reference) return ""
  const normalizedReference = String(reference)
  if (/^https?:\/\//i.test(normalizedReference)) return normalizedReference

  try {
    return await withTimeout(getRouteIssueEvidenceUrl(normalizedReference))
  } catch {
    // Fall back to client-side signing for older deployments.
  }

  try {
    return await withTimeout(createSignedDocumentUrl(normalizedReference))
  } catch {
    return `${UNRESOLVED_EVIDENCE_PREFIX}${normalizedReference}`
  }
}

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

function routeStatusLabel(value, t) {
  if (!value) return "-"
  return t(`status.${value}`, value.replaceAll("_", " "))
}

function severityLabel(value, t) {
  if (!value) return "-"
  return t(`issue.severity_${value}`, value.replaceAll("_", " "))
}

function issueStatusLabel(value, t) {
  if (!value) return "-"
  return t(`issue.status_${value}`, value.replaceAll("_", " "))
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}

function SummaryCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200",
    amber: "border-amber-200",
    rose: "border-rose-200",
    teal: "border-teal-200",
  }

  return (
    <div className={`rounded-[24px] border bg-white p-5 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-[28px] font-semibold leading-none text-slate-900">{value}</p>
      {hint ? <p className="mt-2 text-sm text-slate-500">{hint}</p> : null}
    </div>
  )
}

function SeverityBadge({ value, t }) {
  const tone =
    value === "high"
      ? "bg-rose-100 text-rose-700"
      : value === "medium"
      ? "bg-amber-100 text-amber-700"
      : "bg-slate-100 text-slate-700"

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>
      {severityLabel(value, t)}
    </span>
  )
}

function needsReplacementDriver(issue) {
  return Boolean(issue.issue_actionable && issue.route_can_reassign && issue.issue_status === "open")
}

const FINAL_ROUTE_STATUSES = new Set(["completed", "cancelled"])

function hasDisplayValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== "" && String(value).trim() !== "-"
}

function displayValue(value, fallback = "-") {
  return hasDisplayValue(value) ? String(value).trim() : fallback
}

function formatDriverIdentity(name, code, fallback = "-") {
  const cleanName = displayValue(name, "")
  const cleanCode = displayValue(code, "")
  if (cleanName && cleanCode) return `${cleanName} (${cleanCode})`
  return cleanName || cleanCode || fallback
}

function deriveIssueStatus(issue, currentDriverCode, reportedDriverCode) {
  if (hasDisplayValue(issue.issue_status)) return issue.issue_status

  const routeStatus = issue.route_status || "optimized"
  if (FINAL_ROUTE_STATUSES.has(routeStatus)) {
    return routeStatus === "completed" &&
      hasDisplayValue(currentDriverCode) &&
      hasDisplayValue(reportedDriverCode) &&
      currentDriverCode !== reportedDriverCode
      ? "completed_by_replacement"
      : "closed"
  }
  if (routeStatus === "pending_driver_confirmation") return hasDisplayValue(currentDriverCode) ? "reassigned" : "open"
  if (["confirmed", "in_progress", "pickup_completed"].includes(routeStatus)) {
    return hasDisplayValue(currentDriverCode) &&
      hasDisplayValue(reportedDriverCode) &&
      currentDriverCode !== reportedDriverCode
      ? "accepted_by_replacement"
      : "resolved"
  }
  if (routeStatus === "interrupted") return "open"
  return hasDisplayValue(currentDriverCode) ? "reassigned" : "open"
}

function normalizeIssue(issue) {
  const routeStatus = issue.route_status || "optimized"
  const reportedDriverCode = displayValue(issue.reported_by_driver_code || issue.reported_by, "-")
  const reportedDriverName = displayValue(issue.reported_by_driver_name, "-")
  const currentDriverCode = displayValue(issue.current_driver_code || issue.driver_code, "-")
  const currentDriverName = displayValue(issue.current_driver_name || issue.driver_name, "-")
  const replacementCodeFromPayload = displayValue(issue.replacement_driver_code, "")
  const replacementNameFromPayload = displayValue(issue.replacement_driver_name, "")
  const replacementDriverCode =
    replacementCodeFromPayload ||
    (hasDisplayValue(currentDriverCode) &&
    hasDisplayValue(reportedDriverCode) &&
    currentDriverCode !== reportedDriverCode
      ? currentDriverCode
      : "-")
  const replacementDriverName =
    replacementNameFromPayload ||
    (replacementDriverCode !== "-" ? currentDriverName : "-")
  const issueStatus = deriveIssueStatus(issue, currentDriverCode, reportedDriverCode)
  const routeCanReassign = issue.route_can_reassign ?? !FINAL_ROUTE_STATUSES.has(routeStatus)

  return {
    ...issue,
    route_status: routeStatus,
    service_date: displayValue(issue.service_date),
    cluster_code: displayValue(issue.cluster_code),
    area_label: displayValue(issue.area_label),
    vehicle_code: displayValue(issue.vehicle_code),
    driver_code: currentDriverCode,
    driver_name: currentDriverName,
    reported_by_driver_code: reportedDriverCode,
    reported_by_driver_name: reportedDriverName,
    current_driver_code: currentDriverCode,
    current_driver_name: currentDriverName,
    replacement_driver_code: replacementDriverCode,
    replacement_driver_name: replacementDriverName,
    issue_status: issueStatus,
    route_can_reassign: routeCanReassign,
    issue_actionable: issue.issue_actionable ?? (issueStatus === "open" && routeCanReassign),
  }
}

function isActiveBoardIssue(issue) {
  return ["open", "reassigned", "accepted_by_replacement", "completed_by_replacement"].includes(issue.issue_status)
}

function StatusBadge({ value, t }) {
  const tones = {
    optimized: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    pickup_completed: "bg-amber-100 text-amber-700",
    completed: "bg-emerald-100 text-emerald-700",
    interrupted: "bg-rose-100 text-rose-700",
    cancelled: "bg-rose-100 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {routeStatusLabel(value, t)}
    </span>
  )
}

function IssueStatusBadge({ value, t }) {
  const tones = {
    open: "bg-rose-100 text-rose-700",
    reassigned: "bg-amber-100 text-amber-700",
    accepted_by_replacement: "bg-sky-100 text-sky-700",
    completed_by_replacement: "bg-emerald-100 text-emerald-700",
    resolved: "bg-emerald-100 text-emerald-700",
    closed: "bg-slate-100 text-slate-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${tones[value] || tones.open}`}>
      {issueStatusLabel(value, t)}
    </span>
  )
}

function issueTypeLabel(issue, t) {
  const issueType = typeof issue === "string" ? issue : issue?.issue_type
  const note = typeof issue === "string" ? "" : issue?.note || ""
  if (issueType === "driver_unavailable") {
    const reasonMatch = String(note).match(/Driver unavailable \(([^)]+)\)/i)
    const reasonLabel = reasonMatch?.[1]
    const reasonKey = reasonLabel ? reasonLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") : ""
    const localizedReason = reasonKey ? t(`driver.leave_reason_${reasonKey}`, reasonLabel) : ""
    return reasonLabel
      ? t("issue.type_driver_unavailable_with_reason", "Driver unavailable: {reason}", { reason: localizedReason })
      : t("issue.type_driver_unavailable", "Driver unavailable")
  }

  const keys = {
    driver_emergency_stop: "issue.type_driver_emergency_stop",
    driver_rejected_route: "issue.type_driver_rejected_route",
    driver_cannot_continue: "issue.type_driver_cannot_continue",
    vehicle_problem: "driver.issue_vehicle",
    accident: "driver.issue_accident",
    medical_emergency: "driver.issue_medical",
    other: "driver.issue_other",
  }

  return t(keys[issueType] || "issue.type_unknown", issueType?.replaceAll("_", " ") || "-")
}

function EvidenceInlineGallery({ images = [], t, onOpenImage }) {
  const validImages = (Array.isArray(images) ? images : []).filter((imageUrl) => hasDisplayValue(imageUrl))

  if (!validImages.length) {
    return <p className="mt-2 text-xs text-slate-400">{t("issue.no_photo_evidence", "No photo evidence")}</p>
  }

  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-semibold text-slate-500">{t("issue.photo_proof", "Photo Proof")}</p>
      <div className="flex flex-wrap gap-2">
        {validImages.map((imageUrl, index) => (
            <button
              key={`${imageUrl}-${index}`}
              type="button"
              onClick={() => onOpenImage?.(imageUrl)}
              className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-teal-300 hover:text-teal-700"
              title={t("issue.open_photo", "Open Photo")}
            >
              <DashboardIcon name="image" className="h-7 w-7" />
            </button>
        ))}
      </div>
    </div>
  )
}

function EvidencePreviewModal({ imageUrl, loading, error, onClose, t }) {
  if (!imageUrl && !loading && !error) return null

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-slate-950/70 px-4 py-6">
      <div className="relative w-full max-w-3xl overflow-hidden rounded-[24px] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <p className="text-sm font-semibold text-slate-900">{t("issue.photo_proof", "Photo Proof")}</p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-900"
            aria-label={t("common.close")}
          >
            <DashboardIcon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-[320px] items-center justify-center bg-slate-50 p-4">
          {loading ? (
            <p className="text-sm font-semibold text-slate-500">{t("common.loading", "Loading...")}</p>
          ) : error ? (
            <p className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </p>
          ) : (
            <img src={imageUrl} alt={t("issue.photo_proof", "Photo Proof")} className="max-h-[75vh] max-w-full rounded-2xl object-contain" />
          )}
        </div>
      </div>
    </div>
  )
}

export default function IssueSummaryPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || todayIsoDate())
  const [searchText, setSearchText] = useState("")
  const [severityFilter, setSeverityFilter] = useState("")
  const [issueStatusFilter, setIssueStatusFilter] = useState("")
  const [issueServiceDates, setIssueServiceDates] = useState([])
  const [visibleIssueColumns, setVisibleIssueColumns] = useState([
    "route_code",
    "service_date",
    "route_status",
    "current_driver",
    "vehicle_code",
    "issue_type",
    "severity",
    "issue_status",
    "note",
    "reported_at",
    "actions",
  ])
  const [previewImage, setPreviewImage] = useState({ open: false, loading: false, url: "", error: "" })

  const openEvidencePreview = useCallback(async (reference) => {
    setPreviewImage({ open: true, loading: true, url: "", error: "" })
    const signedUrl = await resolveEvidenceUrl(reference)
    if (signedUrl && !String(signedUrl).startsWith(UNRESOLVED_EVIDENCE_PREFIX)) {
      setPreviewImage({ open: true, loading: false, url: signedUrl, error: "" })
      return
    }
    setPreviewImage({
      open: true,
      loading: false,
      url: "",
      error: t("issue.photo_open_error", "Photo could not be opened."),
    })
  }, [t])

  const loadIssues = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const result = await getRouteIssues(selectedServiceDate || undefined)
      setPayload(result)
    } catch (err) {
      setError(err.message || t("issue.load_error", "Failed to load issue summary."))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedServiceDate, t])

  useEffect(() => {
    void loadIssues()
  }, [loadIssues])

  useEffect(() => {
    let active = true

    async function loadIssueServiceDates() {
      try {
        const result = await getRouteIssues()
        if (!active) return
        setIssueServiceDates(
          [...new Set(
            (result?.issues || [])
              .map((issue) => issue?.service_date)
              .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")))
          )].sort().reverse()
        )
      } catch {
        // The main report request still handles and displays fetch errors.
      }
    }

    void loadIssueServiceDates()
    return () => {
      active = false
    }
  }, [])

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

  const issues = useMemo(
    () => (payload?.issues || []).map(normalizeIssue).filter(isActiveBoardIssue),
    [payload?.issues]
  )
  const issueSummary = useMemo(
    () => ({
      total_issues: issues.length,
      high_severity: issues.filter((issue) => issue.severity === "high").length,
      emergency_stops: issues.filter((issue) => issue.issue_type === "driver_emergency_stop").length,
      route_rejections: issues.filter((issue) => issue.issue_type === "driver_rejected_route").length,
    }),
    [issues]
  )
  const filteredIssues = useMemo(() => {
    const query = searchText.trim().toLowerCase()
    return issues.filter((issue) => {
      if (severityFilter && issue.severity !== severityFilter) return false
      if (issueStatusFilter && issue.issue_status !== issueStatusFilter) return false
      if (!query) return true
      return [
        issue.route_code,
        issue.driver_code,
        issue.driver_name,
        issue.reported_by_driver_code,
        issue.reported_by_driver_name,
        issue.current_driver_code,
        issue.current_driver_name,
        issue.replacement_driver_code,
        issue.replacement_driver_name,
        issue.vehicle_code,
        issue.cluster_code,
        issue.area_label,
        issue.issue_type,
        issue.issue_status,
        issue.severity,
        issue.note,
        issue.reported_by,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [issueStatusFilter, issues, searchText, severityFilter])

  const issueColumns = [
    {
      key: "route_code",
      label: t("monitoring.col_route", "Route"),
      csvValue: (issue) => issue.route_code || "-",
      render: (issue) => <span className="font-semibold text-slate-900">{issue.route_code}</span>,
    },
    {
      key: "service_date",
      label: t("monitoring.service_date", "Service Date"),
      csvValue: (issue) => issue.service_date || "-",
    },
    {
      key: "route_status",
      label: t("issue.route_status", "Route Status"),
      csvValue: (issue) => routeStatusLabel(issue.route_status, t),
      render: (issue) => <StatusBadge value={issue.route_status} t={t} />,
    },
    {
      key: "current_driver",
      label: t("issue.current_driver", "Current Driver"),
      csvValue: (issue) => formatDriverIdentity(issue.current_driver_name, issue.current_driver_code),
    },
    {
      key: "reported_driver",
      label: t("issue.reported_by", "Reported by"),
      csvValue: (issue) => formatDriverIdentity(issue.reported_by_driver_name, issue.reported_by_driver_code),
    },
    {
      key: "replacement_driver",
      label: t("issue.replacement_driver", "Replacement Driver"),
      csvValue: (issue) => formatDriverIdentity(issue.replacement_driver_name, issue.replacement_driver_code),
    },
    {
      key: "vehicle_code",
      label: t("monitoring.col_vehicle", "Vehicle"),
      csvValue: (issue) => issue.vehicle_code || "-",
    },
    {
      key: "issue_type",
      label: t("issue.issue", "Issue"),
      csvValue: (issue) => issueTypeLabel(issue, t),
    },
    {
      key: "severity",
      label: t("issue.severity", "Severity"),
      csvValue: (issue) => severityLabel(issue.severity, t),
      render: (issue) => <SeverityBadge value={issue.severity} t={t} />,
    },
    {
      key: "issue_status",
      label: t("issue.issue_status", "Issue Status"),
      csvValue: (issue) => issueStatusLabel(issue.issue_status, t),
      render: (issue) => <IssueStatusBadge value={issue.issue_status} t={t} />,
    },
    {
      key: "note",
      label: t("issue.note", "Note"),
      csvValue: (issue) => issue.note || "-",
      render: (issue) => (
        <div className="min-w-[260px] max-w-md">
          <p className="line-clamp-3 leading-6 text-slate-600">{issue.note || "-"}</p>
          <EvidenceInlineGallery images={issue.evidence_photo_urls || []} t={t} onOpenImage={openEvidencePreview} />
        </div>
      ),
    },
    {
      key: "reported_at",
      label: t("issue.reported_at", "Reported At"),
      csvValue: (issue) => formatDateTime(issue.reported_at, language),
    },
    {
      key: "actions",
      label: t("common.actions", "Actions"),
      csvValue: (issue) => needsReplacementDriver(issue)
        ? t("monitoring.assign_replacement_driver")
        : t("monitoring.view_detail", "View Detail"),
      render: (issue) => (
        <button
          type="button"
          onClick={() => navigate(
            needsReplacementDriver(issue)
              ? `/admin/route/${issue.route_id}?run=${issue.run_code}&focus=assignment`
              : `/admin/route/${issue.route_id}?run=${issue.run_code}&focus=map`
          )}
          className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold text-white transition ${
            needsReplacementDriver(issue) ? "bg-rose-600 hover:bg-rose-700" : "bg-teal-600 hover:bg-teal-700"
          }`}
        >
          {needsReplacementDriver(issue)
            ? t("monitoring.assign_replacement_driver")
            : t("monitoring.view_detail", "View Detail")}
        </button>
      ),
    },
  ]
  const selectedIssueColumns = issueColumns.filter((column) => visibleIssueColumns.includes(column.key))
  const severityOptions = [...new Set(issues.map((issue) => issue.severity).filter(Boolean))].sort()
  const issueStatusOptions = [...new Set(issues.map((issue) => issue.issue_status).filter(Boolean))].sort()

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <h1 className="text-3xl font-semibold text-slate-900">
                {t("issue.title", "Issue Summary")}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {t(
                  "issue.subtitle",
                  "Review route issues reported by drivers, including route rejection and emergency stop cases that may need reassignment."
                )}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[360px]">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("monitoring.service_date", "Service Date")}
                </label>
                <DatePicker
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-12 rounded-2xl px-4 text-sm"
                  placeholder={t("monitoring.all_dates", "All Available Dates")}
                  clearLabel={t("monitoring.all_dates", "All Available Dates")}
                  markedDates={issueServiceDates}
                  markerTone="rose"
                  markerLabel={t("issue.date_has_issue", "Has issue")}
                  defaultViewDate={issueServiceDates[0] || selectedServiceDate}
                />
              </div>
              <div className="flex items-end">
                <Button onClick={() => loadIssues({ silent: true })} loading={refreshing}>
                  {t("issue.refresh", "Refresh Issues")}
                </Button>
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <DataLoadingShowcase
            title={t("issue.title", "Issue Summary")}
            columnsLength={6}
            message={t("issue.loading", "Loading issue summary...")}
          />
        ) : null}

        <section className={`${loading ? "hidden" : "grid"} gap-4 md:grid-cols-2 xl:grid-cols-4`}>
          <SummaryCard
            label={t("issue.total_issues", "Total Issues")}
            value={issueSummary.total_issues}
            hint={t("issue.total_issues_hint", "Active unresolved route issues for the selected filter.")}
          />
          <SummaryCard
            label={t("issue.high_severity", "High Severity")}
            value={issueSummary.high_severity}
            hint={t("issue.high_severity_hint", "Issues that need fast operational attention.")}
            tone="rose"
          />
          <SummaryCard
            label={t("issue.emergency_stops", "Emergency Stops")}
            value={issueSummary.emergency_stops}
            hint={t("issue.emergency_stops_hint", "Routes interrupted after the driver started execution.")}
            tone="amber"
          />
          <SummaryCard
            label={t("issue.route_rejections", "Route Rejections")}
            value={issueSummary.route_rejections}
            hint={t("issue.route_rejections_hint", "Assignments rejected before route execution.")}
            tone="teal"
          />
        </section>

        <section className={`${loading ? "hidden" : "block"} rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80`}>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {t("issue.board_title", "Issue Board")}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {t("issue.board_desc", "Active unresolved issues that still need admin follow-up or replacement confirmation.")}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-end xl:w-auto">
              <div className="min-w-[220px]">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                {t("common.search", "Search")}
              </label>
              <Input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t("issue.search_placeholder", "Search route, driver, vehicle, issue type, or note")}
                className="rounded-2xl border-slate-200 text-sm"
              />
              </div>
              <div className="min-w-[150px]">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t("issue.severity", "Severity")}</label>
                <Select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                  <option value="">{t("report.all_severities", "All severities")}</option>
                  {severityOptions.map((severity) => <option key={severity} value={severity}>{t(`issue.severity_${severity}`, severity)}</option>)}
                </Select>
              </div>
              <div className="min-w-[170px]">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t("issue.issue_status", "Issue Status")}</label>
                <Select value={issueStatusFilter} onChange={(event) => setIssueStatusFilter(event.target.value)} className="h-11 rounded-xl text-sm">
                  <option value="">{t("report.all_statuses", "All statuses")}</option>
                  {issueStatusOptions.map((status) => <option key={status} value={status}>{t(`issue.status_${status}`, status.replaceAll("_", " "))}</option>)}
                </Select>
              </div>
              <ColumnVisibilityMenu columns={issueColumns} visibleKeys={visibleIssueColumns} onChange={setVisibleIssueColumns} t={t} />
              <button
                type="button"
                disabled={filteredIssues.length === 0}
                onClick={() => downloadReportCsv({
                  filename: `issue_summary_${selectedServiceDate || "all_dates"}.csv`,
                  columns: selectedIssueColumns,
                  rows: filteredIssues,
                })}
                className="h-11 whitespace-nowrap rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("report.download_csv", "Download CSV")}
              </button>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {selectedIssueColumns.map((column) => (
                      <th key={column.key} className="whitespace-nowrap px-4 py-3 font-medium">{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredIssues.length === 0 ? (
                    <tr>
                      <td colSpan={selectedIssueColumns.length} className="px-4 py-10 text-center text-sm text-slate-500">
                        {t("issue.empty", "No active route issues require action.")}
                      </td>
                    </tr>
                  ) : (
                    filteredIssues.map((issue) => (
                      <tr key={issue.issue_id} className="bg-white transition hover:bg-slate-50">
                        {selectedIssueColumns.map((column) => (
                          <td key={column.key} className="px-4 py-3 text-slate-600">
                            {column.render ? column.render(issue) : column.csvValue(issue)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
      <EvidencePreviewModal
        imageUrl={previewImage.url}
        loading={previewImage.loading}
        error={previewImage.error}
        t={t}
        onClose={() => setPreviewImage({ open: false, loading: false, url: "", error: "" })}
      />
    </AdminLayout>
  )
}

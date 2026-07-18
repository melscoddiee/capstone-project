import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import ClusterOverviewMap from "../../components/maps/ClusterOverviewMap"
import Button from "../../components/ui/Button"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import { usePreferences } from "../../hooks/usePreferences"
import { getTodayInJakartaDate } from "../../lib/date"
import { getPickupJobs } from "../../lib/pickupApi"
import {
  getOptimizationRunByServiceDate,
  getOptimizationStatus,
  getRouteMonitoring,
} from "../../lib/routeApi"

const PRIORITY_RANK = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
}

const ROUTE_STATUS_RANK = {
  pending_driver_confirmation: 0,
  confirmed: 1,
  in_progress: 2,
  optimized: 3,
  completed: 4,
  cancelled: 5,
}

function formatDateOnly(value, language) {
  if (!value) return "-"
  return new Date(`${value}T00:00:00`).toLocaleDateString(
    language === "id" ? "id-ID" : "en-US",
    {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }
  )
}

function normalizeDate(value) {
  if (!value) return ""
  return String(value).slice(0, 10)
}

function buildFocusServiceDate({ latestRun, monitoringDates, pickupRows }) {
  const candidates = [
    latestRun?.service_date,
    ...(monitoringDates || []),
    ...pickupRows.map((row) => normalizeDate(row.service_date)),
  ]
    .filter(Boolean)
    .sort((left, right) => right.localeCompare(left))

  return candidates[0] || getTodayInJakartaDate()
}

function compareByPriority(left, right) {
  const priorityGap =
    (PRIORITY_RANK[left.priority] ?? 99) - (PRIORITY_RANK[right.priority] ?? 99)

  if (priorityGap !== 0) return priorityGap

  return String(left.job_code || "").localeCompare(String(right.job_code || ""))
}

function compareRouteUrgency(left, right) {
  const statusGap =
    (ROUTE_STATUS_RANK[left.route_status] ?? 99) -
    (ROUTE_STATUS_RANK[right.route_status] ?? 99)

  if (statusGap !== 0) return statusGap

  return (
    new Date(right.updated_at || 0).getTime() - new Date(left.updated_at || 0).getTime()
  )
}

function IconButton({ children, onClick, tone = "primary" }) {
  const toneClass =
    tone === "secondary"
      ? "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-white/8"
      : "bg-teal-600 text-white hover:bg-teal-700"

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${toneClass}`}
    >
      {children}
    </button>
  )
}

function IconFrame({ children, tone = "slate" }) {
  const toneClass = {
    teal: "bg-teal-100 text-teal-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
    slate: "bg-slate-100 text-slate-700",
  }

  return (
    <span
      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl dark:bg-white/10 dark:text-slate-100 ${toneClass[tone] || toneClass.slate}`}
    >
      {children}
    </span>
  )
}

function StatCard({ label, value, hint, accent = "teal", icon }) {
  const accentClass = {
    teal: "from-teal-50 via-white to-white ring-teal-100 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:ring-teal-400/25",
    sky: "from-sky-50 via-white to-white ring-sky-100 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:ring-sky-400/25",
    amber: "from-amber-50 via-white to-white ring-amber-100 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:ring-amber-300/25",
    emerald: "from-emerald-50 via-white to-white ring-emerald-100 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:ring-emerald-400/25",
    slate: "from-slate-50 via-white to-white ring-slate-100 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 dark:ring-slate-700/70",
  }

  return (
    <div
      className={`rounded-[28px] bg-gradient-to-br p-5 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ${accentClass[accent] || accentClass.slate}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-3 text-[30px] font-semibold leading-none text-slate-900 dark:text-white">{value}</p>
        </div>
        {icon ? <IconFrame tone={accent}>{icon}</IconFrame> : null}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  )
}

function StatusPill({ label, tone = "slate" }) {
  const toneClass = {
    teal: "bg-teal-100 text-teal-700 dark:bg-teal-400/14 dark:text-teal-200",
    sky: "bg-sky-100 text-sky-700 dark:bg-sky-400/14 dark:text-sky-200",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-400/14 dark:text-amber-200",
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/14 dark:text-emerald-200",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-400/14 dark:text-rose-200",
    slate: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${toneClass[tone] || toneClass.slate}`}
    >
      {label}
    </span>
  )
}

function RunStatusBadge({ value, t }) {
  const toneMap = {
    queued: "amber",
    clustering: "amber",
    clustered: "sky",
    optimizing: "amber",
    running: "teal",
    partial_success: "sky",
    success: "emerald",
    failed: "rose",
  }

  return (
    <StatusPill
      label={t(`status.${value}`, value ? value.replaceAll("_", " ") : "-")}
      tone={toneMap[value] || "slate"}
    />
  )
}

function InsightCard({ title, icon, tone = "slate", action, children }) {
  return (
    <div
      className={`rounded-[26px] bg-white p-4 shadow-[0_18px_50px_rgba(15,23,42,0.05)] ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10 ${
        action ? "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-[0_20px_55px_rgba(15,23,42,0.08)]" : ""
      }`}
      onClick={action}
      onKeyDown={(event) => {
        if (!action) return
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          action()
        }
      }}
      role={action ? "button" : undefined}
      tabIndex={action ? 0 : undefined}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconFrame tone={tone}>{icon}</IconFrame>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
        </div>
        {action ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              action()
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:text-slate-700 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
            aria-label={title}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
              <path
                d="M7.5 5.75a.75.75 0 0 1 1.06-.02l4 3.85a.75.75 0 0 1 0 1.08l-4 3.85a.75.75 0 1 1-1.04-1.08L10.95 10 7.48 6.83a.75.75 0 0 1 .02-1.08Z"
                fill="currentColor"
              />
            </svg>
          </button>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  )
}

function MiniBar({ value, colorClass = "bg-teal-500" }) {
  return (
    <div className="h-2 rounded-full bg-slate-100">
      <div
        className={`h-2 rounded-full ${colorClass}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

function PickupIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3 5.75A1.75 1.75 0 0 1 4.75 4h6.38c.6 0 1.16.3 1.48.8l1.02 1.56h1.62c.97 0 1.75.78 1.75 1.75v3.64a1 1 0 0 1-1 1h-.57a2.25 2.25 0 0 1-4.36 0H8.93a2.25 2.25 0 0 1-4.36 0H4a1 1 0 0 1-1-1V5.75Zm2.25 0a.25.25 0 0 0-.25.25v5.25h.57a2.25 2.25 0 0 1 4.36 0h1.14V5.5H5.25Zm8.15 2.11-.83-1.26v4.65h.5a2.25 2.25 0 0 1 4.36 0H17V8.11a.25.25 0 0 0-.25-.25h-3.35ZM7.25 12.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm7.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 2.75a6.25 6.25 0 0 0-6.25 6.25v2.12l-.78 1.57A1.25 1.25 0 0 0 4.09 14.5h11.82a1.25 1.25 0 0 0 1.12-1.81l-.78-1.57V9A6.25 6.25 0 0 0 10 2.75Zm0 14.5a2.24 2.24 0 0 0 2.12-1.5H7.88A2.24 2.24 0 0 0 10 17.25Z"
        fill="currentColor"
      />
    </svg>
  )
}

function RunIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M4 4.75A1.75 1.75 0 0 1 5.75 3h5.69c.46 0 .9.18 1.22.5l2.84 2.84c.32.32.5.76.5 1.22v7.69A1.75 1.75 0 0 1 14.25 17h-8.5A1.75 1.75 0 0 1 4 15.25V4.75Zm7.25-.19V7h2.44L11.25 4.56Zm-2.5 5.19a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Zm0 3a.75.75 0 0 0 0 1.5h2a.75.75 0 0 0 0-1.5h-2Z"
        fill="currentColor"
      />
    </svg>
  )
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3 10a1 1 0 0 1 1-1h2.02l1.15-2.87a.75.75 0 0 1 1.4.08l1.52 5.33 1.2-2.39A.75.75 0 0 1 11.96 9H16a1 1 0 1 1 0 2h-3.42l-1.9 3.79a.75.75 0 0 1-1.4-.12L7.64 8.9l-.44 1.1A1 1 0 0 1 6.27 11H4a1 1 0 0 1-1-1Z"
        fill="currentColor"
      />
    </svg>
  )
}

function VehicleIcon() {
  return <PickupIcon />
}

function AreaIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 2.75c-2.9 0-5.25 2.31-5.25 5.16 0 3.34 4.43 7.88 4.62 8.07a.9.9 0 0 0 1.26 0c.19-.19 4.62-4.73 4.62-8.07 0-2.85-2.35-5.16-5.25-5.16Zm0 7.25A2.09 2.09 0 1 1 10 5.82 2.09 2.09 0 0 1 10 10Z"
        fill="currentColor"
      />
    </svg>
  )
}

function ActivityIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 3a7 7 0 1 0 7 7 7 7 0 0 0-7-7Zm.75 3.25a.75.75 0 0 0-1.5 0v4.1c0 .2.08.4.22.54l2.5 2.5a.75.75 0 1 0 1.06-1.06l-2.28-2.28V6.25Z"
        fill="currentColor"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

function DetailMetric({ label, value, tone = "slate" }) {
  const toneClass = {
    teal: "bg-teal-50 text-teal-700 ring-teal-100",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    slate: "bg-slate-50 text-slate-700 ring-slate-100",
  }

  return (
    <div className={`rounded-2xl p-4 ring-1 ${toneClass[tone] || toneClass.slate}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">{label}</p>
      <p className="mt-2 text-2xl font-semibold leading-none">{value}</p>
    </div>
  )
}

function PreviewBreakdownBar({ segments = [] }) {
  const visibleSegments = segments.filter((segment) => segment.value > 0)
  const total = visibleSegments.reduce((sum, segment) => sum + segment.value, 0)

  if (total === 0) {
    return <div className="h-3 rounded-full bg-slate-100" />
  }

  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
      {visibleSegments.map((segment) => (
        <div
          key={`${segment.label}-${segment.value}`}
          className={segment.colorClass}
          style={{ width: `${(segment.value / total) * 100}%` }}
        />
      ))}
    </div>
  )
}

function InsightPreviewDialog({ preview, onClose }) {
  if (!preview) return null

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/35 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[86vh] w-full max-w-4xl overflow-y-auto rounded-[32px] bg-white p-6 shadow-[0_28px_80px_rgba(15,23,42,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <IconFrame tone={preview.tone}>{preview.icon}</IconFrame>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                {preview.eyebrow}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-900">{preview.title}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                {preview.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
            aria-label={preview.closeLabel}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {preview.metrics.map((metric) => (
            <DetailMetric
              key={`${preview.key}-${metric.label}`}
              label={metric.label}
              value={metric.value}
              tone={metric.tone || preview.tone}
            />
          ))}
        </div>

        {preview.chart ? (
          <div className="mt-6 rounded-[24px] border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">{preview.chart.title}</p>
                {preview.chart.description ? (
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    {preview.chart.description}
                  </p>
                ) : null}
              </div>
              {preview.chart.highlight ? (
                <StatusPill
                  label={preview.chart.highlight.label}
                  tone={preview.chart.highlight.tone || preview.tone}
                />
              ) : null}
            </div>

            <div className="mt-4">
              <PreviewBreakdownBar segments={preview.chart.segments} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {preview.chart.segments.map((segment) => (
                <div
                  key={`${preview.key}-${segment.label}`}
                  className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-100"
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${segment.colorClass}`} />
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                      {segment.label}
                    </p>
                  </div>
                  <p className="mt-2 text-xl font-semibold text-slate-900">
                    {segment.value}
                  </p>
                  {segment.note ? (
                    <p className="mt-1 text-xs text-slate-500">{segment.note}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {preview.items?.length ? (
          <div className="mt-6 rounded-[24px] border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-900">{preview.listTitle}</p>
            <div className="mt-3 space-y-3">
              {preview.items.map((item) => (
                <div
                  key={`${preview.key}-${item.title}-${item.meta || ""}`}
                  className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-100"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                      {item.subtitle ? (
                        <p className="mt-1 text-xs leading-5 text-slate-500">{item.subtitle}</p>
                      ) : null}
                    </div>
                    {item.meta ? (
                      <span className="whitespace-nowrap text-xs font-medium text-slate-400">
                        {item.meta}
                      </span>
                    ) : null}
                  </div>

                  {typeof item.barValue === "number" ? (
                    <div className="mt-3">
                      <MiniBar
                        value={item.barValue}
                        colorClass={item.colorClass || "bg-teal-500"}
                      />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[18px] border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
          >
            {preview.cancelLabel}
          </button>
          <div className="sm:w-56">
            <Button onClick={preview.onContinue} className="rounded-[18px] bg-teal-600 text-white hover:!bg-teal-700">
              {preview.actionLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, language } = usePreferences()
  const [pickupRows, setPickupRows] = useState([])
  const [monitoringPayload, setMonitoringPayload] = useState(null)
  const [optimizationStatus, setOptimizationStatus] = useState(null)
  const [latestRun, setLatestRun] = useState(null)
  const [selectedDashboardDate, setSelectedDashboardDate] = useState(
    searchParams.get("date") || getTodayInJakartaDate()
  )
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [activeInsightPreview, setActiveInsightPreview] = useState(null)
  const [mapMode, setMapMode] = useState("optimization")

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError("")

    try {
      const [pickupResult, statusResult, monitoringResult] = await Promise.all([
        getPickupJobs(),
        getOptimizationStatus(),
        // Every tile below scopes itself to focusServiceDate, so ask the API
        // for that date only instead of pulling every route ever optimized and
        // throwing all but one day away in scopedRoutes.
        getRouteMonitoring(selectedDashboardDate || undefined),
      ])

      setPickupRows(pickupResult || [])
      setOptimizationStatus(statusResult)
      setMonitoringPayload(monitoringResult)
    } catch (err) {
      setError(
        err.message ||
          t("dashboard.load_error", "Failed to load operational dashboard.")
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [selectedDashboardDate, t])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const availableServiceDates = useMemo(() => {
    return [
      ...new Set(
        [
          optimizationStatus?.latest_run?.service_date,
          ...(monitoringPayload?.available_service_dates || []),
          ...pickupRows.map((row) => normalizeDate(row.service_date)),
        ].filter(Boolean)
      ),
    ].sort((left, right) => right.localeCompare(left))
  }, [monitoringPayload?.available_service_dates, optimizationStatus?.latest_run?.service_date, pickupRows])

  useEffect(() => {
    const fallbackDate =
      availableServiceDates[0] ||
      buildFocusServiceDate({
        latestRun,
        monitoringDates: monitoringPayload?.available_service_dates || [],
        pickupRows,
      })

    if (!selectedDashboardDate && fallbackDate) {
      setSelectedDashboardDate(fallbackDate)
    }
  }, [
    availableServiceDates,
    latestRun,
    monitoringPayload?.available_service_dates,
    pickupRows,
    selectedDashboardDate,
  ])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)
    if (selectedDashboardDate) {
      nextParams.set("date", selectedDashboardDate)
    } else {
      nextParams.delete("date")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [searchParams, selectedDashboardDate, setSearchParams])

  useEffect(() => {
    if (!selectedDashboardDate) {
      setLatestRun(null)
      return
    }

    let active = true

    async function loadRunForDate() {
      try {
        const runForDate = await getOptimizationRunByServiceDate(selectedDashboardDate)
        if (!active) return
        setLatestRun(runForDate || null)
      } catch {
        if (!active) return
        setLatestRun(null)
      }
    }

    void loadRunForDate()

    return () => {
      active = false
    }
  }, [selectedDashboardDate])

  const focusServiceDate = useMemo(
    () => selectedDashboardDate || availableServiceDates[0] || getTodayInJakartaDate(),
    [availableServiceDates, selectedDashboardDate]
  )

  const scopedPickupRows = useMemo(() => {
    return pickupRows.filter((row) => normalizeDate(row.service_date) === focusServiceDate)
  }, [focusServiceDate, pickupRows])

  const allRoutes = useMemo(() => monitoringPayload?.routes || [], [monitoringPayload?.routes])

  const scopedRoutes = useMemo(() => {
    return allRoutes.filter((route) => route.service_date === focusServiceDate)
  }, [allRoutes, focusServiceDate])

  const hasDataForSelectedDate = useMemo(
    () =>
      scopedPickupRows.length > 0 ||
      scopedRoutes.length > 0 ||
      Boolean(latestRun?.run_id),
    [latestRun?.run_id, scopedPickupRows.length, scopedRoutes.length]
  )

  const latestRunClusters = useMemo(() => latestRun?.clusters || [], [latestRun])
  const latestRunRoutes = useMemo(() => latestRun?.routes || [], [latestRun])

  const activeVehicleCount = useMemo(
    () =>
      new Set(
        scopedRoutes
          .map((route) => route.vehicle_code)
          .filter((value) => value && value !== "-")
      ).size,
    [scopedRoutes]
  )

  const waitingPickupCount = useMemo(
    () =>
      scopedPickupRows.filter((row) =>
        ["waiting", "processing", "clustered"].includes(row.optimization_status)
      ).length,
    [scopedPickupRows]
  )

  const completedStops = useMemo(
    () => scopedRoutes.reduce((total, route) => total + (route.completed_stops || 0), 0),
    [scopedRoutes]
  )

  const totalStops = useMemo(
    () => scopedRoutes.reduce((total, route) => total + (route.total_stops || 0), 0),
    [scopedRoutes]
  )

  const pendingDriverCount = useMemo(
    () =>
      scopedRoutes.filter(
        (route) => route.route_status === "pending_driver_confirmation"
      ).length,
    [scopedRoutes]
  )

  const unassignedDriverCount = useMemo(
    () =>
      scopedRoutes.filter(
        (route) => !route.driver_code || route.driver_code === "-" || route.driver_name === "-"
      ).length,
    [scopedRoutes]
  )

  const inProgressCount = useMemo(
    () => scopedRoutes.filter((route) => route.route_status === "in_progress").length,
    [scopedRoutes]
  )

  const completedRouteCount = useMemo(
    () => scopedRoutes.filter((route) => route.route_status === "completed").length,
    [scopedRoutes]
  )

  const highPriorityWaitingCount = useMemo(
    () =>
      scopedPickupRows.filter(
        (row) =>
          ["high", "urgent"].includes(row.priority) &&
          ["waiting", "processing"].includes(row.optimization_status)
      ).length,
    [scopedPickupRows]
  )

  const routeCompletionRatio = useMemo(() => {
    if (scopedRoutes.length === 0) return 0
    return Math.round((completedRouteCount / scopedRoutes.length) * 100)
  }, [completedRouteCount, scopedRoutes.length])

  const attentionItems = useMemo(() => {
    const items = []

    if (optimizationStatus?.optimization_running) {
      items.push({
        key: "run",
        tone: "amber",
        title: t("dashboard.attention_running", "Optimization is still running"),
        description: t(
          "dashboard.attention_running_desc",
          "A background run is still processing. Open route optimization to monitor cluster and routing progress."
        ),
        actionLabel: t("dashboard.open_route_optimization", "Open Route Optimization"),
        action: () => navigate("/admin/route"),
      })
    }

    if (pendingDriverCount > 0) {
      items.push({
        key: "pending-driver",
        tone: "amber",
        title: t("dashboard.attention_pending_driver", "{count} routes are waiting for driver confirmation", {
          count: pendingDriverCount,
        }),
        description: t(
          "dashboard.attention_pending_driver_desc",
          "These routes are ready operationally, but still need a driver confirmation before field execution."
        ),
        actionLabel: t("dashboard.open_route_board", "Open Route Board"),
        action: () => navigate("/admin/monitoring"),
      })
    }

    if (unassignedDriverCount > 0) {
      items.push({
        key: "unassigned",
        tone: "sky",
        title: t("dashboard.attention_unassigned", "{count} routes do not have a driver yet", {
          count: unassignedDriverCount,
        }),
        description: t(
          "dashboard.attention_unassigned_desc",
          "Review route detail and assign the best available driver before dispatch."
        ),
        actionLabel: t("dashboard.open_route_board", "Open Route Board"),
        action: () => navigate("/admin/monitoring"),
      })
    }

    if (highPriorityWaitingCount > 0) {
      items.push({
        key: "priority-pickups",
        tone: "rose",
        title: t(
          "dashboard.attention_priority_pickups",
          "{count} high-priority pickups still need handling",
          { count: highPriorityWaitingCount }
        ),
        description: t(
          "dashboard.attention_priority_pickups_desc",
          "Keep these jobs visible so the team can move them into routing without delay."
        ),
        actionLabel: t("dashboard.open_pickup_board", "Open Pickup Board"),
        action: () => navigate("/admin/pickup"),
      })
    }

    return items.slice(0, 3)
  }, [
    highPriorityWaitingCount,
    navigate,
    optimizationStatus?.optimization_running,
    pendingDriverCount,
    t,
    unassignedDriverCount,
  ])

  const routePulse = useMemo(
    () => [...scopedRoutes].sort(compareRouteUrgency).slice(0, 5),
    [scopedRoutes]
  )

  const vehicleLoadRows = useMemo(
    () =>
      [...latestRunClusters]
        .filter((cluster) => cluster.vehicle_code)
        .sort(
          (left, right) =>
            (right.estimated_capacity_usage || 0) - (left.estimated_capacity_usage || 0)
        )
        .slice(0, 5),
    [latestRunClusters]
  )

  const compactVehicleRows = useMemo(() => vehicleLoadRows.slice(0, 3), [vehicleLoadRows])

  const areaDistribution = useMemo(() => {
    const counts = scopedPickupRows.reduce((result, row) => {
      const key = row.service_area || t("dashboard.unassigned_area", "Unassigned")
      result[key] = (result[key] || 0) + 1
      return result
    }, {})

    return Object.entries(counts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5)
  }, [scopedPickupRows, t])

  const recentRouteUpdates = useMemo(
    () =>
      [...scopedRoutes]
        .filter((route) => route.updated_at)
        .sort(
          (left, right) =>
            new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime()
        )
        .slice(0, 5),
    [scopedRoutes]
  )

  const compactRecentUpdates = useMemo(
    () => recentRouteUpdates.slice(0, 3),
    [recentRouteUpdates]
  )

  const latestRunNavigationId =
    latestRun?.run_id || optimizationStatus?.latest_run?.run_id || ""

  function openRouteOptimizationDetail() {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (latestRunNavigationId) params.set("run", latestRunNavigationId)
    navigate(`/admin/route${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openMonitoringBoard({ status = "", query = "", assignment = "" } = {}) {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (status) params.set("status", status)
    if (assignment) params.set("assignment", assignment)
    if (query) params.set("q", query)
    navigate(`/admin/monitoring${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openPickupBoard({ query = "" } = {}) {
    const params = new URLSearchParams()
    if (focusServiceDate) params.set("date", focusServiceDate)
    if (query) params.set("q", query)
    navigate(`/admin/pickup${params.toString() ? `?${params.toString()}` : ""}`)
  }

  function openRouteDetail(route) {
    if (!route?.route_id) return
    navigate(`/admin/route/${route.route_id}?run=${route.run_code || latestRunNavigationId || ""}&focus=map`)
  }

  function openNeedsAttentionDetail() {
    if (pendingDriverCount > 0) {
      openMonitoringBoard({ status: "pending_driver_confirmation" })
      return
    }

    if (unassignedDriverCount > 0) {
      openMonitoringBoard({ assignment: "unassigned" })
      return
    }

    if (highPriorityWaitingCount > 0) {
      openPickupBoard({ query: "urgent" })
      return
    }

    openMonitoringBoard()
  }

  function openInsightPreview(preview) {
    setActiveInsightPreview(preview)
  }

  function buildContinueAction(action) {
    return () => {
      setActiveInsightPreview(null)
      action?.()
    }
  }

  function openNeedsAttentionPreview() {
    openInsightPreview({
      key: "attention",
      tone: attentionItems.length > 0 ? "amber" : "emerald",
      icon: <AlertIcon />,
      eyebrow: t("dashboard.attention", "Needs Attention"),
      title: t("dashboard.attention_preview_title", "Operational blockers"),
      description: t(
        "dashboard.attention_preview_desc",
        "Review the active blockers first so the operations team knows what needs intervention before dispatch."
      ),
      metrics: [
        {
          label: t("dashboard.pending_driver_short", "Pending Driver"),
          value: pendingDriverCount,
          tone: "amber",
        },
        {
          label: t("dashboard.unassigned_short", "Unassigned"),
          value: unassignedDriverCount,
          tone: "sky",
        },
        {
          label: t("dashboard.urgent_short", "Urgent"),
          value: highPriorityWaitingCount,
          tone: "rose",
        },
      ],
      chart: {
        title: t("dashboard.preview_breakdown", "Operational breakdown"),
        description: t(
          "dashboard.attention_chart_desc",
          "See which blocker bucket is currently taking the most operational attention."
        ),
        highlight:
          attentionItems.length > 0
            ? {
                label: t("dashboard.attention", "Needs Attention"),
                tone: "amber",
              }
            : {
                label: t("status.completed", "Completed"),
                tone: "emerald",
              },
        segments: [
          {
            label: t("dashboard.pending_driver_short", "Pending Driver"),
            value: pendingDriverCount,
            colorClass: "bg-amber-400",
          },
          {
            label: t("dashboard.unassigned_short", "Unassigned"),
            value: unassignedDriverCount,
            colorClass: "bg-sky-400",
          },
          {
            label: t("dashboard.urgent_short", "Urgent"),
            value: highPriorityWaitingCount,
            colorClass: "bg-rose-400",
          },
        ],
      },
      listTitle: t("dashboard.attention_list_title", "Current blockers"),
      items:
        attentionItems.length > 0
          ? attentionItems.map((item) => ({
              title: item.title,
              subtitle: item.description,
            }))
          : [
              {
                title: t("dashboard.no_attention", "No urgent blockers detected right now. The current board looks operationally healthy."),
                subtitle: formatDateOnly(focusServiceDate, language),
              },
            ],
      actionLabel: t("dashboard.open_route_board", "Open Route Board"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(openNeedsAttentionDetail),
    })
  }

  function openRunSnapshotPreview() {
    openInsightPreview({
      key: "snapshot",
      tone: "sky",
      icon: <RunIcon />,
      eyebrow: t("dashboard.snapshot_title", "Run Snapshot"),
      title: latestRun?.run_code || t("dashboard.no_latest_run_short", "No run yet"),
      description: t(
        "dashboard.snapshot_preview_desc",
        "Open the latest optimization workspace to review cluster output, route generation, and dispatch readiness for the selected date."
      ),
      metrics: [
        {
          label: t("dashboard.total_jobs", "Total Jobs"),
          value: latestRun?.total_jobs || 0,
          tone: "sky",
        },
        {
          label: t("dashboard.total_clusters", "Total Clusters"),
          value: latestRun?.total_clusters || 0,
          tone: "teal",
        },
        {
          label: t("dashboard.total_routes", "Total Routes"),
          value: latestRun?.total_routes || 0,
          tone: "emerald",
        },
      ],
      listTitle: t("dashboard.run_context", "Run context"),
      items: [
        {
          title: formatDateOnly(focusServiceDate, language),
          subtitle: t("dashboard.service_date", "Service Date"),
        },
        {
          title: t(
            `status.${latestRun?.status || "idle"}`,
            latestRun?.status || "-"
          ),
          subtitle: t("dashboard.latest_run", "Latest Run"),
        },
      ],
      actionLabel: t("dashboard.open_route_optimization", "Open Route Optimization"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(openRouteOptimizationDetail),
    })
  }

  function openRoutePulsePreview() {
    openInsightPreview({
      key: "pulse",
      tone: "teal",
      icon: <PulseIcon />,
      eyebrow: t("dashboard.route_pulse", "Route Pulse"),
      title: t("dashboard.route_pulse_preview_title", "Live route progress"),
      description: t(
        "dashboard.route_pulse_preview_desc",
        "Open the route monitoring board to follow active routes, completion progress, and the next route that needs review."
      ),
      metrics: [
        { label: t("dashboard.live_short", "Live"), value: inProgressCount, tone: "teal" },
        { label: t("dashboard.done_short", "Done"), value: completedRouteCount, tone: "emerald" },
        { label: t("dashboard.total_short", "Total"), value: scopedRoutes.length, tone: "slate" },
      ],
      chart: {
        title: t("dashboard.preview_breakdown", "Operational breakdown"),
        description: t(
          "dashboard.route_chart_desc",
          "Track live execution, completed routes, and the routes that are still waiting for progress."
        ),
        highlight: {
          label: `${routeCompletionRatio}% ${t("dashboard.done_short", "Done")}`,
          tone: "teal",
        },
        segments: [
          {
            label: t("dashboard.live_short", "Live"),
            value: inProgressCount,
            colorClass: "bg-teal-500",
          },
          {
            label: t("dashboard.done_short", "Done"),
            value: completedRouteCount,
            colorClass: "bg-emerald-400",
          },
          {
            label: t("dashboard.remaining_short", "Remaining"),
            value: Math.max(scopedRoutes.length - inProgressCount - completedRouteCount, 0),
            colorClass: "bg-slate-300",
          },
        ],
      },
      listTitle: t("dashboard.route_preview_list", "Top route focus"),
      items: routePulse.slice(0, 3).map((route) => ({
        title: route.route_code,
        subtitle: route.vehicle_code || "-",
        meta: route.updated_at
          ? new Date(route.updated_at).toLocaleTimeString(language === "id" ? "id-ID" : "en-US", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "",
      })),
      actionLabel: t("dashboard.open_route_board", "Open Route Board"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(() =>
        openMonitoringBoard({ status: inProgressCount > 0 ? "in_progress" : "" })
      ),
    })
  }

  function openVehicleUtilizationPreview() {
    openInsightPreview({
      key: "vehicle",
      tone: "emerald",
      icon: <VehicleIcon />,
      eyebrow: t("dashboard.vehicle_load", "Vehicle Utilization"),
      title: t("dashboard.vehicle_preview_title", "Vehicle load overview"),
      description: t(
        "dashboard.vehicle_preview_desc",
        "Open route optimization to review capacity balance, cluster assignment, and the vehicles carrying the highest estimated load."
      ),
      metrics: [
        { label: t("dashboard.kpi_active_vehicles", "Active Vehicles"), value: activeVehicleCount, tone: "emerald" },
        { label: t("dashboard.total_clusters", "Total Clusters"), value: latestRunClusters.length, tone: "sky" },
        { label: t("dashboard.total_routes", "Total Routes"), value: latestRunRoutes.length, tone: "teal" },
      ],
      chart: {
        title: t("dashboard.preview_breakdown", "Load spread"),
        description: t(
          "dashboard.vehicle_chart_desc",
          "Use the highest estimated capacity rows as a quick balance check before dispatch or rerun."
        ),
        highlight: compactVehicleRows[0]
          ? {
              label: `${Math.round(compactVehicleRows[0].estimated_capacity_usage || 0)}% ${compactVehicleRows[0].vehicle_code}`,
              tone: "emerald",
            }
          : null,
        segments: compactVehicleRows.map((cluster, index) => ({
          label: cluster.vehicle_code,
          value: Math.max(Math.round(cluster.estimated_capacity_usage || 0), 0),
          colorClass:
            index === 0 ? "bg-teal-500" : index === 1 ? "bg-emerald-400" : "bg-sky-400",
        })),
      },
      listTitle: t("dashboard.vehicle_preview_list", "Highest load vehicles"),
      items: compactVehicleRows.map((cluster) => ({
        title: cluster.vehicle_code,
        subtitle: cluster.cluster_code || cluster.area_label || "-",
        meta: `${Math.round(cluster.estimated_capacity_usage || 0)}%`,
        barValue: Math.round(cluster.estimated_capacity_usage || 0),
        colorClass: "bg-teal-500",
      })),
      actionLabel: t("dashboard.open_route_optimization", "Open Route Optimization"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(openRouteOptimizationDetail),
    })
  }

  function openAreaMixPreview() {
    openInsightPreview({
      key: "area",
      tone: "rose",
      icon: <AreaIcon />,
      eyebrow: t("dashboard.area_mix", "Area Mix"),
      title: t("dashboard.area_preview_title", "Pickup concentration"),
      description: t(
        "dashboard.area_preview_desc",
        "Open the pickup board to review service areas with the highest activity and narrow the table to the busiest pickup concentration."
      ),
      metrics: [
        { label: t("dashboard.top_area", "Top Area"), value: areaDistribution[0]?.[0] || "-", tone: "rose" },
        { label: t("dashboard.total_jobs", "Total Jobs"), value: scopedPickupRows.length, tone: "teal" },
        { label: t("dashboard.area_count", "Areas"), value: areaDistribution.length, tone: "amber" },
      ],
      chart: {
        title: t("dashboard.preview_breakdown", "Area share"),
        description: t(
          "dashboard.area_chart_desc",
          "See which service area is carrying the heaviest pickup concentration for the selected date."
        ),
        highlight: areaDistribution[0]
          ? {
              label: `${areaDistribution[0][0]} · ${areaDistribution[0][1]}`,
              tone: "rose",
            }
          : null,
        segments: areaDistribution.slice(0, 3).map(([area, total], index) => ({
          label: area,
          value: total,
          colorClass:
            index === 0 ? "bg-rose-500" : index === 1 ? "bg-amber-400" : "bg-sky-400",
        })),
      },
      listTitle: t("dashboard.area_preview_list", "Most active areas"),
      items: areaDistribution.slice(0, 3).map(([area, total]) => ({
        title: area,
        subtitle: formatDateOnly(focusServiceDate, language),
        meta: String(total),
        barValue:
          areaDistribution[0]?.[1] ? Math.round((total / areaDistribution[0][1]) * 100) : 0,
        colorClass:
          area === areaDistribution[0]?.[0]
            ? "bg-rose-500"
            : area === areaDistribution[1]?.[0]
              ? "bg-amber-400"
              : "bg-sky-400",
      })),
      actionLabel: t("dashboard.open_pickup_board", "Open Pickup Board"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(() =>
        openPickupBoard({ query: areaDistribution[0]?.[0] || "" })
      ),
    })
  }

  function openRecentUpdatesPreview() {
    openInsightPreview({
      key: "recent",
      tone: "slate",
      icon: <ActivityIcon />,
      eyebrow: t("dashboard.recent_updates", "Recent Route Updates"),
      title: t("dashboard.recent_preview_title", "Latest route activity"),
      description: t(
        "dashboard.recent_preview_desc",
        "Open the monitoring board to review the most recently updated routes and continue from the freshest operational state."
      ),
      metrics: [
        { label: t("dashboard.total_routes", "Total Routes"), value: scopedRoutes.length, tone: "slate" },
        { label: t("dashboard.live_short", "Live"), value: inProgressCount, tone: "teal" },
        { label: t("dashboard.done_short", "Done"), value: completedRouteCount, tone: "emerald" },
      ],
      chart: {
        title: t("dashboard.preview_breakdown", "Update cadence"),
        description: t(
          "dashboard.recent_chart_desc",
          "Use the recent activity list to jump into the freshest routes before scanning the full board."
        ),
        highlight: compactRecentUpdates[0]
          ? {
              label: compactRecentUpdates[0].route_code,
              tone: "slate",
            }
          : null,
        segments: [
          {
            label: t("dashboard.live_short", "Live"),
            value: inProgressCount,
            colorClass: "bg-teal-500",
          },
          {
            label: t("dashboard.done_short", "Done"),
            value: completedRouteCount,
            colorClass: "bg-emerald-400",
          },
          {
            label: t("dashboard.updated_short", "Updated"),
            value: compactRecentUpdates.length,
            colorClass: "bg-slate-400",
          },
        ],
      },
      listTitle: t("dashboard.recent_preview_list", "Recent route updates"),
      items: compactRecentUpdates.map((route) => ({
        title: route.route_code,
        subtitle: route.vehicle_code || "-",
        meta: route.updated_at
          ? new Date(route.updated_at).toLocaleTimeString(language === "id" ? "id-ID" : "en-US", {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "",
      })),
      actionLabel: t("dashboard.open_route_board", "Open Route Board"),
      cancelLabel: t("admin.cancel", "Cancel"),
      closeLabel: t("pickup.close_alert", "Close alert"),
      onContinue: buildContinueAction(() => openMonitoringBoard()),
    })
  }

  const pickupBoardRows = useMemo(
    () =>
      [...scopedPickupRows]
        .sort((left, right) => {
          const optimizationGap = String(left.optimization_status || "").localeCompare(
            String(right.optimization_status || "")
          )
          if (optimizationGap !== 0) {
            const leftRank = ["waiting", "processing", "clustered"].includes(left.optimization_status)
              ? 0
              : 1
            const rightRank = ["waiting", "processing", "clustered"].includes(right.optimization_status)
              ? 0
              : 1
            if (leftRank !== rightRank) {
              return leftRank - rightRank
            }
          }
          return compareByPriority(left, right)
        })
        .slice(0, 12),
    [scopedPickupRows]
  )

  const liveRouteMarkersCount = useMemo(
    () =>
      scopedRoutes.filter(
        (route) =>
          route.latest_location?.latitude != null && route.latest_location?.longitude != null
      ).length,
    [scopedRoutes]
  )

  const mapSummaryCards = useMemo(() => {
    if (mapMode === "activity") {
      return [
        {
          label: t("dashboard.live_short", "Live"),
          value: inProgressCount,
        },
        {
          label: t("dashboard.updated_short", "Updated"),
          value: liveRouteMarkersCount,
        },
        {
          label: t("dashboard.done_short", "Done"),
          value: completedRouteCount,
        },
      ]
    }

    return [
      {
        label: t("dashboard.total_clusters", "Total Clusters"),
        value: latestRunClusters.length,
      },
      {
        label: t("dashboard.kpi_pickups", "Pickup Jobs Today"),
        value: scopedPickupRows.length,
      },
      {
        label: t("dashboard.kpi_active_vehicles", "Active Vehicles"),
        value: activeVehicleCount,
      },
    ]
  }, [
    activeVehicleCount,
    completedRouteCount,
    inProgressCount,
    latestRunClusters.length,
    liveRouteMarkersCount,
    mapMode,
    scopedPickupRows.length,
    t,
  ])

  const kpiCards = useMemo(
    () => [
      {
        label: t("dashboard.kpi_pickups", "Pickup Jobs Today"),
        value: scopedPickupRows.length,
        hint: t("dashboard.service_date", "Service Date"),
        accent: "teal",
        icon: <PickupIcon />,
      },
      {
        label: t("dashboard.kpi_need_routing", "Need Routing"),
        value: waitingPickupCount,
        hint: t("status.waiting", "waiting"),
        accent: "amber",
        icon: <AlertIcon />,
      },
      {
        label: t("dashboard.kpi_generated_routes", "Generated Routes"),
        value: latestRun ? latestRun.total_routes ?? latestRunRoutes.length : scopedRoutes.length,
        hint: t("dashboard.latest_run", "Latest Run"),
        accent: "sky",
        icon: <RunIcon />,
      },
      {
        label: t("dashboard.kpi_active_vehicles", "Active Vehicles"),
        value: activeVehicleCount,
        hint: t("route_detail.vehicle", "Vehicle"),
        accent: "emerald",
        icon: <VehicleIcon />,
      },
      {
        label: t("dashboard.kpi_completed_stops", "Completed Stops"),
        value: completedStops,
        hint: t("dashboard.kpi_completed_stops_hint", "{completed} of {total} stops are already closed.", {
          completed: completedStops,
          total: totalStops,
        }),
        accent: "slate",
        icon: <PulseIcon />,
      },
    ],
    [
      activeVehicleCount,
      completedStops,
      latestRunRoutes.length,
      latestRun,
      scopedPickupRows.length,
      scopedRoutes.length,
      t,
      totalStops,
      waitingPickupCount,
    ]
  )

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.16),_transparent_34%),linear-gradient(135deg,_#ffffff,_#f8fbfb)] p-6 shadow-[0_22px_60px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(45,212,191,0.16),_transparent_34%),linear-gradient(135deg,_#111c2b,_#0f172a)] dark:ring-white/10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill
                  label={
                    optimizationStatus?.optimization_running
                      ? t("dashboard.status_chip_live", "Live operations")
                      : t("dashboard.status_chip_idle", "Operational snapshot")
                  }
                  tone={optimizationStatus?.optimization_running ? "teal" : "slate"}
                />
                <StatusPill
                  label={formatDateOnly(focusServiceDate, language)}
                  tone="sky"
                />
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white lg:text-4xl">
                {t("dashboard.title", "Operations Dashboard")}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="min-w-[190px]">
                <span className="sr-only">{t("dashboard.service_date", "Service Date")}</span>
                <DatePicker
                  value={selectedDashboardDate}
                  onChange={(event) => setSelectedDashboardDate(event.target.value)}
                  className="h-11 w-full rounded-2xl px-4 text-sm font-medium"
                />
              </label>
              <IconButton onClick={() => loadDashboard({ silent: true })} tone="secondary">
                {refreshing
                  ? t("dashboard.refreshing", "Refreshing...")
                  : t("dashboard.refresh", "Refresh Dashboard")}
              </IconButton>
              <IconButton onClick={openRouteOptimizationDetail}>
                {t("dashboard.open_route_optimization", "Open Route Optimization")}
              </IconButton>
            </div>
          </div>
        </section>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadDashboard()}
          onClose={() => setError("")}
        />

        {!loading && !hasDataForSelectedDate ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-700 dark:border-amber-300/75 dark:border-l-4 dark:bg-slate-950 dark:text-amber-100 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-semibold">
                {t(
                  "dashboard.no_data_for_date",
                  "No operational data is available for the selected date."
                )}
              </p>
              <p className="mt-1 text-xs leading-5 text-amber-700/90 dark:text-amber-100/80">
                {t(
                  "dashboard.no_data_for_date_desc",
                  "Try another service date or refresh after jobs and routes have been generated for this day."
                )}
              </p>
            </div>
            {availableServiceDates[0] ? (
              <button
                type="button"
                onClick={() => setSelectedDashboardDate(availableServiceDates[0])}
                className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-700 transition hover:bg-amber-100 dark:border-amber-300/40 dark:bg-white/5 dark:text-amber-100 dark:hover:bg-amber-300/10"
              >
                {t("dashboard.use_latest_date", "Use latest available date")}
              </button>
            ) : null}
          </div>
        ) : null}

        <InsightPreviewDialog
          preview={activeInsightPreview}
          onClose={() => setActiveInsightPreview(null)}
        />

        {loading ? (
          <div className="rounded-2xl border border-sky-400 bg-sky-50 px-4 py-3 text-sm text-sky-700 dark:border-sky-300/75 dark:border-l-4 dark:bg-slate-950 dark:text-sky-100">
            {t("dashboard.loading", "Loading dashboard data...")}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {kpiCards.map((card) => (
            <StatCard
              key={card.label}
              label={card.label}
              value={card.value}
              hint={card.hint}
              accent={card.accent}
              icon={card.icon}
            />
          ))}
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <InsightCard
            title={t("dashboard.attention", "Needs Attention")}
            icon={<AlertIcon />}
            tone={attentionItems.length > 0 ? "amber" : "emerald"}
            action={openNeedsAttentionPreview}
          >
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold leading-none text-slate-900 dark:text-white">
                  {pendingDriverCount + unassignedDriverCount + highPriorityWaitingCount}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {attentionItems.length > 0
                    ? t("dashboard.attention", "Needs Attention")
                    : t("status.completed", "Completed")}
                </p>
              </div>
              <div className="space-y-2 text-right text-xs">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openMonitoringBoard({ status: "pending_driver_confirmation" })
                  }}
                  className="block text-amber-600 transition hover:text-amber-700"
                >
                  {pendingDriverCount} drv
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openMonitoringBoard({ assignment: "unassigned" })
                  }}
                  className="block text-sky-600 transition hover:text-sky-700"
                >
                  {unassignedDriverCount} assign
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openPickupBoard({ query: "urgent" })
                  }}
                  className="block text-rose-600 transition hover:text-rose-700"
                >
                  {highPriorityWaitingCount} urgent
                </button>
              </div>
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.snapshot_title", "Run Snapshot")}
            icon={<RunIcon />}
            tone="sky"
            action={openRunSnapshotPreview}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {latestRun?.run_code || "-"}
                </p>
                {latestRun?.status ? (
                  <RunStatusBadge value={latestRun.status} t={t} />
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-slate-50 px-2 py-2 dark:bg-white/6">
                  <p className="text-[11px] text-slate-400">J</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {latestRun?.total_jobs || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-2 py-2 dark:bg-white/6">
                  <p className="text-[11px] text-slate-400">C</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {latestRun?.total_clusters || 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-2 py-2 dark:bg-white/6">
                  <p className="text-[11px] text-slate-400">R</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {latestRun?.total_routes || 0}
                  </p>
                </div>
              </div>
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.route_pulse", "Route Pulse")}
            icon={<PulseIcon />}
            tone="teal"
            action={openRoutePulsePreview}
          >
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div
                  className="grid h-16 w-16 place-items-center rounded-full text-sm font-semibold text-slate-900 dark:text-white"
                  style={{
                    background: `conic-gradient(#14b8a6 0 ${routeCompletionRatio}%, #e2e8f0 ${routeCompletionRatio}% 100%)`,
                  }}
                >
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-white dark:bg-slate-950">
                    {routeCompletionRatio}%
                  </div>
                </div>
                <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <p><span className="font-semibold text-slate-900 dark:text-white">{inProgressCount}</span> live</p>
                  <p><span className="font-semibold text-slate-900 dark:text-white">{completedRouteCount}</span> done</p>
                  <p><span className="font-semibold text-slate-900 dark:text-white">{scopedRoutes.length}</span> total</p>
                </div>
              </div>
              {routePulse[0] ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    openRouteDetail(routePulse[0])
                  }}
                  className="w-full rounded-2xl bg-slate-50 px-3 py-2 text-left transition hover:bg-slate-100 dark:bg-white/6 dark:hover:bg-white/10"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{routePulse[0].route_code}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{routePulse[0].vehicle_code}</p>
                </button>
              ) : null}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.vehicle_load", "Vehicle Utilization")}
            icon={<VehicleIcon />}
            tone="emerald"
            action={openVehicleUtilizationPreview}
          >
            <div className="space-y-3">
              {compactVehicleRows.length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                compactVehicleRows.map((cluster) => (
                  <button
                    key={cluster.cluster_id}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      const relatedRoute = latestRunRoutes.find(
                        (route) => route.vehicle_code === cluster.vehicle_code
                      )
                      if (relatedRoute) {
                        openRouteDetail(relatedRoute)
                        return
                      }
                      openRouteOptimizationDetail()
                    }}
                    className="block w-full text-left"
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{cluster.vehicle_code}</span>
                      <span className="text-slate-500">
                        {Math.round(cluster.estimated_capacity_usage || 0)}%
                      </span>
                    </div>
                    <MiniBar
                      value={Math.round(cluster.estimated_capacity_usage || 0)}
                      colorClass="bg-teal-500"
                    />
                  </button>
                ))
              )}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.area_mix", "Area Mix")}
            icon={<AreaIcon />}
            tone="rose"
            action={openAreaMixPreview}
          >
            <div className="space-y-3">
              {areaDistribution.slice(0, 3).length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                areaDistribution.slice(0, 3).map(([area, total], index) => (
                  <button
                    key={area}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      openPickupBoard({ query: area })
                    }}
                    className="block w-full text-left"
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-medium text-slate-700">{area}</span>
                      <span className="font-semibold text-slate-900">{total}</span>
                    </div>
                    <MiniBar
                      value={
                        areaDistribution[0]?.[1]
                          ? Math.round((total / areaDistribution[0][1]) * 100)
                          : 0
                      }
                      colorClass={index === 0 ? "bg-rose-500" : index === 1 ? "bg-amber-400" : "bg-sky-400"}
                    />
                  </button>
                ))
              )}
            </div>
          </InsightCard>

          <InsightCard
            title={t("dashboard.recent_updates", "Recent Route Updates")}
            icon={<ActivityIcon />}
            tone="slate"
            action={openRecentUpdatesPreview}
          >
            <div className="space-y-3">
              {compactRecentUpdates.length === 0 ? (
                <p className="text-xs text-slate-400">-</p>
              ) : (
                compactRecentUpdates.map((route) => (
                  <button
                    key={route.route_id}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      openRouteDetail(route)
                    }}
                    className="flex w-full items-center justify-between gap-3 text-left text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{route.route_code}</p>
                      <p className="truncate text-slate-500">{route.vehicle_code}</p>
                    </div>
                    <span className="whitespace-nowrap text-slate-400">
                      {new Date(route.updated_at).toLocaleTimeString(
                        language === "id" ? "id-ID" : "en-US",
                        { hour: "2-digit", minute: "2-digit" }
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </InsightCard>
        </section>

        <section className="rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <IconFrame tone="teal">
                  <AreaIcon />
                </IconFrame>
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    {mapMode === "activity"
                      ? t("dashboard.map_mode_activity", "Route Execution History")
                      : t("dashboard.map_mode_optimization", "Optimization Runs")}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {mapMode === "activity"
                      ? t(
                          "dashboard.map_mode_activity_desc",
                          "Watch active route signals, recent location updates, and execution status on one live map."
                        )
                      : t(
                          "dashboard.map_mode_optimization_desc",
                          "Review cluster spread, pickup coverage, and depot context from the latest optimization result."
                        )}
                  </p>
                </div>
              </div>

              <div className="rounded-[22px] bg-slate-100 p-1">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setMapMode("optimization")}
                    className={`rounded-[18px] px-4 py-2.5 text-sm font-semibold transition ${
                      mapMode === "optimization"
                        ? "bg-teal-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {t("dashboard.map_mode_optimization", "Optimization Runs")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode("activity")}
                    className={`rounded-[18px] px-4 py-2.5 text-sm font-semibold transition ${
                      mapMode === "activity"
                        ? "bg-teal-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {t("dashboard.map_mode_activity", "Route Execution History")}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {mapSummaryCards.map((item) => (
                <div key={item.label} className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {item.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-slate-900">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <IconButton onClick={() => navigate("/admin/monitoring")} tone="secondary">
                {t("dashboard.open_route_board", "Open Route Board")}
              </IconButton>
              <IconButton onClick={() => openPickupBoard()} tone="secondary">
                {t("dashboard.open_pickup_board", "Open Pickup Board")}
              </IconButton>
              {mapMode === "optimization" ? (
                <IconButton onClick={openRouteOptimizationDetail} tone="secondary">
                  {t("dashboard.open_route_optimization", "Open Route Optimization")}
                </IconButton>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
            <ClusterOverviewMap
              jobs={scopedPickupRows}
              run={latestRun}
              routes={scopedRoutes}
              mode={mapMode === "activity" ? "activity" : "coverage"}
              heightClass="h-[380px] w-full lg:h-[500px]"
            />
          </div>
        </section>

        <section className="rounded-[30px] border border-slate-200/80 bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <IconFrame tone="sky">
                <PickupIcon />
              </IconFrame>
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  {t("dashboard.pickup_board_title", "Pickup Action Board")}
                </h2>
                <p className="text-sm text-slate-500">
                  {t(
                    "dashboard.pickup_queue_desc",
                    "Keep the queue compact: review the next pickup jobs that still need routing attention, then scroll for more."
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StatusPill
                label={t("dashboard.pickup_queue_count", "{count} rows in focus", {
                  count: pickupBoardRows.length,
                })}
                tone="sky"
              />
              <IconButton onClick={() => openPickupBoard()} tone="secondary">
                {t("dashboard.open_pickup_board", "Open Pickup Board")}
              </IconButton>
            </div>
          </div>

          {pickupBoardRows.length === 0 ? (
            <div className="rounded-[24px] border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
              {t("dashboard.pickup_empty", "No pickup rows are available for the selected dashboard scope.")}
            </div>
          ) : (
            <div className="max-h-[430px] space-y-3 overflow-y-auto pr-1">
              {pickupBoardRows.map((row) => (
                <button
                  key={row.job_code}
                  type="button"
                  onClick={() => openPickupBoard({ query: row.job_code })}
                  className="w-full rounded-[24px] border border-slate-200 bg-white px-4 py-4 text-left transition hover:border-teal-200 hover:bg-teal-50/40"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{row.job_code}</p>
                        <StatusPill
                          label={t(`status.${row.optimization_status}`, row.optimization_status || "-")}
                          tone={
                            row.optimization_status === "waiting"
                              ? "amber"
                              : row.optimization_status === "processing"
                                ? "sky"
                                : row.optimization_status === "optimized"
                                  ? "emerald"
                                  : "slate"
                          }
                        />
                        <StatusPill
                          label={t(`priority.${row.priority}`, row.priority || "-")}
                          tone={
                            row.priority === "urgent"
                              ? "rose"
                              : row.priority === "high"
                                ? "amber"
                                : row.priority === "normal"
                                  ? "teal"
                                  : "slate"
                          }
                        />
                      </div>
                      <p className="mt-2 truncate text-sm font-medium text-slate-800">
                        {row.node_name || row.node_code || "-"}
                      </p>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {row.location || row.service_area || "-"}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-left lg:min-w-[280px] lg:text-right">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          {t("route_opt.area", "Area")}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {row.service_area || "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          {t("pickup.column_bags", "Bags")}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {row.estimated_bag_count || 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          {t("pickup.service_date", "Service Date")}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {formatDateOnly(normalizeDate(row.service_date), language)}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  )
}

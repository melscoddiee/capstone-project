import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import Input from "../../components/ui/Input"
import { usePreferences } from "../../hooks/usePreferences"
import { getRouteIssues } from "../../lib/routeApi"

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
      {t(`issue.severity_${value}`, value || "-")}
    </span>
  )
}

function issueTypeLabel(issueType, t) {
  const keys = {
    driver_emergency_stop: "issue.type_driver_emergency_stop",
    driver_rejected_route: "issue.type_driver_rejected_route",
    driver_cannot_continue: "issue.type_driver_cannot_continue",
    driver_unavailable: "driver.issue_unavailable",
    vehicle_problem: "driver.issue_vehicle",
    accident: "driver.issue_accident",
    medical_emergency: "driver.issue_medical",
    other: "driver.issue_other",
  }

  return t(keys[issueType] || "issue.type_unknown", issueType?.replaceAll("_", " ") || "-")
}

function EvidenceInlineGallery({ images = [] }) {
  if (!images.length) {
    return <p className="mt-2 text-xs text-slate-400">No photo evidence</p>
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {images.map((imageUrl, index) => (
        <a
          key={`${imageUrl}-${index}`}
          href={imageUrl}
          target="_blank"
          rel="noreferrer"
          className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition hover:border-teal-300"
        >
          <img src={imageUrl} alt={`Issue evidence ${index + 1}`} className="h-16 w-16 object-cover" />
        </a>
      ))}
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
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || "")
  const [searchText, setSearchText] = useState("")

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

  const issues = useMemo(() => payload?.issues || [], [payload?.issues])
  const filteredIssues = useMemo(() => {
    const query = searchText.trim().toLowerCase()
    if (!query) return issues

    return issues.filter((issue) =>
      [
        issue.route_code,
        issue.driver_code,
        issue.driver_name,
        issue.vehicle_code,
        issue.cluster_code,
        issue.area_label,
        issue.issue_type,
        issue.severity,
        issue.note,
        issue.reported_by,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    )
  }, [issues, searchText])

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
                <select
                  value={selectedServiceDate}
                  onChange={(event) => setSelectedServiceDate(event.target.value)}
                  className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="">{t("monitoring.all_dates", "All Available Dates")}</option>
                  {(payload?.available_service_dates || []).map((serviceDate) => (
                    <option key={serviceDate} value={serviceDate}>
                      {serviceDate}
                    </option>
                  ))}
                </select>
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
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {t("issue.loading", "Loading issue summary...")}
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label={t("issue.total_issues", "Total Issues")}
            value={payload?.summary?.total_issues ?? 0}
            hint={t("issue.total_issues_hint", "All driver-reported route issues for the selected filter.")}
          />
          <SummaryCard
            label={t("issue.high_severity", "High Severity")}
            value={payload?.summary?.high_severity ?? 0}
            hint={t("issue.high_severity_hint", "Issues that need fast operational attention.")}
            tone="rose"
          />
          <SummaryCard
            label={t("issue.emergency_stops", "Emergency Stops")}
            value={payload?.summary?.emergency_stops ?? 0}
            hint={t("issue.emergency_stops_hint", "Routes interrupted after the driver started execution.")}
            tone="amber"
          />
          <SummaryCard
            label={t("issue.route_rejections", "Route Rejections")}
            value={payload?.summary?.route_rejections ?? 0}
            hint={t("issue.route_rejections_hint", "Assignments rejected before route execution.")}
            tone="teal"
          />
        </section>

        <section className="rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {t("issue.board_title", "Issue Board")}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {t("issue.board_desc", "Use this board to triage route issues before reassignment or follow-up.")}
              </p>
            </div>
            <div className="w-full xl:max-w-sm">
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
          </div>

          <div className="mt-5 overflow-hidden rounded-[24px] border border-slate-200">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t("monitoring.col_route", "Route")}</th>
                    <th className="px-4 py-3 font-medium">{t("monitoring.col_driver", "Driver")}</th>
                    <th className="px-4 py-3 font-medium">{t("issue.issue", "Issue")}</th>
                    <th className="px-4 py-3 font-medium">{t("issue.note", "Note")}</th>
                    <th className="px-4 py-3 font-medium">{t("issue.reported_at", "Reported At")}</th>
                    <th className="px-4 py-3 font-medium">{t("common.actions", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredIssues.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        {t("issue.empty", "No route issues match the selected filters.")}
                      </td>
                    </tr>
                  ) : (
                    filteredIssues.map((issue) => (
                      <tr key={issue.issue_id} className="bg-white transition hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{issue.route_code}</p>
                          <p className="text-xs text-slate-500">{issue.service_date} · {issue.cluster_code} · {issue.area_label}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{issue.driver_name}</p>
                          <p className="text-xs text-slate-500">{issue.driver_code} · {issue.vehicle_code}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{issueTypeLabel(issue.issue_type, t)}</p>
                          <div className="mt-2">
                            <SeverityBadge value={issue.severity} t={t} />
                          </div>
                        </td>
                        <td className="max-w-md px-4 py-3 text-slate-600">
                          <p className="line-clamp-3 leading-6">{issue.note}</p>
                          <p className="mt-1 text-xs text-slate-400">{t("issue.reported_by", "Reported by")}: {issue.reported_by}</p>
                          <EvidenceInlineGallery images={issue.evidence_photo_urls || []} />
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatDateTime(issue.reported_at, language)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/route/${issue.route_id}?run=${issue.run_code}&focus=map`)}
                            className="rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                          >
                            {t("monitoring.view_detail", "View Detail")}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

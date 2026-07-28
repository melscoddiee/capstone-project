import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { getVendorDashboardSummary, getVendorEvaluationRanking, listVendorsPage } from "../../lib/vendorsApi"

const CATEGORY_STYLES = {
  Good: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  Average: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
  Poor: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
  "Not Evaluated": "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
}

const STATUS_STYLES = {
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  pending: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
  ready: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  incomplete: "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  missing: "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  review: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
  selection: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-400/10 dark:text-sky-100 dark:ring-sky-300/30",
}

const CATEGORY_CHART_COLORS = {
  Good: { hex: "#10b981", bg: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-300" },
  Average: { hex: "#f59e0b", bg: "bg-amber-500", text: "text-amber-700 dark:text-amber-300" },
  Poor: { hex: "#f43f5e", bg: "bg-rose-500", text: "text-rose-700 dark:text-rose-300" },
  "Not Evaluated": { hex: "#94a3b8", bg: "bg-slate-400", text: "text-slate-600 dark:text-slate-400" },
}

const DECISION_STYLES = {
  teal: "bg-teal-50 text-teal-700 ring-teal-100 dark:bg-teal-400/10 dark:text-teal-100 dark:ring-teal-300/30",
  amber: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  rose: "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
}

function formatDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function getVendorName(vendor) {
  return vendor?.company_name || vendor?.name || "Unnamed Vendor"
}

function normalizeCategory(value) {
  return value && ["Good", "Average", "Poor"].includes(value) ? value : "Not Evaluated"
}

function normalizeDocumentStatus(status) {
  if (status === "approved") {
    return "verified"
  }

  return status || "missing"
}

function getEvaluationStage(vendor) {
  if (vendor.in_evaluation_stage) {
    return "ready"
  }

  if (vendor.status !== "approved" || !vendor.ready_for_evaluation) {
    return "review"
  }

  return "selection"
}

function Badge({ value, type = "category" }) {
  const normalized = type === "status" ? String(value || "pending") : normalizeCategory(value)
  const styles = type === "status" ? STATUS_STYLES : CATEGORY_STYLES

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[normalized] || "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"}`}>
      {normalized}
    </span>
  )
}

function getDecisionCue(row) {
  if (row.documentStatus === "rejected") {
    return {
      tone: "rose",
      label: "Fix document",
      detail: "Rejected file blocks approval",
    }
  }

  if (["missing", "pending"].includes(row.documentStatus)) {
    return {
      tone: "amber",
      label: row.documentStatus === "missing" ? "Upload needed" : "Verify document",
      detail: "Complete document review first",
    }
  }

  if (row.evaluationStage === "review") {
    return {
      tone: "amber",
      label: "Vendor review",
      detail: "Complete Stage 1 approval and readiness checks",
    }
  }

  if (row.evaluationStage === "selection") {
    return {
      tone: "teal",
      label: "Selection review",
      detail: "Complete Stage 2 selection before KPI evaluation",
    }
  }

  if (row.readyForEvaluation && row.mlPrediction === "Not Evaluated") {
    return {
      tone: "teal",
      label: "Evaluate",
      detail: "Ready for first KPI review",
    }
  }

  const daysSinceLastEvaluation = getDaysSince(row.lastEvaluationDate)
  if (row.readyForEvaluation && daysSinceLastEvaluation !== null && daysSinceLastEvaluation >= 30) {
    return {
      tone: "amber",
      label: "Monthly review",
      detail: `${daysSinceLastEvaluation} days since last KPI`,
    }
  }

  if (row.mlPrediction === "Poor") {
    return {
      tone: "rose",
      label: "Follow-up",
      detail: "Performance attention needed",
    }
  }

  return {
    tone: "emerald",
    label: "Monitor",
    detail: "No immediate blocker",
  }
}

function SummaryCard({ label, value, helper, icon, tone = "teal", trend, index = 0 }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700 ring-teal-100 dark:bg-teal-400/10 dark:text-teal-100 dark:ring-teal-300/30",
    amber: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
    rose: "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
    sky: "bg-sky-50 text-sky-700 ring-sky-100 dark:bg-sky-400/10 dark:text-sky-100 dark:ring-sky-300/30",
  }

  return (
    <div
      className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg hover:shadow-teal-500/10 dark:border-slate-700/70 dark:bg-slate-950 dark:hover:border-teal-400/40 dark:hover:shadow-teal-400/5 motion-safe:animate-[procurement-fade-in-up_400ms_ease-out_backwards]"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 transition-colors group-hover:text-teal-700 dark:text-white dark:group-hover:text-teal-200">{value}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-110 ${tones[tone] || tones.teal}`}>
          <DashboardIcon name={icon} className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {trend ? (
          <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
            {trend}
          </span>
        ) : null}
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{helper}</p>
      </div>
    </div>
  )
}

function DonutChart({ rows, total, selected, onSelect }) {
  const { t } = usePreferences()
  const safeTotal = Math.max(total, 0)
  let offset = 25

  return (
    <div className="grid gap-4 sm:grid-cols-[120px_1fr] sm:items-center">
      <div className="relative mx-auto h-28 w-28 motion-safe:animate-[procurement-fade-in_600ms_ease-out_200ms_backwards]">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 42 42" role="img" aria-label={t("procurement.dashboard.category_distribution", "Vendor category distribution")}>
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="currentColor" strokeWidth="6" className="text-slate-200 dark:text-slate-800" />
          {safeTotal
            ? rows.map((row) => {
                const share = (row.value / safeTotal) * 100
                const dash = `${share} ${100 - share}`
                const currentOffset = offset
                offset -= share

                return (
                  <circle
                    key={row.label}
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="none"
                    stroke={row.hex}
                    strokeDasharray={dash}
                    strokeDashoffset={currentOffset}
                    strokeLinecap="round"
                    strokeWidth="6"
                    style={{ transition: "stroke-dasharray 600ms ease-out, stroke-dashoffset 600ms ease-out" }}
                  />
                )
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-2xl font-semibold text-slate-950 dark:text-white">{safeTotal}</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">vendors</p>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((row, idx) => {
          const percentage = safeTotal ? Math.round((row.value / safeTotal) * 100) : 0
          const active = selected === row.label

          return (
            <button
              key={row.label}
              type="button"
              onClick={() => onSelect(selected === row.label ? "all" : row.label)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 motion-safe:animate-[procurement-fade-in-up_400ms_ease-out_backwards] ${
                active
                  ? "border-teal-300 bg-teal-50 dark:border-teal-400/50 dark:bg-teal-400/10"
                  : "border-slate-100 bg-slate-50 hover:-translate-y-0.5 hover:border-teal-200 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-400/40 dark:hover:bg-slate-900/60"
              }`}
              style={{ animationDelay: `${300 + idx * 60}ms` }}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className={`h-3 w-3 shrink-0 rounded-full ${row.bg}`} />
                <span className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{row.label}</span>
              </span>
              <span className="flex shrink-0 items-baseline gap-1.5 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {row.value} {t(
                    row.value === 1
                      ? "procurement.dashboard.vendor_singular"
                      : "procurement.dashboard.vendor_plural",
                    row.value === 1 ? "vendor" : "vendors",
                  )}
                </span>
                <span className="font-medium text-slate-400 dark:text-slate-500">({percentage}%)</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TopVendorBarChart({ rows }) {
  const { t } = usePreferences()
  const topRows = rows
    .filter((row) => row.kpiScore !== null && Number.isFinite(Number(row.kpiScore)))
    .sort((first, second) => Number(second.kpiScore) - Number(first.kpiScore))
    .slice(0, 5)
  const maxScore = Math.max(...topRows.map((row) => Number(row.kpiScore)), 100)

  if (!topRows.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-400">
        {t("procurement.dashboard.top_comparison_empty", "Top vendor comparison appears after procurement evaluations are submitted.")}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {topRows.map((row, index) => {
        const score = Number(row.kpiScore)
        const width = Math.max((score / maxScore) * 100, 8)

        return (
          <div
            key={row.id}
            className="rounded-xl bg-gradient-to-r from-slate-50 to-slate-50/40 p-3.5 transition-all duration-200 hover:from-teal-50 hover:to-teal-50/40 dark:from-slate-900 dark:to-slate-900/40 dark:hover:from-teal-400/10 dark:hover:to-teal-400/5 motion-safe:animate-[procurement-fade-in-up_400ms_ease-out_backwards]"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.vendorName}</p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t("procurement.dashboard.rank", "Rank")} {index + 1}</p>
              </div>
              <p className="text-base font-semibold text-slate-950 dark:text-white">{score}</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white dark:bg-slate-800">
              <div
                className="h-2 rounded-full bg-gradient-to-r from-teal-500 to-teal-600 motion-safe:animate-[procurement-grow-x_700ms_ease-out_backwards]"
                style={{ width: `${width}%`, animationDelay: `${100 + index * 80}ms` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function VerificationPipelineChart({ rows }) {
  return (
    <div className="space-y-2.5">
      {rows.map((row, index) => {
        const percentage = row.total ? Math.round((row.value / row.total) * 100) : 0
        const width = Math.max(percentage, row.value ? 8 : 0)

        return (
          <div
            key={row.label}
            className="relative rounded-xl border border-slate-100 bg-slate-50 p-3.5 transition-all duration-200 hover:border-teal-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-400/50 dark:hover:bg-slate-900/40 motion-safe:animate-[procurement-fade-in-up_400ms_ease-out_backwards]"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-xs font-semibold text-teal-700 ring-1 ring-slate-100 dark:bg-slate-800 dark:text-teal-200 dark:ring-slate-700">
                  {index + 1}
                </div>
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{row.label}</p>
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {row.value}/{row.total} · {percentage}%
              </p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white dark:bg-slate-800">
              <div
                className="h-2 rounded-full bg-gradient-to-r from-teal-500 to-teal-600 motion-safe:animate-[procurement-grow-x_700ms_ease-out_backwards]"
                style={{ width: `${width}%`, animationDelay: `${150 + index * 80}ms` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ProcurementInsightSummary({ topVendor, dominantCategory, poorCount }) {
  const { t } = usePreferences()
  const topVendorText = topVendor
    ? `${topVendor.vendorName} currently leads with KPI score ${topVendor.kpiScore}.`
    : "No evaluated vendor is leading yet."
  const categoryText = dominantCategory?.[1]
    ? `The dominant performance category is ${dominantCategory[0]}.`
    : "Performance category mix is not available yet."
  const improvementText = poorCount
    ? `${poorCount} vendor${poorCount > 1 ? "s" : ""} need improvement review.`
    : "No evaluated vendor is currently in the Poor category."

  return (
    <div className="relative overflow-hidden rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-teal-100/50 p-5 text-teal-900 shadow-sm dark:border-teal-400/30 dark:from-teal-950/40 dark:to-teal-900/20 dark:text-teal-100 motion-safe:animate-[procurement-fade-in_500ms_ease-out_350ms_backwards]">
      <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-teal-300/20 blur-2xl dark:bg-teal-400/10" aria-hidden="true" />
      <div className="relative flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm dark:bg-teal-400/10 dark:text-teal-200">
          <DashboardIcon name="info" className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">{t("procurement.dashboard.decision_note", "Decision support note")}</p>
          <p className="mt-1 text-sm leading-5 text-teal-700 dark:text-teal-200">
            {topVendorText} {categoryText} {improvementText}
          </p>
        </div>
      </div>
    </div>
  )
}

function InsightCard({ icon, title, detail, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
    sky: "bg-sky-50 text-sky-700",
  }

  return (
    <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/50">
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone] || tones.teal}`}>
        <DashboardIcon name={icon} className="h-5 w-5" />
      </div>
      <p className="mt-4 font-semibold text-slate-950">{title}</p>
      <p className="mt-2 text-sm leading-6 text-slate-500">{detail}</p>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="h-3 w-24 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
                <div className="h-8 w-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
            <div className="mt-3 h-3 w-full animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.08fr_0.92fr]">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
          <div className="h-5 w-40 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
          <div className="mt-4 space-y-2.5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        </div>
        <div className="space-y-5">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950">
              <div className="h-5 w-32 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
              <div className="mt-4 h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function compareRows(first, second, sortBy) {
  if (sortBy === "name") {
    return first.vendorName.localeCompare(second.vendorName)
  }

  if (sortBy === "status") {
    return first.vendorStatus.localeCompare(second.vendorStatus)
  }

  if (sortBy === "date") {
    return new Date(first.lastEvaluationDate || 0) - new Date(second.lastEvaluationDate || 0)
  }

  return Number(first.kpiScore || -1) - Number(second.kpiScore || -1)
}

function getDaysSince(value) {
  if (!value) {
    return null
  }

  const timestamp = new Date(value).getTime()
  if (Number.isNaN(timestamp)) {
    return null
  }

  return Math.max(Math.floor((Date.now() - timestamp) / 86_400_000), 0)
}

function buildWorkQueue(rows) {
  const queue = []

  rows.forEach((row) => {
    if (row.documentStatus === "rejected") {
      queue.push({
        id: `${row.id}-document-rejected`,
        icon: "alert",
        tone: "rose",
        badge: "Urgent",
        title: `${row.vendorName} has a rejected document`,
        detail: "Review the rejection note and request a corrected upload before approval can continue.",
        path: "/procurement/vendors",
      })
      return
    }

    if (["missing", "pending"].includes(row.documentStatus)) {
      queue.push({
        id: `${row.id}-document-review`,
        icon: "file",
        tone: "amber",
        badge: row.documentStatus === "missing" ? "Missing" : "Pending",
        title: `${row.vendorName} needs document review`,
        detail: "Check required documents and move the vendor toward approval readiness.",
        path: "/procurement/vendors",
      })
      return
    }

    if (row.evaluationStage === "review") {
      queue.push({
        id: `${row.id}-vendor-review`,
        icon: "shield",
        tone: "amber",
        badge: "Stage 1",
        title: `${row.vendorName} is still in vendor review`,
        detail: "Complete approval and readiness checks before advancing this vendor.",
        path: "/procurement/vendors",
      })
      return
    }

    if (row.evaluationStage === "selection") {
      queue.push({
        id: `${row.id}-selection-review`,
        icon: "star",
        tone: "teal",
        badge: "Stage 2",
        title: `${row.vendorName} is waiting for a selection decision`,
        detail: "Complete Ranking & Recommendation before this vendor enters KPI evaluation.",
        path: "/procurement/recommendations",
      })
      return
    }

    const daysSinceLastEvaluation = getDaysSince(row.lastEvaluationDate)
    if (row.readyForEvaluation && row.mlPrediction === "Not Evaluated") {
      queue.push({
        id: `${row.id}-first-evaluation`,
        icon: "clipboard",
        tone: "teal",
        badge: "Ready",
        title: `${row.vendorName} is ready for first evaluation`,
        detail: "Profile and documents are ready. Start KPI scoring when procurement is ready.",
        path: "/procurement/evaluation",
      })
      return
    }

    if (row.readyForEvaluation && daysSinceLastEvaluation !== null && daysSinceLastEvaluation >= 30) {
      queue.push({
        id: `${row.id}-monthly-evaluation`,
        icon: "clock",
        tone: "amber",
        badge: "Due",
        title: `${row.vendorName} monthly evaluation is due`,
        detail: `Last evaluation was ${daysSinceLastEvaluation} days ago. Continue monthly monitoring.`,
        path: "/procurement/evaluation",
      })
      return
    }

    if (row.mlPrediction === "Poor") {
      queue.push({
        id: `${row.id}-follow-up`,
        icon: "alert",
        tone: "rose",
        badge: "Follow-up",
        title: `${row.vendorName} needs performance follow-up`,
        detail: "Poor category vendors should receive a procurement note before future selection.",
        path: "/procurement/evaluation",
      })
    }
  })

  return queue.slice(0, 5)
}

function WorkQueuePanel({ items, onNavigate }) {
  const { t } = usePreferences()
  const toneStyles = {
    rose: "bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-100",
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-100",
    teal: "bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-100",
    emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-100",
  }
  const badgeStyles = {
    rose: "bg-rose-50 text-rose-700 ring-rose-100 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
    amber: "bg-amber-50 text-amber-700 ring-amber-100 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
    teal: "bg-teal-50 text-teal-700 ring-teal-100 dark:bg-teal-400/10 dark:text-teal-100 dark:ring-teal-300/30",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_200ms_backwards]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.work_queue", "Work queue")}</p>
          <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">
            {t("procurement.dashboard.work_queue_desc", "Operational vendor tasks first: review blockers, due evaluations, and follow-up decisions.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/procurement/vendors")}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition-all hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
        >
          <DashboardIcon name="building" className="h-4 w-4" />
          {t("procurement.dashboard.view_all", "View All")}
        </button>
      </div>

      <div className="mt-4 space-y-2.5">
        {items.length ? (
          items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              className="grid w-full gap-3 rounded-xl border border-slate-100 bg-white p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/5 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:items-center motion-safe:animate-[procurement-fade-in-up_400ms_ease-out_backwards]"
              style={{ animationDelay: `${300 + idx * 80}ms` }}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-200 hover:scale-110 ${toneStyles[item.tone] || toneStyles.teal}`}>
                <DashboardIcon name={item.icon} className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-slate-950 dark:text-white">{item.title}</span>
                <span className="mt-1 block text-xs leading-5 text-slate-500 dark:text-slate-400">{item.detail}</span>
              </span>
              <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ring-1 ${badgeStyles[item.tone] || badgeStyles.teal}`}>
                {item.badge}
              </span>
            </button>
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
            {t("procurement.dashboard.no_urgent_tasks", "No urgent vendor tasks right now.")}
          </div>
        )}
      </div>
    </section>
  )
}

function RecommendationSnapshot({ topVendor, onNavigate }) {
  const { t } = usePreferences()
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_250ms_backwards]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.recommendation_snapshot", "Recommendation snapshot")}</p>
          <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">
            {t("procurement.dashboard.recommendation_snapshot_desc", "Quick shortlist context before opening the full ranking page.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/procurement/recommendations")}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition-all hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
        >
          <DashboardIcon name="star" className="h-4 w-4" />
          {t("procurement.dashboard.open", "Open")}
        </button>
      </div>

      <div className="mt-4 rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50 to-teal-50/40 p-4 dark:border-slate-800 dark:from-slate-900 dark:to-teal-950/30">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t("procurement.dashboard.strongest_vendor", "Current strongest vendor")}</p>
        <p className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">
          {topVendor?.vendorName || "No evaluated vendor yet"}
        </p>
        <p className="mt-2 text-sm leading-5 text-slate-500 dark:text-slate-400">
          {topVendor
            ? `Current score ${topVendor.kpiScore}. Use ranking details before making a shortlist decision.`
            : "Submit evaluations to activate recommendation support."}
        </p>
      </div>
    </section>
  )
}

function CategoryHealthPanel({ rows, total, selected, onSelect }) {
  const { t } = usePreferences()
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_300ms_backwards]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.category_health", "Category health")}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("procurement.dashboard.category_health_desc", "Decision support category mix.")}</p>
        </div>
        <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700 dark:text-teal-300" />
      </div>
      <div className="mt-4">
        <DonutChart rows={rows} total={total} selected={selected} onSelect={onSelect} />
      </div>
    </section>
  )
}

export default function ProcurementDashboard() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [vendors, setVendors] = useState([])
  const [rankings, setRankings] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [sortBy, setSortBy] = useState("score")
  const [sortDirection, setSortDirection] = useState("desc")

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoading(true)
      setError("")

      try {
        const [summaryData, vendorData, rankingData] = await Promise.all([
          getVendorDashboardSummary(),
          listVendorsPage({ page: 1, pageSize: 50 }),
          getVendorEvaluationRanking().catch(() => []),
        ])

        if (active) {
          setSummary(summaryData)
          setVendors(vendorData.items || [])
          setRankings(rankingData)
        }
      } catch (nextError) {
        if (active) {
          setError(nextError.message)
          setSummary(null)
          setVendors([])
          setRankings([])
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
  }, [])

  const latestByVendorId = useMemo(() => {
    return rankings.reduce((accumulator, item) => {
      if (!accumulator[item.vendor_id]) {
        accumulator[item.vendor_id] = item
      }
      return accumulator
    }, {})
  }, [rankings])

  const tableRows = useMemo(() => {
    return vendors.map((vendor) => {
      const evaluationStage = getEvaluationStage(vendor)
      const evaluationEligible = evaluationStage === "ready"
      const latest = evaluationEligible
        ? latestByVendorId[vendor.id] || vendor.latest_evaluation
        : null
      const category = normalizeCategory(latest?.ml_prediction || latest?.status)

      return {
        id: vendor.id,
        vendorName: getVendorName(vendor),
        capability: vendor.capability,
        kpiScore: latest?.total_score ?? null,
        mlPrediction: category,
        vendorStatus: vendor.status || "pending",
        readyForEvaluation: evaluationEligible,
        evaluationEligible,
        evaluationStage,
        documentStatus: normalizeDocumentStatus(vendor.document_status),
        lastEvaluationDate: latest?.created_at || null,
        period: latest?.evaluation_period,
      }
    })
  }, [latestByVendorId, vendors])

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const direction = sortDirection === "asc" ? 1 : -1

    return tableRows
      .filter((row) => {
        const matchesSearch =
          !normalizedSearch ||
          row.vendorName.toLowerCase().includes(normalizedSearch) ||
          (row.capability?.service_type || "").toLowerCase().includes(normalizedSearch)
        const matchesCategory = categoryFilter === "all" || row.mlPrediction === categoryFilter
        const matchesStatus = statusFilter === "all" || row.vendorStatus === statusFilter
        return matchesSearch && matchesCategory && matchesStatus
      })
      .sort((first, second) => compareRows(first, second, sortBy) * direction)
  }, [categoryFilter, search, sortBy, sortDirection, statusFilter, tableRows])

  const vendorSummary = summary?.vendors || {}
  const evaluationSummary = summary?.evaluations || {}
  const pipelineSummary = summary?.pipeline || {}
  const totalVendorCount = vendorSummary.total ?? vendors.length
  const approvedCount = vendorSummary.approved ?? vendors.filter((vendor) => vendor.status === "approved").length
  const pendingCount = vendorSummary.pending ?? vendors.filter((vendor) => vendor.status === "pending").length
  const readyCount = vendorSummary.ready_for_evaluation ?? vendors.filter((vendor) => vendor.in_evaluation_stage).length
  const eligibleVendorCount = evaluationSummary.eligible_count ?? tableRows.filter((row) => row.evaluationEligible).length
  const eligibleTableRows = tableRows.filter((row) => row.evaluationEligible)
  const goodCount = evaluationSummary.good ?? eligibleTableRows.filter((row) => row.mlPrediction === "Good").length
  const averageCount = evaluationSummary.average ?? eligibleTableRows.filter((row) => row.mlPrediction === "Average").length
  const poorCount = evaluationSummary.poor ?? eligibleTableRows.filter((row) => row.mlPrediction === "Poor").length
  const notEvaluatedCount = evaluationSummary.not_evaluated ?? eligibleTableRows.filter((row) => row.mlPrediction === "Not Evaluated").length
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const hasEvaluationData = Number(evaluationSummary.evaluated_count || 0) > 0 || rankings.length > 0
  const fallbackTopVendor = [...eligibleTableRows]
    .filter((row) => row.kpiScore !== null)
    .sort((first, second) => Number(second.kpiScore) - Number(first.kpiScore))[0]
  const topVendor = evaluationSummary.top_vendor
    ? {
        vendorName: evaluationSummary.top_vendor.name,
        kpiScore: evaluationSummary.top_vendor.score,
      }
    : fallbackTopVendor
  const needsVerification = vendorSummary.needs_verification ?? vendors.filter((vendor) => vendor.document_status !== "verified" && vendor.status !== "rejected").length
  const dominantCategory = [
    ["Good", goodCount],
    ["Average", averageCount],
    ["Poor", poorCount],
  ].sort((first, second) => second[1] - first[1])[0]
  const categoryRows = [
    { label: "Good", value: goodCount, ...CATEGORY_CHART_COLORS.Good },
    { label: "Average", value: averageCount, ...CATEGORY_CHART_COLORS.Average },
    { label: "Poor", value: poorCount, ...CATEGORY_CHART_COLORS.Poor },
    { label: "Not Evaluated", value: notEvaluatedCount, ...CATEGORY_CHART_COLORS["Not Evaluated"] },
  ]
  const rankingChartRows = rankings.map((item) => ({
    id: item.vendor_id,
    vendorName: item.vendor_name,
    kpiScore: item.total_score,
  }))
  const pipelineRows = [
    {
      label: "Profile Complete",
      value: pipelineSummary.profile_complete ?? vendors.filter((vendor) => vendor.profile_complete).length,
      total: totalVendorCount,
    },
    {
      label: "Required Docs Uploaded",
      value: pipelineSummary.required_documents_uploaded ?? vendors.filter((vendor) => vendor.required_documents_uploaded).length,
      total: totalVendorCount,
    },
    {
      label: "Required Docs Verified",
      value: pipelineSummary.required_documents_verified ?? vendors.filter((vendor) => vendor.documents_approved).length,
      total: totalVendorCount,
    },
    {
      label: "Ready for Evaluation",
      value: readyCount,
      total: totalVendorCount,
    },
  ]
  const workQueue = useMemo(() => buildWorkQueue(tableRows), [tableRows])
  const evaluationDueCount = tableRows.filter((row) => {
    const daysSinceLastEvaluation = getDaysSince(row.lastEvaluationDate)
    return (
      row.readyForEvaluation &&
      (row.mlPrediction === "Not Evaluated" ||
        (daysSinceLastEvaluation !== null && daysSinceLastEvaluation >= 30))
    )
  }).length
  const procurementBlockers = [
    needsVerification ? `${needsVerification} vendor(s) need document/profile verification` : "",
    pendingCount ? `${pendingCount} vendor(s) pending review` : "",
    evaluationDueCount ? `${evaluationDueCount} vendor evaluation(s) due` : "",
    !readyCount ? "no vendor ready for evaluation yet" : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : procurementBlockers[0] || "ready",
    },
    visibleActions: [
      "Open Vendor Review",
      "Open Evaluation",
      "Open Recommendations",
      "Refresh dashboard data",
    ],
    summaryCards: [
      { label: "Total Vendors", value: totalVendorCount },
      { label: "Pending Vendors", value: pendingCount },
      { label: "Ready Evaluation", value: readyCount },
      { label: "Due This Month", value: evaluationDueCount },
      ...(hasEvaluationData ? [{ label: "Average KPI", value: averageScore || "-" }] : []),
    ],
    pageData: {
      readyForEvaluation: readyCount,
      evaluationDue: evaluationDueCount,
      averageScore: hasEvaluationData ? averageScore : null,
      topVendor: hasEvaluationData ? topVendor?.vendorName || "" : "",
      readinessBlockers: procurementBlockers,
      filters: { categoryFilter, statusFilter, search: search.trim() },
      nextRecommendedStep: procurementBlockers[0]
        ? "Open Vendor Review or Evaluation based on the blocker"
        : "Use Ranking & Recommendation as decision support",
    },
  })

  function handleSort(nextSortBy) {
    if (sortBy === nextSortBy) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"))
      return
    }

    setSortBy(nextSortBy)
    setSortDirection(nextSortBy === "name" ? "asc" : "desc")
  }

  function renderSortLabel(label, key) {
    const active = sortBy === key
    return (
      <button
        type="button"
        onClick={() => handleSort(key)}
        className="inline-flex items-center gap-2 font-semibold text-slate-600 transition hover:text-teal-700"
      >
        {label}
        {active ? (
          <span className="text-xs text-teal-700">{sortDirection === "asc" ? "Up" : "Down"}</span>
        ) : null}
      </button>
    )
  }

  return (
    <ProcurementLayout>
      <style>{`
        @keyframes procurement-fade-in-up {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes procurement-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes procurement-grow-x {
          from { transform: scaleX(0); transform-origin: left; }
          to { transform: scaleX(1); transform-origin: left; }
        }
      `}</style>
      <div className="w-full space-y-6">
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-white via-white to-teal-50/40 p-6 shadow-sm dark:border-slate-700/70 dark:from-slate-950 dark:via-slate-950 dark:to-teal-950/30 lg:p-8 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_backwards]">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-teal-400/10 blur-3xl dark:bg-teal-400/20" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-16 -left-12 h-48 w-48 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-400/10" aria-hidden="true" />
          <div className="relative flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600 dark:text-teal-300">
                {t("procurement.dashboard.eyebrow", "Procurement Home")}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
                {t("procurement.dashboard.title", "Daily vendor decision center")}
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("procurement.dashboard.subtitle", "Prioritize vendor reviews, monthly evaluations, and shortlist decisions — all signals on one page.")}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/procurement/vendors")}
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm shadow-teal-500/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-md hover:shadow-teal-500/30"
              >
                <DashboardIcon name="building" className="h-4 w-4 transition-transform group-hover:scale-110" />
                {t("procurement.dashboard.review_vendors", "Review Vendors")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/procurement/evaluation")}
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
              >
                <DashboardIcon name="clipboard" className="h-4 w-4 transition-transform group-hover:scale-110" />
                {t("procurement.dashboard.start_evaluation", "Start Evaluation")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/procurement/recommendations")}
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
              >
                <DashboardIcon name="star" className="h-4 w-4 transition-transform group-hover:scale-110" />
                {t("procurement.dashboard.recommendations", "Recommendations")}
              </button>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <SummaryCard index={0} label={t("procurement.dashboard.pending_reviews", "Pending reviews")} value={needsVerification} helper={t("procurement.dashboard.pending_reviews_help", "Document or account checks still blocking procurement flow")} icon="shield" tone={needsVerification ? "amber" : "emerald"} trend={t("procurement.dashboard.approved_count", "{count} approved", { count: approvedCount })} />
              <SummaryCard index={1} label={t("procurement.dashboard.ready_evaluation", "Ready evaluation")} value={readyCount} helper={t("procurement.dashboard.pending_verification_count", "{count} vendors still waiting for verification", { count: pendingCount })} icon="check" tone="emerald" />
              <SummaryCard index={2} label={t("procurement.dashboard.due_this_month", "Due this month")} value={evaluationDueCount} helper={t("procurement.dashboard.due_this_month_help", "Ready vendors that need first or monthly KPI review")} icon="clock" tone="sky" />
              {hasEvaluationData ? (
                <SummaryCard index={3} label={t("procurement.dashboard.need_follow_up", "Need follow-up")} value={poorCount} helper={t("procurement.dashboard.need_follow_up_help", "Vendors flagged for corrective procurement attention")} icon="alert" tone={poorCount ? "rose" : "teal"} />
              ) : null}
            </div>

            <div className="grid gap-5 xl:grid-cols-[1.08fr_0.92fr]">
              <WorkQueuePanel items={workQueue} onNavigate={navigate} />
              <div className="grid gap-5">
                <RecommendationSnapshot topVendor={topVendor} onNavigate={navigate} />
                <CategoryHealthPanel
                  rows={categoryRows}
                  total={eligibleVendorCount}
                  selected={categoryFilter}
                  onSelect={setCategoryFilter}
                />
              </div>
            </div>

            {hasEvaluationData ? (
              <ProcurementInsightSummary
                topVendor={topVendor}
                dominantCategory={dominantCategory}
                poorCount={poorCount}
              />
            ) : null}

            {hasEvaluationData ? (
              <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
                <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_400ms_backwards]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.top_vendor_comparison", "Top vendor comparison")}</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("procurement.dashboard.top_vendor_comparison_desc", "Highest KPI scores from latest evaluations.")}</p>
                    </div>
                    <DashboardIcon name="star" className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                  </div>
                  <div className="mt-4">
                    <TopVendorBarChart rows={rankingChartRows.length ? rankingChartRows : tableRows} />
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_450ms_backwards]">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.verification_pipeline", "Verification pipeline")}</p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("procurement.dashboard.verification_pipeline_desc", "Readiness flow before KPI evaluation.")}</p>
                    </div>
                    <DashboardIcon name="shield" className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                  </div>
                  <div className="mt-4">
                    <VerificationPipelineChart rows={pipelineRows} />
                  </div>
                </section>
              </div>
            ) : null}

            {!hasEvaluationData ? (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_400ms_backwards]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.verification_pipeline", "Verification pipeline")}</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("procurement.dashboard.verification_pipeline_desc", "Readiness flow before KPI evaluation.")}</p>
                  </div>
                  <DashboardIcon name="shield" className="h-5 w-5 text-teal-700 dark:text-teal-300" />
                </div>
                <div className="mt-4">
                  <VerificationPipelineChart rows={pipelineRows} />
                </div>
              </section>
            ) : null}

            <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-950 motion-safe:animate-[procurement-fade-in-up_500ms_ease-out_500ms_backwards]">
              <div className="border-b border-slate-100 p-5 dark:border-slate-800">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <p className="text-xl font-semibold text-slate-950 dark:text-white">{t("procurement.dashboard.vendor_decision_table", "Vendor decision table")}</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {t("procurement.dashboard.vendor_decision_table_desc", "Shortlist-ready view for readiness and next procurement action.")}
                    </p>
                  </div>

                  <div className="grid gap-2.5 lg:grid-cols-[minmax(220px,1fr)_160px_170px] xl:w-[660px]">
                    <div className="flex h-10 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 transition focus-within:border-teal-400 focus-within:bg-white focus-within:ring-1 focus-within:ring-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:bg-slate-900 dark:focus-within:ring-teal-400/50">
                      <DashboardIcon name="search" className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder={t("procurement.dashboard.search_placeholder", "Search vendor or service")}
                        className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-200 dark:placeholder:text-slate-500"
                      />
                    </div>
                    <select
                      value={categoryFilter}
                      onChange={(event) => setCategoryFilter(event.target.value)}
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-400 focus:ring-1 focus:ring-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-teal-400/70"
                    >
                      <option value="all">{t("procurement.dashboard.all_categories", "All categories")}</option>
                      <option value="Good">{t("procurement.dashboard.category_good", "Good")}</option>
                      <option value="Average">{t("procurement.dashboard.category_average", "Average")}</option>
                      <option value="Poor">{t("procurement.dashboard.category_poor", "Poor")}</option>
                      <option value="Not Evaluated">{t("procurement.dashboard.not_evaluated", "Not evaluated")}</option>
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-400 focus:ring-1 focus:ring-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-teal-400/70"
                    >
                      <option value="all">{t("procurement.dashboard.all_approval_status", "All approval status")}</option>
                      <option value="approved">{t("procurement.dashboard.approved", "Approved")}</option>
                      <option value="pending">{t("procurement.dashboard.pending", "Pending")}</option>
                      <option value="rejected">{t("procurement.dashboard.rejected", "Rejected")}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="max-h-[430px] overflow-auto">
                <table className="w-full min-w-[860px] text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{renderSortLabel("Vendor", "name")}</th>
                      <th className="px-4 py-3">{renderSortLabel("Readiness", "status")}</th>
                      {hasEvaluationData ? <th className="px-4 py-3">{renderSortLabel("KPI", "score")}</th> : null}
                      <th className="px-4 py-3 font-semibold">{t("procurement.dashboard.next_action", "Next action")}</th>
                      {hasEvaluationData ? <th className="px-4 py-3">{renderSortLabel("Updated", "date")}</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                    {filteredRows.length ? (
                      filteredRows.map((row) => {
                        const decisionCue = getDecisionCue(row)

                        return (
                          <tr key={row.id} className="transition-colors hover:bg-teal-50/40 dark:hover:bg-teal-400/5">
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-slate-950 dark:text-white">{row.vendorName}</p>
                              <p className="mt-1 max-w-xs truncate text-xs text-slate-400 dark:text-slate-500">
                                {row.capability?.service_type || "Service capability not set"}
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1.5">
                                <Badge value={row.vendorStatus} type="status" />
                                <Badge value={row.documentStatus} type="status" />
                                <Badge value={row.evaluationStage} type="status" />
                              </div>
                            </td>
                            {hasEvaluationData ? (
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-3">
                                  <p className="min-w-10 text-lg font-semibold text-slate-950 dark:text-white">{row.kpiScore ?? "-"}</p>
                                  <Badge value={row.mlPrediction} />
                                </div>
                                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{row.period || "No period"}</p>
                              </td>
                            ) : null}
                            <td className="px-4 py-3.5">
                              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${DECISION_STYLES[decisionCue.tone] || DECISION_STYLES.teal}`}>
                                {decisionCue.label}
                              </span>
                              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{decisionCue.detail}</p>
                            </td>
                            {hasEvaluationData ? (
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(row.lastEvaluationDate)}</p>
                                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                                  {row.lastEvaluationDate ? "Last KPI" : "No evaluation"}
                                </p>
                              </td>
                            ) : null}
                          </tr>
                        )
                      })
                    ) : (
                      <tr>
                        <td colSpan={hasEvaluationData ? 5 : 3} className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
                          <div className="mx-auto max-w-md space-y-2">
                            <DashboardIcon name="building" className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                            <p className="text-base font-semibold text-slate-600 dark:text-slate-300">{t("procurement.dashboard.no_filter_results", "No vendors match the filters")}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-500">{t("procurement.dashboard.no_filter_results_desc", "Try changing the search query or filter combination.")}</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

          </>
        )}
      </div>
    </ProcurementLayout>
  )
}

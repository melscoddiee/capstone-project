import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorDashboardSummary, getVendorEvaluationRanking, listVendorsPage } from "../../lib/vendorsApi"

const CATEGORY_STYLES = {
  Good: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Average: "bg-amber-50 text-amber-700 ring-amber-200",
  Poor: "bg-rose-50 text-rose-700 ring-rose-200",
  "Not Evaluated": "bg-slate-50 text-slate-600 ring-slate-200",
}

const STATUS_STYLES = {
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  ready: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  incomplete: "bg-slate-50 text-slate-600 ring-slate-200",
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  missing: "bg-slate-50 text-slate-600 ring-slate-200",
}

const CATEGORY_CHART_COLORS = {
  Good: { hex: "#10b981", bg: "bg-emerald-500", text: "text-emerald-700" },
  Average: { hex: "#f59e0b", bg: "bg-amber-500", text: "text-amber-700" },
  Poor: { hex: "#f43f5e", bg: "bg-rose-500", text: "text-rose-700" },
  "Not Evaluated": { hex: "#94a3b8", bg: "bg-slate-400", text: "text-slate-600" },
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

function Badge({ value, type = "category" }) {
  const normalized = type === "status" ? String(value || "pending") : normalizeCategory(value)
  const styles = type === "status" ? STATUS_STYLES : CATEGORY_STYLES

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[normalized] || "bg-slate-50 text-slate-600 ring-slate-200"}`}>
      {normalized}
    </span>
  )
}

function SummaryCard({ label, value, helper, icon, tone = "teal", trend }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700 ring-teal-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
  }

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${tones[tone] || tones.teal}`}>
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {trend ? (
          <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-100">
            {trend}
          </span>
        ) : null}
        <p className="text-sm leading-6 text-slate-500">{helper}</p>
      </div>
    </div>
  )
}

function buildSmoothPath(points) {
  if (!points.length) {
    return ""
  }

  return points.reduce((path, point, index) => {
    if (index === 0) {
      return `M ${point.x} ${point.y}`
    }

    const previous = points[index - 1]
    const controlX = (previous.x + point.x) / 2
    return `${path} C ${controlX} ${previous.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`
  }, "")
}

function KpiTrendLineChart({ rows }) {
  const [hoveredPoint, setHoveredPoint] = useState(null)

  if (rows.length < 2) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
        <DashboardIcon name="activity" className="mx-auto h-6 w-6 text-slate-300" />
        <p className="mt-3 text-sm font-semibold text-slate-500">
          {rows.length === 1 ? `Latest KPI average is ${rows[0].average}` : "KPI trend will appear after two evaluation periods."}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          The chart stays compact until enough monthly data exists.
        </p>
      </div>
    )
  }

  const maxScore = Math.max(...rows.map((row) => row.average), 100)
  const minScore = Math.min(...rows.map((row) => row.average), 0)
  const range = Math.max(maxScore - minScore, 1)
  const points = rows.map((row, index) => {
    const x = 22 + (index / (rows.length - 1)) * 276
    const y = 94 - ((row.average - minScore) / range) * 68
    return { ...row, x, y }
  })
  const smoothPath = buildSmoothPath(points)
  const areaPath = `${smoothPath} L ${points[points.length - 1].x} 106 L ${points[0].x} 106 Z`

  return (
    <div className="relative">
      {hoveredPoint ? (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg"
          style={{
            left: `calc(${(hoveredPoint.x / 320) * 100}% - 42px)`,
            top: `${Math.max(hoveredPoint.y - 36, 0)}px`,
          }}
        >
          <p>{hoveredPoint.label}</p>
          <p className="mt-1 text-teal-700">Score {hoveredPoint.average}</p>
        </div>
      ) : null}

      <svg className="h-36 w-full" viewBox="0 0 320 120" role="img" aria-label="KPI score trend chart">
        <path d={areaPath} fill="#0f766e" opacity="0.08" />
        <path d={smoothPath} fill="none" stroke="#0f766e" strokeLinecap="round" strokeWidth="3" />
        <path d="M22 106H298" stroke="#e2e8f0" strokeWidth="1" />
        {points.map((point) => (
          <g key={point.label}>
            <circle
              cx={point.x}
              cy={point.y}
              fill="#ffffff"
              r="5"
              stroke="#0f766e"
              strokeWidth="2"
              onMouseEnter={() => setHoveredPoint(point)}
              onMouseLeave={() => setHoveredPoint(null)}
              onFocus={() => setHoveredPoint(point)}
              onBlur={() => setHoveredPoint(null)}
              tabIndex="0"
            />
          </g>
        ))}
      </svg>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {rows.slice(-3).map((row) => (
          <div key={row.label} className="rounded-lg bg-slate-50 p-3">
            <p className="truncate text-xs font-semibold uppercase tracking-wide text-slate-400">{row.label}</p>
            <p className="mt-1 text-lg font-semibold text-slate-950">{row.average}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function DonutChart({ rows, total, selected, onSelect }) {
  const safeTotal = Math.max(total, 0)
  let offset = 25

  return (
    <div className="grid gap-5 sm:grid-cols-[150px_1fr] sm:items-center">
      <div className="relative mx-auto h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 42 42" role="img" aria-label="Vendor category distribution">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="#e2e8f0" strokeWidth="6" />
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
                  />
                )
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-2xl font-semibold text-slate-950">{safeTotal}</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">vendors</p>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((row) => {
          const percentage = safeTotal ? Math.round((row.value / safeTotal) * 100) : 0
          const active = selected === row.label

          return (
            <button
              key={row.label}
              type="button"
              onClick={() => onSelect(selected === row.label ? "all" : row.label)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
                active ? "border-teal-300 bg-teal-50" : "border-slate-100 bg-slate-50 hover:bg-white"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className={`h-3 w-3 shrink-0 rounded-full ${row.bg}`} />
                <span className="truncate text-sm font-semibold text-slate-700">{row.label}</span>
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {row.value} · {percentage}%
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TopVendorBarChart({ rows }) {
  const topRows = rows
    .filter((row) => row.kpiScore !== null && Number.isFinite(Number(row.kpiScore)))
    .sort((first, second) => Number(second.kpiScore) - Number(first.kpiScore))
    .slice(0, 5)
  const maxScore = Math.max(...topRows.map((row) => Number(row.kpiScore)), 100)

  if (!topRows.length) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
        Top vendor comparison appears after procurement evaluations are submitted.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {topRows.map((row, index) => {
        const score = Number(row.kpiScore)
        const width = Math.max((score / maxScore) * 100, 8)

        return (
          <div key={row.id} className="rounded-lg bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{row.vendorName}</p>
                <p className="mt-1 text-xs text-slate-400">Rank {index + 1}</p>
              </div>
              <p className="text-sm font-semibold text-slate-950">{score}</p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white">
              <div className="h-2 rounded-full bg-teal-600" style={{ width: `${width}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function VerificationPipelineChart({ rows }) {
  return (
    <div className="space-y-3">
      {rows.map((row, index) => {
        const percentage = row.total ? Math.round((row.value / row.total) * 100) : 0
        const width = Math.max(percentage, row.value ? 8 : 0)

        return (
          <div key={row.label} className="relative rounded-lg border border-slate-100 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-semibold text-teal-700 ring-1 ring-slate-100">
                  {index + 1}
                </div>
                <p className="truncate text-sm font-semibold text-slate-800">{row.label}</p>
              </div>
              <p className="text-xs font-semibold text-slate-500">
                {row.value}/{row.total} · {percentage}%
              </p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white">
              <div className="h-2 rounded-full bg-teal-600" style={{ width: `${width}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ProcurementInsightSummary({ topVendor, dominantCategory, poorCount }) {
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
    <div className="rounded-lg border border-teal-100 bg-teal-50 p-5 text-teal-900">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-teal-700">
          <DashboardIcon name="info" className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">Decision support note</p>
          <p className="mt-1 text-sm leading-6 text-teal-700">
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
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            <div className="mt-4 h-8 w-16 animate-pulse rounded bg-slate-100" />
            <div className="mt-4 h-4 w-full animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-100" />
        <div className="mt-6 space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-12 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  )
}

function buildTrendRows(rankings) {
  const grouped = rankings.reduce((accumulator, item) => {
    const label = item.evaluation_period || formatDate(item.created_at)
    if (!accumulator[label]) {
      accumulator[label] = []
    }
    accumulator[label].push(Number(item.total_score || 0))
    return accumulator
  }, {})

  return Object.entries(grouped)
    .map(([label, scores]) => ({
      label,
      average: Number((scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)),
    }))
    .sort((first, second) => first.label.localeCompare(second.label))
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
  const toneStyles = {
    rose: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-700",
    teal: "bg-teal-50 text-teal-700",
    emerald: "bg-emerald-50 text-emerald-700",
  }
  const badgeStyles = {
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    teal: "bg-teal-50 text-teal-700 ring-teal-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  }

  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-950">Work queue</p>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Operational vendor tasks first: review blockers, due evaluations, and follow-up decisions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/procurement/vendors")}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          <DashboardIcon name="building" className="h-4 w-4" />
          View All
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {items.length ? (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              className="grid w-full gap-3 rounded-lg border border-slate-100 bg-white p-4 text-left transition hover:border-teal-200 hover:bg-teal-50 sm:grid-cols-[44px_minmax(0,1fr)_auto] sm:items-center"
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-lg ${toneStyles[item.tone] || toneStyles.teal}`}>
                <DashboardIcon name={item.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-slate-950">{item.title}</span>
                <span className="mt-1 block text-sm leading-6 text-slate-500">{item.detail}</span>
              </span>
              <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ring-1 ${badgeStyles[item.tone] || badgeStyles.teal}`}>
                {item.badge}
              </span>
            </button>
          ))
        ) : (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
            No urgent vendor tasks right now.
          </div>
        )}
      </div>
    </section>
  )
}

function RecommendationSnapshot({ topVendor, onNavigate }) {
  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-950">Recommendation snapshot</p>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Quick shortlist context before opening the full ranking page.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/procurement/recommendations")}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          <DashboardIcon name="star" className="h-4 w-4" />
          Open
        </button>
      </div>

      <div className="mt-5 rounded-lg border border-slate-100 bg-slate-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current strongest vendor</p>
        <p className="mt-2 text-lg font-semibold text-slate-950">
          {topVendor?.vendorName || "No evaluated vendor yet"}
        </p>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {topVendor
            ? `Current score ${topVendor.kpiScore}. Use ranking details before making a shortlist decision.`
            : "Submit evaluations to activate recommendation support."}
        </p>
      </div>
    </section>
  )
}

function CategoryHealthPanel({ rows, total, selected, onSelect }) {
  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xl font-semibold text-slate-950">Category health</p>
          <p className="mt-1 text-sm text-slate-500">Decision support category mix.</p>
        </div>
        <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
      </div>
      <div className="mt-5">
        <DonutChart rows={rows} total={total} selected={selected} onSelect={onSelect} />
      </div>
    </section>
  )
}

export default function ProcurementDashboard() {
  const navigate = useNavigate()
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
      const latest = latestByVendorId[vendor.id] || vendor.latest_evaluation
      const category = normalizeCategory(latest?.ml_prediction || latest?.status)

      return {
        id: vendor.id,
        vendorName: getVendorName(vendor),
        capability: vendor.capability,
        kpiScore: latest?.total_score ?? null,
        mlPrediction: category,
        vendorStatus: vendor.status || "pending",
        readyForEvaluation: Boolean(vendor.ready_for_evaluation),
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
  const readyCount = vendorSummary.ready_for_evaluation ?? vendors.filter((vendor) => vendor.ready_for_evaluation).length
  const goodCount = evaluationSummary.good ?? tableRows.filter((row) => row.mlPrediction === "Good").length
  const averageCount = evaluationSummary.average ?? tableRows.filter((row) => row.mlPrediction === "Average").length
  const poorCount = evaluationSummary.poor ?? tableRows.filter((row) => row.mlPrediction === "Poor").length
  const notEvaluatedCount = evaluationSummary.not_evaluated ?? tableRows.filter((row) => row.mlPrediction === "Not Evaluated").length
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const fallbackTopVendor = [...tableRows]
    .filter((row) => row.kpiScore !== null)
    .sort((first, second) => Number(second.kpiScore) - Number(first.kpiScore))[0]
  const topVendor = evaluationSummary.top_vendor
    ? {
        vendorName: evaluationSummary.top_vendor.name,
        kpiScore: evaluationSummary.top_vendor.score,
      }
    : fallbackTopVendor
  const needsVerification = vendorSummary.needs_verification ?? vendors.filter((vendor) => vendor.document_status !== "verified" && vendor.status !== "rejected").length
  const trendRows = useMemo(() => buildTrendRows(rankings), [rankings])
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
      <div className="w-full space-y-8">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm lg:p-8">
          <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Procurement Home
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
                Daily vendor decision center
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Prioritize vendor reviews, monthly evaluations, and shortlist decisions before opening deeper analytics.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate("/procurement/vendors")}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <DashboardIcon name="building" className="h-4 w-4" />
                Review Vendors
              </button>
              <button
                type="button"
                onClick={() => navigate("/procurement/evaluation")}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                <DashboardIcon name="clipboard" className="h-4 w-4" />
                Start Evaluation
              </button>
              <button
                type="button"
                onClick={() => navigate("/procurement/recommendations")}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                <DashboardIcon name="star" className="h-4 w-4" />
                Recommendations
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
              <SummaryCard label="Pending reviews" value={needsVerification} helper="Document or account checks still blocking procurement flow" icon="shield" tone={needsVerification ? "amber" : "emerald"} trend={`${approvedCount} approved`} />
              <SummaryCard label="Ready evaluation" value={readyCount} helper={`${pendingCount} vendors still waiting for verification`} icon="check" tone="emerald" />
              <SummaryCard label="Due this month" value={evaluationDueCount} helper="Ready vendors that need first or monthly KPI review" icon="clock" tone="sky" />
              <SummaryCard label="Need follow-up" value={poorCount} helper="Vendors flagged for corrective procurement attention" icon="alert" tone={poorCount ? "rose" : "teal"} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
              <WorkQueuePanel items={workQueue} onNavigate={navigate} />
              <div className="grid gap-6">
                <RecommendationSnapshot topVendor={topVendor} onNavigate={navigate} />
                <CategoryHealthPanel
                  rows={categoryRows}
                  total={totalVendorCount}
                  selected={categoryFilter}
                  onSelect={setCategoryFilter}
                />
              </div>
            </div>

            <ProcurementInsightSummary
              topVendor={topVendor}
              dominantCategory={dominantCategory}
              poorCount={poorCount}
            />

            <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
              <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Evaluation trend</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Average weighted score by evaluation period. Current average: {averageScore || "-"}.
                    </p>
                  </div>
                  <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
                </div>
                <div className="mt-5">
                  <KpiTrendLineChart rows={trendRows} />
                </div>
              </section>

              <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Top vendor comparison</p>
                    <p className="mt-1 text-sm text-slate-500">Highest KPI scores from latest evaluations.</p>
                  </div>
                  <DashboardIcon name="star" className="h-5 w-5 text-teal-700" />
                </div>
                <div className="mt-5">
                  <TopVendorBarChart rows={rankingChartRows.length ? rankingChartRows : tableRows} />
                </div>
              </section>
            </div>

            <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xl font-semibold text-slate-950">Verification pipeline</p>
                  <p className="mt-1 text-sm text-slate-500">Readiness flow before KPI evaluation.</p>
                </div>
                <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
              </div>
              <div className="mt-5">
                <VerificationPipelineChart rows={pipelineRows} />
              </div>
            </section>

            <section className="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Vendor decision table</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Compact operational table for score, category, approval status, document state, and latest evaluation timing.
                    </p>
                  </div>

                  <div className="grid gap-3 lg:grid-cols-[minmax(240px,1fr)_180px_190px] xl:w-[720px]">
                    <div className="flex h-11 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4">
                      <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search vendor or service"
                        className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                      />
                    </div>
                    <select
                      value={categoryFilter}
                      onChange={(event) => setCategoryFilter(event.target.value)}
                      className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
                    >
                      <option value="all">All categories</option>
                      <option value="Good">Good</option>
                      <option value="Average">Average</option>
                      <option value="Poor">Poor</option>
                      <option value="Not Evaluated">Not evaluated</option>
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                      className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
                    >
                      <option value="all">All approval status</option>
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="overflow-auto">
                <table className="w-full min-w-[980px] text-left">
                  <thead className="bg-slate-50 text-sm text-slate-500">
                    <tr>
                      <th className="px-6 py-4">{renderSortLabel("Vendor Name", "name")}</th>
                      <th className="px-6 py-4">{renderSortLabel("Evaluation Score", "score")}</th>
                      <th className="px-6 py-4 font-semibold">Performance Category</th>
                      <th className="px-6 py-4">{renderSortLabel("Status", "status")}</th>
                      <th className="px-6 py-4 font-semibold">Document State</th>
                      <th className="px-6 py-4">{renderSortLabel("Last Evaluation Date", "date")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                    {filteredRows.length ? (
                      filteredRows.map((row) => (
                        <tr key={row.id} className="transition hover:bg-slate-50">
                          <td className="px-6 py-4">
                            <p className="font-semibold text-slate-950">{row.vendorName}</p>
                            <p className="mt-1 max-w-xs truncate text-xs text-slate-400">
                              {row.capability?.service_type || "Service capability not set"}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-lg font-semibold text-slate-950">{row.kpiScore ?? "-"}</p>
                            <p className="mt-1 text-xs text-slate-400">{row.period || "No period"}</p>
                          </td>
                          <td className="px-6 py-4">
                            <Badge value={row.mlPrediction} />
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-2">
                              <Badge value={row.vendorStatus} type="status" />
                              <Badge value={row.readyForEvaluation ? "ready" : "incomplete"} type="status" />
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <Badge value={row.documentStatus} type="status" />
                          </td>
                          <td className="px-6 py-4">{formatDate(row.lastEvaluationDate)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="px-6 py-12 text-center text-slate-400">
                          No vendors match the selected dashboard filters.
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

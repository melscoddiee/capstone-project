import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorEvaluationRanking, listVendors } from "../../lib/vendorsApi"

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
    ? `The dominant ML category is ${dominantCategory[0]}.`
    : "ML category mix is not available yet."
  const improvementText = poorCount
    ? `${poorCount} vendor${poorCount > 1 ? "s" : ""} need improvement review.`
    : "No evaluated vendor is currently in the Poor category."

  return (
    <div className="rounded-[28px] border border-teal-100 bg-teal-50 p-5 text-teal-900">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-teal-700">
          <DashboardIcon name="info" className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold">AI procurement insight</p>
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

export default function ProcurementDashboard() {
  const navigate = useNavigate()
  const [vendors, setVendors] = useState([])
  const [rankings, setRankings] = useState([])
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
        const [vendorData, rankingData] = await Promise.all([
          listVendors(),
          getVendorEvaluationRanking().catch(() => []),
        ])

        if (active) {
          setVendors(vendorData)
          setRankings(rankingData)
        }
      } catch (nextError) {
        if (active) {
          setError(nextError.message)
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

  const approvedCount = vendors.filter((vendor) => vendor.status === "approved").length
  const pendingCount = vendors.filter((vendor) => vendor.status === "pending").length
  const readyCount = vendors.filter((vendor) => vendor.ready_for_evaluation).length
  const goodCount = tableRows.filter((row) => row.mlPrediction === "Good").length
  const averageCount = tableRows.filter((row) => row.mlPrediction === "Average").length
  const poorCount = tableRows.filter((row) => row.mlPrediction === "Poor").length
  const notEvaluatedCount = tableRows.filter((row) => row.mlPrediction === "Not Evaluated").length
  const averageScore = rankings.length
    ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
    : 0
  const topVendor = [...tableRows]
    .filter((row) => row.kpiScore !== null)
    .sort((first, second) => Number(second.kpiScore) - Number(first.kpiScore))[0]
  const needsVerification = vendors.filter((vendor) => vendor.document_status !== "verified" && vendor.status !== "rejected").length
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
  const pipelineRows = [
    {
      label: "Profile Complete",
      value: vendors.filter((vendor) => vendor.profile_complete).length,
      total: vendors.length,
    },
    {
      label: "Required Docs Uploaded",
      value: vendors.filter((vendor) => vendor.required_documents_uploaded).length,
      total: vendors.length,
    },
    {
      label: "Required Docs Verified",
      value: vendors.filter((vendor) => vendor.documents_approved).length,
      total: vendors.length,
    },
    {
      label: "Ready for Evaluation",
      value: readyCount,
      total: vendors.length,
    },
  ]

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
      <div className="mx-auto max-w-[1440px] space-y-8">
        <section className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-teal-600">
              Procurement DSS Dashboard
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
              Vendor decision workspace
            </h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
              Review readiness, compare AHP results, and read ML risk signals from one procurement dashboard.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate("/procurement/vendors")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            >
              <DashboardIcon name="building" className="h-4 w-4" />
              Open Registry
            </button>
            <button
              type="button"
              onClick={() => navigate("/procurement/evaluation")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
            >
              <DashboardIcon name="clipboard" className="h-4 w-4" />
              New Evaluation
            </button>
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
              <SummaryCard label="Total Vendors" value={vendors.length} helper="Visible in procurement workspace" icon="users" tone="teal" trend={`${approvedCount} approved`} />
              <SummaryCard label="Ready for Evaluation" value={readyCount} helper={`${pendingCount} still waiting for verification`} icon="check" tone="emerald" />
              <SummaryCard label="Average AHP Score" value={averageScore || "-"} helper="Latest published evaluations" icon="activity" tone="sky" />
              <SummaryCard label="Need Improvement" value={poorCount} helper="Vendors flagged for follow-up" icon="alert" tone="rose" />
            </div>

            <div className="grid gap-4 xl:grid-cols-4">
              <section className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-200/50 xl:col-span-1">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
                    <DashboardIcon name="star" className="h-5 w-5" />
                  </div>
                  <p className="text-xl font-semibold text-slate-950">KPI averages</p>
                </div>
                <div className="mt-5 grid gap-3">
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Evaluated vendors</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">{rankings.length}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Average KPI</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">{averageScore || "-"}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Top vendor</p>
                    <p className="mt-2 text-base font-semibold text-slate-950">{topVendor?.vendorName || "No evaluated vendor yet"}</p>
                    <p className="mt-1 text-sm text-slate-500">{topVendor ? `Score ${topVendor.kpiScore}` : "Submit evaluations to activate ranking."}</p>
                  </div>
                </div>
              </section>

              <SummaryCard
                label="Dominant ML Signal"
                value={dominantCategory?.[1] ? dominantCategory[0] : "-"}
                helper={
                  dominantCategory?.[1]
                    ? "Use this as the fastest category read before checking each vendor."
                    : "Run procurement evaluations to activate ML category insights."
                }
                icon="barChart"
                tone={dominantCategory?.[0] === "Good" ? "emerald" : dominantCategory?.[0] === "Poor" ? "rose" : "amber"}
                trend={dominantCategory?.[1] ? `${dominantCategory[1]} vendors` : null}
              />
              <SummaryCard
                label="Need Review"
                value={poorCount}
                helper={
                  poorCount
                    ? "Prioritize corrective action before including these vendors in procurement decisions."
                    : "No evaluated vendor is currently in the Poor category."
                }
                icon="alert"
                tone={poorCount ? "rose" : "teal"}
                trend={poorCount ? "Performance attention" : "Stable"}
              />
              <SummaryCard
                label="Need Verification"
                value={needsVerification}
                helper="Admin document verification controls whether procurement can evaluate each vendor."
                icon="shield"
                tone={needsVerification ? "amber" : "emerald"}
                trend={needsVerification ? "Blocked before evaluation" : "Clear"}
              />
            </div>

            <ProcurementInsightSummary
              topVendor={topVendor}
              dominantCategory={dominantCategory}
              poorCount={poorCount}
            />

            <div className="grid gap-6 xl:grid-cols-[0.82fr_1.18fr]">
              <section className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Performance distribution</p>
                    <p className="mt-1 text-sm text-slate-500">ML-backed category mix.</p>
                  </div>
                  <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
                </div>
                <div className="mt-5">
                  <DonutChart
                    rows={categoryRows}
                    total={tableRows.length}
                    selected={categoryFilter}
                    onSelect={setCategoryFilter}
                  />
                </div>
              </section>

              <section className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">AHP trend</p>
                    <p className="mt-1 text-sm text-slate-500">Average weighted score by evaluation period.</p>
                  </div>
                  <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
                </div>
                <div className="mt-5">
                  <KpiTrendLineChart rows={trendRows} />
                </div>
              </section>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
              <section className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Top vendor comparison</p>
                    <p className="mt-1 text-sm text-slate-500">Highest KPI scores from latest evaluations.</p>
                  </div>
                  <DashboardIcon name="star" className="h-5 w-5 text-teal-700" />
                </div>
                <div className="mt-5">
                  <TopVendorBarChart rows={tableRows} />
                </div>
              </section>

              <section className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-200/50">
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
            </div>

            <section className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50">
              <div className="border-b border-slate-100 p-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <p className="text-xl font-semibold text-slate-950">Vendor ranking</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Main procurement table for AHP score, ML prediction, approval status, and latest evaluation timing.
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
                      <option value="all">All predictions</option>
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
                      <th className="px-6 py-4">{renderSortLabel("KPI Score", "score")}</th>
                      <th className="px-6 py-4 font-semibold">ML Prediction</th>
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

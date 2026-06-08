import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorDashboardSummary, getVendorEvaluationRanking } from "../../lib/vendorsApi"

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

function MetricCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    sky: "bg-sky-50 text-sky-700",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  }

  return (
    <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone] || tones.teal}`}>
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500">{helper}</p>
    </div>
  )
}

function HorizontalBars({ title, subtitle, rows }) {
  const maxValue = Math.max(...rows.map((row) => row.value), 1)

  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xl font-semibold text-slate-950">{title}</p>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
      </div>
      <div className="mt-5 space-y-4">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${row.color}`} />
                <p className="text-sm font-semibold text-slate-700">{row.label}</p>
              </div>
              <p className="text-sm font-semibold text-slate-500">{row.value}</p>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div
                className={`h-2 rounded-full ${row.color}`}
                style={{ width: `${Math.max((row.value / maxValue) * 100, row.value ? 8 : 0)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function DonutChart({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  const segments = rows.map((row, index) => {
    const value = total ? row.value / total : 0
    const previousValue = rows
      .slice(0, index)
      .reduce((sum, item) => sum + (total ? item.value / total : 0), 0)

    return {
      ...row,
      dash: `${value * 100} ${100 - value * 100}`,
      offset: -previousValue * 100,
    }
  })

  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div>
        <p className="text-xl font-semibold text-slate-950">Approval status mix</p>
        <p className="mt-1 text-sm text-slate-500">Verification state across vendor profiles.</p>
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-[220px_1fr] sm:items-center">
        <div className="relative mx-auto h-48 w-48">
          <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
            <circle cx="18" cy="18" r="15.915" fill="none" stroke="#e2e8f0" strokeWidth="4" />
            {segments.map((segment) => (
              <circle
                key={segment.label}
                cx="18"
                cy="18"
                r="15.915"
                fill="none"
                stroke={segment.hex}
                strokeDasharray={segment.dash}
                strokeDashoffset={segment.offset}
                strokeWidth="4"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <p className="text-3xl font-semibold text-slate-950">{total}</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">vendors</p>
          </div>
        </div>

        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className={`h-3 w-3 rounded-full ${row.color}`} />
                <p className="text-sm font-semibold text-slate-700">{row.label}</p>
              </div>
              <p className="text-sm font-semibold text-slate-950">{row.value}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function TrendPanel({ rankings }) {
  const trendRows = useMemo(() => {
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
        count: scores.length,
      }))
      .sort((first, second) => first.label.localeCompare(second.label))
  }, [rankings])

  const maxScore = Math.max(...trendRows.map((row) => row.average), 100)
  const points = trendRows.map((row, index) => {
    const x = trendRows.length === 1 ? 50 : (index / (trendRows.length - 1)) * 100
    const y = 100 - (row.average / maxScore) * 82 - 9
    return { ...row, x, y }
  })
  const line = points.map((point) => `${point.x},${point.y}`).join(" ")

  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xl font-semibold text-slate-950">Evaluation trend</p>
          <p className="mt-1 text-sm text-slate-500">KPI average over evaluation periods.</p>
        </div>
        <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
      </div>

      {trendRows.length ? (
        <>
          <svg className="mt-5 h-64 w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline fill="none" points={line} stroke="#0f766e" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            {points.map((point) => (
              <circle key={point.label} cx={point.x} cy={point.y} fill="#0f766e" r="2.5" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {trendRows.slice(-3).map((row) => (
              <div key={row.label} className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase text-slate-400">{row.label}</p>
                <p className="mt-1 text-lg font-semibold text-slate-950">{row.average}</p>
                <p className="text-xs text-slate-500">{row.count} evaluations</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
          No evaluation trend data yet.
        </div>
      )}
    </section>
  )
}

export default function ProcurementAnalytics() {
  const navigate = useNavigate()
  const [summary, setSummary] = useState(null)
  const [rankings, setRankings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    async function loadAnalytics() {
      setLoading(true)
      setError("")

      try {
        const [summaryData, rankingData] = await Promise.all([
          getVendorDashboardSummary(),
          getVendorEvaluationRanking().catch(() => []),
        ])
        setSummary(summaryData)
        setRankings(rankingData)
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    loadAnalytics()
  }, [])

  const vendorSummary = summary?.vendors || {}
  const evaluationSummary = summary?.evaluations || {}
  const totalVendorCount = vendorSummary.total ?? 0
  const approvedCount = vendorSummary.approved ?? 0
  const pendingCount = vendorSummary.pending ?? 0
  const rejectedCount = vendorSummary.rejected ?? 0
  const readyCount = vendorSummary.ready_for_evaluation ?? 0
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const goodCount = evaluationSummary.good ?? rankings.filter((item) => item.status === "Good").length
  const averageCount = evaluationSummary.average ?? rankings.filter((item) => item.status === "Average").length
  const poorCount = evaluationSummary.poor ?? rankings.filter((item) => item.status === "Poor").length
  const dominantCategory = [
    ["Good", goodCount],
    ["Average", averageCount],
    ["Poor", poorCount],
  ].sort((first, second) => second[1] - first[1])[0]

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Analytics
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Vendor analytics
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Review verification health, performance distribution, KPI trends, and decision insights for procurement planning.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/procurement/ranking")}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            >
              <DashboardIcon name="star" className="h-4 w-4" />
              Open Ranking
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-slate-100 bg-white p-8 text-slate-400 shadow-sm">
            Loading analytics...
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <MetricCard label="Total Vendors" value={totalVendorCount} helper="All vendor profiles in DSS" icon="users" tone="teal" />
              <MetricCard label="Approved Vendors" value={approvedCount} helper="Eligible once documents are valid" icon="check" tone="emerald" />
              <MetricCard label="Ready Vendors" value={readyCount} helper="Ready for procurement scoring" icon="clipboard" tone="sky" />
              <MetricCard label="Average KPI" value={averageScore || "-"} helper="Latest evaluated vendor average" icon="activity" tone="amber" />
              <MetricCard label="Needs Improvement" value={poorCount} helper="Poor category vendors" icon="alert" tone="rose" />
            </div>

            <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
              <HorizontalBars
                title="Performance distribution"
                subtitle="ML-backed categories from latest evaluations."
                rows={[
                  { label: "Good", value: goodCount, color: "bg-emerald-500" },
                  { label: "Average", value: averageCount, color: "bg-amber-500" },
                  { label: "Poor", value: poorCount, color: "bg-rose-500" },
                ]}
              />
              <TrendPanel rankings={rankings} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
              <DonutChart
                rows={[
                  { label: "Approved", value: approvedCount, color: "bg-emerald-500", hex: "#10b981" },
                  { label: "Pending", value: pendingCount, color: "bg-amber-500", hex: "#f59e0b" },
                  { label: "Rejected", value: rejectedCount, color: "bg-rose-500", hex: "#f43f5e" },
                ]}
              />

              <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="info" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-950">Decision insights</p>
                </div>
                <div className="mt-5 space-y-4">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="font-semibold text-slate-950">
                      Most evaluated vendors are {dominantCategory?.[0] || "Pending"}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Use this as a quick health signal before drilling into ranking details.
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="font-semibold text-slate-950">{pendingCount} vendors are pending verification</p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Pending vendors should complete profile and document readiness before evaluation.
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="font-semibold text-slate-950">Latest evaluation activity</p>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      {rankings[0]
                        ? `${rankings[0].vendor_name} was last evaluated on ${formatDate(rankings[0].created_at)}.`
                        : "No vendor evaluation has been submitted yet."}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </ProcurementLayout>
  )
}

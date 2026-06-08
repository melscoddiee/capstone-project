import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorDashboardSummary, getVendorEvaluationRanking } from "../../lib/vendorsApi"

const CATEGORY_STYLES = {
  Good: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Average: "bg-amber-50 text-amber-700 ring-amber-200",
  Poor: "bg-rose-50 text-rose-700 ring-rose-200",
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

function Badge({ value }) {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${CATEGORY_STYLES[value] || "bg-slate-50 text-slate-600 ring-slate-200"}`}>
      {value || "-"}
    </span>
  )
}

function StatCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  }

  return (
    <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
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

function DistributionBars({ rows }) {
  const maxValue = Math.max(...rows.map((row) => row.value), 1)

  return (
    <div className="space-y-4">
      {rows.map((row) => (
        <div key={row.label} className="rounded-lg border border-slate-100 bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className={`h-3 w-3 rounded-full ${row.color}`} />
              <p className="font-semibold text-slate-800">{row.label}</p>
            </div>
            <p className="text-sm font-semibold text-slate-500">{row.value}</p>
          </div>
          <div className="mt-3 h-2 rounded-full bg-slate-100">
            <div
              className={`h-2 rounded-full ${row.color}`}
              style={{ width: `${Math.max((row.value / maxValue) * 100, row.value ? 10 : 0)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function MiniTrend({ rankings }) {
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
          <p className="text-xl font-semibold text-slate-950">KPI trend</p>
          <p className="mt-1 text-sm text-slate-500">Average score by evaluation period.</p>
        </div>
        <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
      </div>

      {trendRows.length ? (
        <>
          <svg className="mt-5 h-56 w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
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
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
          No trend data yet.
        </div>
      )}
    </section>
  )
}

export default function VendorRanking() {
  const navigate = useNavigate()
  const [summary, setSummary] = useState(null)
  const [rankings, setRankings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")

  useEffect(() => {
    async function loadRanking() {
      setLoading(true)
      setError("")

      try {
        const [summaryData, rankingData] = await Promise.all([
          getVendorDashboardSummary(),
          getVendorEvaluationRanking(),
        ])
        setSummary(summaryData)
        setRankings(rankingData)
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    loadRanking()
  }, [])

  const vendorSummary = summary?.vendors || {}
  const evaluationSummary = summary?.evaluations || {}
  const totalVendorCount = vendorSummary.total ?? 0
  const goodCount = evaluationSummary.good ?? rankings.filter((item) => item.status === "Good").length
  const averageCount = evaluationSummary.average ?? rankings.filter((item) => item.status === "Average").length
  const poorCount = evaluationSummary.poor ?? rankings.filter((item) => item.status === "Poor").length
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const topVendor = rankings[0]
  const filteredRankings = rankings.filter((item) => categoryFilter === "all" || item.status === categoryFilter)
  const distributionRows = [
    { label: "Good", value: goodCount, color: "bg-emerald-500" },
    { label: "Average", value: averageCount, color: "bg-amber-500" },
    { label: "Poor", value: poorCount, color: "bg-rose-500" },
  ]

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Ranking & Recommendation
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Procurement decision ranking
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Compare vendor KPI scores, performance categories, risk level, and procurement recommendations without crowding the evaluation workflow.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/procurement/evaluation")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
            >
              <DashboardIcon name="clipboard" className="h-4 w-4" />
              Evaluate Vendor
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Evaluated Vendors" value={rankings.length} helper={`${totalVendorCount} vendors in the system`} icon="users" tone="teal" />
          <StatCard label="Average KPI" value={averageScore || "-"} helper="Mean latest score across evaluated vendors" icon="activity" tone="amber" />
          <StatCard label="Good Vendors" value={goodCount} helper="Strong DSS performance category" icon="star" tone="emerald" />
          <StatCard label="Improvement Needed" value={poorCount} helper="Poor category vendors requiring corrective review" icon="alert" tone="rose" />
        </div>

        <div className="grid gap-6 xl:grid-cols-[0.75fr_1.25fr]">
          <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xl font-semibold text-slate-950">ML category distribution</p>
                <p className="mt-1 text-sm text-slate-500">Select a category to focus the ranking table.</p>
              </div>
              <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
            </div>
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`w-full rounded-lg px-4 py-3 text-left text-sm font-semibold transition ${
                  categoryFilter === "all" ? "bg-slate-950 text-white" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                All categories
              </button>
              <DistributionBars rows={distributionRows} />
              <div className="grid grid-cols-3 gap-2">
                {distributionRows.map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => setCategoryFilter(row.label)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      categoryFilter === row.label
                        ? "bg-teal-600 text-white"
                        : "bg-teal-50 text-teal-700 hover:bg-teal-100"
                    }`}
                  >
                    {row.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <MiniTrend rankings={rankings} />
        </div>

        <section className="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xl font-semibold text-slate-950">Vendor ranking table</p>
                <p className="mt-1 text-sm text-slate-500">
                  Ranking is sorted by the latest stored score for each evaluated vendor.
                </p>
              </div>
              <Badge value={categoryFilter === "all" ? "All" : categoryFilter} />
            </div>
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Rank</th>
                  <th className="px-6 py-4 font-semibold">Vendor</th>
                  <th className="px-6 py-4 font-semibold">KPI Score</th>
                  <th className="px-6 py-4 font-semibold">ML Category</th>
                  <th className="px-6 py-4 font-semibold">Risk</th>
                  <th className="px-6 py-4 font-semibold">Period</th>
                  <th className="px-6 py-4 font-semibold">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-12 text-center text-slate-400">
                      Loading ranking data...
                    </td>
                  </tr>
                ) : filteredRankings.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-12 text-center text-slate-400">
                      No vendor rankings match this category.
                    </td>
                  </tr>
                ) : (
                  filteredRankings.map((item) => (
                    <tr key={item.performance_id} className="transition hover:bg-slate-50">
                      <td className="px-6 py-4 text-lg font-semibold text-slate-950">#{item.ranking}</td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-950">{item.vendor_name}</p>
                        <p className="mt-1 text-xs text-slate-400">{formatDate(item.created_at)}</p>
                      </td>
                      <td className="px-6 py-4 font-semibold text-slate-950">{item.total_score}</td>
                      <td className="px-6 py-4">
                        <Badge value={item.ml_prediction || item.status} />
                      </td>
                      <td className="px-6 py-4 capitalize">{item.risk_level || "-"}</td>
                      <td className="px-6 py-4">{item.evaluation_period || "-"}</td>
                      <td className="px-6 py-4">{item.recommendation}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold uppercase text-slate-400">Top vendor</p>
            <p className="mt-3 text-lg font-semibold text-slate-950">
              {topVendor ? topVendor.vendor_name : "No ranking yet"}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {topVendor ? `Current score ${topVendor.total_score} with ${topVendor.ml_prediction || topVendor.status} prediction.` : "Submit evaluations to activate ranking insights."}
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold uppercase text-slate-400">Decision quality</p>
            <p className="mt-3 text-lg font-semibold text-slate-950">Score + ML support</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              KPI scoring remains procurement-owned while ML category provides an additional DSS signal.
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold uppercase text-slate-400">Corrective focus</p>
            <p className="mt-3 text-lg font-semibold text-slate-950">{poorCount} vendors need review</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Prioritize Poor category vendors for improvement planning before procurement award decisions.
            </p>
          </div>
        </section>
      </div>
    </ProcurementLayout>
  )
}

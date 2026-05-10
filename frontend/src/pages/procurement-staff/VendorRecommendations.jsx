import { useEffect, useState } from "react"

import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorEvaluationRanking } from "../../lib/vendorsApi"

function RecommendationBadge({ value }) {
  const styles = {
    "Recommend renewal": "bg-emerald-50 text-emerald-700",
    "Conditional renewal with monthly review": "bg-amber-50 text-amber-700",
    "Hold the vendor for corrective action review before future procurement consideration.": "bg-rose-50 text-rose-700",
    "Proceed with caution and review weaker KPI areas before making the final decision.": "bg-violet-50 text-violet-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[value] || "bg-slate-100 text-slate-600"}`}>
      {value}
    </span>
  )
}

export default function VendorRecommendations() {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    async function loadResults() {
      try {
        setLoading(true)
        const data = await getVendorEvaluationRanking()
        if (!active) {
          return
        }
        setResults(data)
        setError("")
      } catch (err) {
        if (!active) {
          return
        }
        setError(err instanceof Error ? err.message : "Failed to load vendor recommendations.")
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadResults()
    return () => {
      active = false
    }
  }, [])

  const topVendor = results[0]
  const reviewNeededCount = results.filter((item) => item.risk_level !== "low").length

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Ranking & Recommendations</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Procurement reviews the ranked vendor list here after AHP weighting and ML-assisted evaluation are completed.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Top Vendor</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{topVendor?.vendor_name || "-"}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Top AHP Score</p>
            <p className="mt-2 text-3xl font-semibold text-teal-700">{topVendor?.ahp_score ?? "-"}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Review Needed</p>
            <p className="mt-2 text-3xl font-semibold text-amber-600">{reviewNeededCount}</p>
          </div>
        </section>

        <section className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          {error ? (
            <div className="border-b border-rose-100 bg-rose-50 px-6 py-4 text-sm text-rose-700">{error}</div>
          ) : null}
          <div className="overflow-auto">
            <table className="min-w-[980px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Rank</th>
                  <th className="px-6 py-4 font-semibold">Vendor</th>
                  <th className="px-6 py-4 font-semibold">AHP Score</th>
                  <th className="px-6 py-4 font-semibold">ML Category</th>
                  <th className="px-6 py-4 font-semibold">ML Probability</th>
                  <th className="px-6 py-4 font-semibold">Criteria Version</th>
                  <th className="px-6 py-4 font-semibold">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {loading ? (
                  <tr>
                    <td className="px-6 py-8 text-sm text-slate-500" colSpan={7}>
                      Loading procurement recommendation data...
                    </td>
                  </tr>
                ) : null}
                {!loading && results.length === 0 ? (
                  <tr>
                    <td className="px-6 py-8 text-sm text-slate-500" colSpan={7}>
                      No published vendor evaluation results yet.
                    </td>
                  </tr>
                ) : null}
                {results.map((item) => (
                  <tr key={item.performance_id}>
                    <td className="px-6 py-4 font-semibold text-slate-900">#{item.ranking}</td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-semibold text-slate-900">{item.vendor_name}</p>
                        <p className="text-xs text-slate-400">{item.vendor_id}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">{item.ahp_score ?? item.total_score}</td>
                    <td className="px-6 py-4">{item.ml_prediction || item.status}</td>
                    <td className="px-6 py-4">
                      {typeof item.ml_probability === "number" ? `${(item.ml_probability * 100).toFixed(0)}%` : "-"}
                    </td>
                    <td className="px-6 py-4">{item.criteria_version || "-"}</td>
                    <td className="px-6 py-4">
                      <RecommendationBadge value={item.recommendation} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </ProcurementLayout>
  )
}

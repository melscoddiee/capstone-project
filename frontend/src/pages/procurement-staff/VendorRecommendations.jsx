import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { vendorEvaluationResults } from "../../data/procurementMockData"

function RecommendationBadge({ value }) {
  const styles = {
    "Priority 1": "bg-lime-50 text-lime-700",
    "Priority 2": "bg-emerald-50 text-emerald-700",
    "Priority 3": "bg-sky-50 text-sky-700",
    "Manual Review": "bg-amber-50 text-amber-700",
    Conditional: "bg-violet-50 text-violet-700",
    Hold: "bg-rose-50 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[value] || "bg-slate-100 text-slate-600"}`}>
      {value}
    </span>
  )
}

export default function VendorRecommendations() {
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
            <p className="mt-2 text-3xl font-semibold text-slate-900">{vendorEvaluationResults[0].vendorName}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Final Score</p>
            <p className="mt-2 text-3xl font-semibold text-teal-700">{vendorEvaluationResults[0].finalScore}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Review Needed</p>
            <p className="mt-2 text-3xl font-semibold text-amber-600">
              {vendorEvaluationResults.filter((item) => item.recommendation === "Manual Review").length}
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-auto">
            <table className="min-w-[980px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Rank</th>
                  <th className="px-6 py-4 font-semibold">Vendor</th>
                  <th className="px-6 py-4 font-semibold">AHP Score</th>
                  <th className="px-6 py-4 font-semibold">RF Risk</th>
                  <th className="px-6 py-4 font-semibold">XGBoost Confidence</th>
                  <th className="px-6 py-4 font-semibold">Final Score</th>
                  <th className="px-6 py-4 font-semibold">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {vendorEvaluationResults.map((item, index) => (
                  <tr key={item.vendorId}>
                    <td className="px-6 py-4 font-semibold text-slate-900">#{index + 1}</td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-semibold text-slate-900">{item.vendorName}</p>
                        <p className="text-xs text-slate-400">{item.vendorId}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">{item.ahpScore}</td>
                    <td className="px-6 py-4">{item.randomForestRisk}</td>
                    <td className="px-6 py-4">{(item.xgboostScore * 100).toFixed(0)}%</td>
                    <td className="px-6 py-4 font-semibold text-teal-700">{item.finalScore}</td>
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

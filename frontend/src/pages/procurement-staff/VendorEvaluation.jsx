import ProcurementLayout from "../../components/layout/ProcurementLayout"
import {
  evaluationRuns,
  modelFeatureGroups,
  vendorEvaluationResults,
} from "../../data/procurementMockData"

function StepCard({ step, title, description }) {
  return (
    <div className="rounded-[28px] border border-slate-100 bg-white p-5 shadow-sm">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-sm font-semibold text-white">
          {step}
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
        </div>
      </div>
    </div>
  )
}

export default function VendorEvaluation() {
  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Vendor Evaluation Engine</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            The evaluation pipeline combines AHP-weighted criteria with model-assisted prediction. This workspace shows the input structure and the latest run summary for procurement review.
          </p>
        </section>

        <section className="grid gap-4 xl:grid-cols-3">
          <StepCard
            step="1"
            title="Prepare vendor KPI data"
            description="Vendor checklist, monthly KPI, and incident assessment are consolidated into evaluation features."
          />
          <StepCard
            step="2"
            title="Apply AHP weight"
            description="Criteria importance from procurement is translated into weighted score before prediction."
          />
          <StepCard
            step="3"
            title="Generate prediction insight"
            description="Random Forest and XGBoost estimate vendor risk and performance confidence for ranking support."
          />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Feature Groups</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {modelFeatureGroups.map((group) => (
                <div key={group.title} className="rounded-3xl bg-slate-50 p-5">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                    {group.title}
                  </p>
                  <div className="mt-4 space-y-2 text-sm text-slate-600">
                    {group.items.map((item) => (
                      <div key={item} className="rounded-2xl bg-white px-3 py-2 shadow-sm ring-1 ring-slate-100">
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Latest Evaluation Runs</h2>
            <div className="mt-5 space-y-3">
              {evaluationRuns.map((run) => (
                <div key={run.period} className="rounded-3xl border border-slate-100 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-lg font-semibold text-slate-900">{run.period}</p>
                      <p className="mt-2 text-sm leading-6 text-slate-500">{run.note}</p>
                    </div>
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-teal-700">
                      {run.status}
                    </span>
                  </div>
                  <p className="mt-4 text-sm text-slate-500">
                    Vendors processed: <span className="font-semibold text-slate-900">{run.vendorsProcessed}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-xl font-semibold text-slate-900">Evaluation Preview</h2>
          <div className="mt-5 overflow-auto">
            <table className="min-w-[960px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Vendor</th>
                  <th className="px-5 py-4 font-semibold">AHP Score</th>
                  <th className="px-5 py-4 font-semibold">RF Risk</th>
                  <th className="px-5 py-4 font-semibold">RF Probability</th>
                  <th className="px-5 py-4 font-semibold">XGBoost Score</th>
                  <th className="px-5 py-4 font-semibold">Final Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {vendorEvaluationResults.map((item) => (
                  <tr key={item.vendorId}>
                    <td className="px-5 py-4 font-semibold text-slate-900">{item.vendorName}</td>
                    <td className="px-5 py-4">{item.ahpScore}</td>
                    <td className="px-5 py-4">{item.randomForestRisk}</td>
                    <td className="px-5 py-4">{(item.randomForestProbability * 100).toFixed(0)}%</td>
                    <td className="px-5 py-4">{(item.xgboostScore * 100).toFixed(0)}%</td>
                    <td className="px-5 py-4 font-semibold text-teal-700">{item.finalScore}</td>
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

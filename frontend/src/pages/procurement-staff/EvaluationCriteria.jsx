import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { ahpCriteria, ahpPairwisePreview } from "../../data/procurementMockData"

function WeightBar({ value }) {
  return (
    <div className="mt-3 h-2 rounded-full bg-slate-100">
      <div
        className="h-2 rounded-full bg-teal-600"
        style={{ width: `${Math.max(value * 100, 8)}%` }}
      />
    </div>
  )
}

export default function EvaluationCriteria() {
  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Evaluation Criteria</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            This page previews the AHP structure used by procurement to define how important each vendor criterion is before the prediction model is applied.
          </p>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold text-slate-900">AHP Weight Distribution</h2>
              <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-sky-700">
                Prototype
              </span>
            </div>

            <div className="mt-6 space-y-5">
              {ahpCriteria.map((item) => (
                <div key={item.criterion} className="rounded-3xl border border-slate-100 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-lg font-semibold text-slate-900">{item.criterion}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-500">{item.description}</p>
                    </div>
                    <div className="rounded-2xl bg-teal-50 px-4 py-3 text-right">
                      <p className="text-xs uppercase tracking-wide text-teal-600">Weight</p>
                      <p className="mt-1 text-2xl font-semibold text-teal-700">
                        {(item.weight * 100).toFixed(0)}%
                      </p>
                    </div>
                  </div>
                  <WeightBar value={item.weight} />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-xl font-semibold text-slate-900">Pairwise Comparison Preview</h2>
              <div className="mt-5 space-y-3">
                {ahpPairwisePreview.map((item) => (
                  <div
                    key={`${item.left}-${item.right}`}
                    className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm"
                  >
                    <span className="text-slate-700">
                      {item.left} vs {item.right}
                    </span>
                    <span className="font-semibold text-slate-900">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-xl font-semibold text-slate-900">Interpretation Notes</h2>
              <div className="mt-5 space-y-3 text-sm leading-6 text-slate-600">
                <div className="rounded-2xl bg-slate-50 p-4">
                  Higher AHP weight means the criterion contributes more strongly to the vendor ranking result.
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  Procurement staff owns this configuration because it reflects business judgment, not system access control.
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  Once criteria are finalized, the evaluation engine can combine weighted score with Random Forest and XGBoost outputs.
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </ProcurementLayout>
  )
}

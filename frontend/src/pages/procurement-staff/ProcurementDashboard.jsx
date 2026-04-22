import { useAuth } from "../../context/AuthContext"
import { useNavigate } from "react-router-dom"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import {
  ahpCriteria,
  evaluationRuns,
  procurementVendors,
  vendorEvaluationResults,
} from "../../data/procurementMockData"

function StatBlock({ label, value, tone }) {
  return (
    <div className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-4 text-4xl font-semibold ${tone}`}>{value}</p>
    </div>
  )
}

function QuickLinkCard({ title, description, actionLabel, onClick }) {
  return (
    <div className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <h3 className="text-xl font-semibold text-slate-900">{title}</h3>
      <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
      <button
        type="button"
        onClick={onClick}
        className="mt-5 rounded-2xl bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700"
      >
        {actionLabel}
      </button>
    </div>
  )
}

export default function ProcurementDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const recommendedCount = vendorEvaluationResults.filter(
    (vendor) => vendor.recommendation.startsWith("Priority")
  ).length
  const lowRiskCount = vendorEvaluationResults.filter(
    (vendor) => vendor.randomForestRisk === "Low"
  ).length

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            Procurement Control Panel
          </p>
          <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-4xl font-semibold leading-tight text-slate-900">
                Welcome back,
                <br />
                {user?.full_name || "Procurement Team"}.
              </h1>
              <p className="mt-4 max-w-2xl text-lg text-slate-500">
                Review vendor readiness, configure AHP weighting, and inspect ML-assisted recommendations from one procurement workspace.
              </p>
            </div>

            <div className="rounded-[28px] border border-sky-100 bg-sky-50 px-6 py-5">
              <p className="text-sm font-semibold uppercase tracking-wide text-sky-600">
                Access Level
              </p>
              <p className="mt-1 text-2xl font-semibold text-sky-700">Procurement Staff</p>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <StatBlock label="Vendor Registry" value={procurementVendors.length} tone="text-teal-700" />
          <StatBlock label="Priority Recommendations" value={recommendedCount} tone="text-lime-600" />
          <StatBlock label="Low Risk Vendors" value={lowRiskCount} tone="text-sky-600" />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-xl font-semibold text-slate-900">Evaluation Engine Snapshot</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                  Active Criteria
                </p>
                <p className="mt-3 text-3xl font-semibold text-slate-900">{ahpCriteria.length}</p>
                <p className="mt-2 text-sm text-slate-500">
                  Weighted using AHP before the model-assisted ranking stage.
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                  Latest Evaluation Run
                </p>
                <p className="mt-3 text-3xl font-semibold text-slate-900">{evaluationRuns[0].period}</p>
                <p className="mt-2 text-sm text-slate-500">
                  {evaluationRuns[0].vendorsProcessed} vendors processed in the latest prototype batch.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-xl font-semibold text-slate-900">Today&apos;s Focus</p>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-lime-100 bg-lime-50 p-4 text-sm text-lime-700">
                Review the top three vendor recommendations before operational assignment.
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700">
                Validate AHP weights with procurement lead before locking the next evaluation period.
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sm text-sky-700">
                Prepare cleaned KPI data so Random Forest and XGBoost outputs can move from prototype to production.
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <QuickLinkCard
            title="Vendor Registry"
            description="Inspect vendor readiness, coverage, compliance score, and recommendation status in one table."
            actionLabel="Open Registry"
            onClick={() => navigate("/procurement/vendors")}
          />
          <QuickLinkCard
            title="Evaluation Criteria"
            description="Review the AHP structure, criterion weights, and pairwise comparison preview used by the scoring engine."
            actionLabel="Open Criteria"
            onClick={() => navigate("/procurement/evaluation-criteria")}
          />
          <QuickLinkCard
            title="Recommendations"
            description="See ranking output that combines AHP score, Random Forest risk, and XGBoost confidence."
            actionLabel="Open Results"
            onClick={() => navigate("/procurement/recommendations")}
          />
        </div>
      </div>
    </ProcurementLayout>
  )
}

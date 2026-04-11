import { useAuth } from "../../context/AuthContext"
import ProcurementLayout from "../../components/layout/ProcurementLayout"

function StatBlock({ label, value, tone }) {
  return (
    <div className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-4 text-4xl font-semibold ${tone}`}>{value}</p>
    </div>
  )
}

export default function ProcurementDashboard() {
  const { user } = useAuth()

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
                Monitor vendor readiness, review documents, and keep account compliance aligned with operations needs.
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
          <StatBlock label="Vendor Accounts Ready" value="24" tone="text-teal-700" />
          <StatBlock label="Pending Review" value="6" tone="text-amber-600" />
          <StatBlock label="Compliance Alerts" value="2" tone="text-rose-600" />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-xl font-semibold text-slate-900">Vendor Access Overview</p>
            <div className="mt-5 space-y-4 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 p-4">
                Review vendor account completeness, document quality, and compliance indicators from one place.
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                Procurement can inspect vendor account status before operational assignment and future evaluation.
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-xl font-semibold text-slate-900">Today&apos;s Focus</p>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-lime-100 bg-lime-50 p-4 text-sm text-lime-700">
                3 vendor documents need final review.
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700">
                2 vendor accounts are currently on hold and need follow-up.
              </div>
            </div>
          </div>
        </div>
      </div>
    </ProcurementLayout>
  )
}

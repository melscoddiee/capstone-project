import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { performanceHistory, procurementVendors } from "../../data/procurementMockData"

export default function VendorPerformanceHistory() {
  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Performance History</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Historical performance helps procurement monitor vendor consistency and prepare cleaner data for future model training.
          </p>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Monthly Summary</h2>
            <div className="mt-5 space-y-3">
              {performanceHistory.map((item) => (
                <div key={item.month} className="rounded-3xl border border-slate-100 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-lg font-semibold text-slate-900">{item.month}</p>
                      <p className="mt-2 text-sm text-slate-500">
                        Top vendor: <span className="font-semibold text-slate-900">{item.topVendor}</span>
                      </p>
                    </div>
                    <div className="rounded-2xl bg-teal-50 px-4 py-3 text-right">
                      <p className="text-xs uppercase tracking-wide text-teal-600">Avg Score</p>
                      <p className="mt-1 text-2xl font-semibold text-teal-700">{item.averageScore}</p>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      Incidents recorded: <span className="font-semibold text-slate-900">{item.incidents}</span>
                    </div>
                    <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                      Compliant vendors: <span className="font-semibold text-slate-900">{item.compliantVendors}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Vendor Snapshot</h2>
            <div className="mt-5 space-y-3">
              {procurementVendors.map((vendor) => (
                <div key={vendor.id} className="rounded-3xl bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900">{vendor.name}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {vendor.site} • {vendor.category}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-100">
                      {vendor.monthlyIssues} issues
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </ProcurementLayout>
  )
}

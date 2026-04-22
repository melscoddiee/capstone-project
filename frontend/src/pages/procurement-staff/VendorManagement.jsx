import { useMemo, useState } from "react"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { procurementVendors } from "../../data/procurementMockData"

function StatusPill({ value, tone = "slate" }) {
  const styles = {
    teal: "bg-teal-50 text-teal-700",
    lime: "bg-lime-50 text-lime-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
    sky: "bg-sky-50 text-sky-700",
    slate: "bg-slate-100 text-slate-600",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[tone]}`}>
      {value}
    </span>
  )
}

function getRecommendationTone(value) {
  if (value === "Recommended") return "lime"
  if (value === "Review") return "amber"
  if (value === "Needs Follow-up") return "rose"
  return "slate"
}

function getRiskTone(value) {
  if (value === "Low") return "sky"
  if (value === "Medium") return "amber"
  if (value === "High") return "rose"
  return "slate"
}

export default function VendorManagement() {
  const [siteFilter, setSiteFilter] = useState("all")
  const [query, setQuery] = useState("")

  const filteredVendors = useMemo(() => {
    return procurementVendors.filter((vendor) => {
      const matchesSite = siteFilter === "all" || vendor.site === siteFilter
      const keyword = query.trim().toLowerCase()
      const matchesQuery =
        !keyword ||
        vendor.name.toLowerCase().includes(keyword) ||
        vendor.id.toLowerCase().includes(keyword) ||
        vendor.category.toLowerCase().includes(keyword)

      return matchesSite && matchesQuery
    })
  }, [query, siteFilter])

  const summary = useMemo(() => {
    return procurementVendors.reduce(
      (acc, vendor) => {
        acc.total += 1
        if (vendor.recommendation === "Recommended") acc.recommended += 1
        if (vendor.riskLevel === "High") acc.highRisk += 1
        if (vendor.status === "On Hold") acc.onHold += 1
        return acc
      },
      { total: 0, recommended: 0, highRisk: 0, onHold: 0 }
    )
  }, [])

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Vendor Registry</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Procurement can review vendor coverage, KPI readiness, recommendation status, and risk snapshot before running the next evaluation cycle.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Total Vendors</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{summary.total}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Recommended</p>
            <p className="mt-2 text-3xl font-semibold text-lime-600">{summary.recommended}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">High Risk</p>
            <p className="mt-2 text-3xl font-semibold text-rose-600">{summary.highRisk}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">On Hold</p>
            <p className="mt-2 text-3xl font-semibold text-amber-600">{summary.onHold}</p>
          </div>
        </div>

        <div className="rounded-[32px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <div className="grid gap-3 md:grid-cols-[1fr_220px]">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search vendor name, ID, or category"
              className="rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-400"
            />
            <select
              value={siteFilter}
              onChange={(event) => setSiteFilter(event.target.value)}
              className="rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-400"
            >
              <option value="all">All Sites</option>
              <option value="Bali">Bali</option>
              <option value="Jakarta">Jakarta</option>
              <option value="Bandung">Bandung</option>
              <option value="Surabaya">Surabaya</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-auto">
            <table className="min-w-[1120px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Vendor</th>
                  <th className="px-6 py-4 font-semibold">Category</th>
                  <th className="px-6 py-4 font-semibold">Site</th>
                  <th className="px-6 py-4 font-semibold">Compliance</th>
                  <th className="px-6 py-4 font-semibold">Punctuality</th>
                  <th className="px-6 py-4 font-semibold">Reliability</th>
                  <th className="px-6 py-4 font-semibold">Risk</th>
                  <th className="px-6 py-4 font-semibold">Recommendation</th>
                  <th className="px-6 py-4 font-semibold">Last Evaluation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {filteredVendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-semibold text-slate-900">{vendor.name}</p>
                        <p className="text-xs text-slate-400">{vendor.id}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">{vendor.category}</td>
                    <td className="px-6 py-4">{vendor.site}</td>
                    <td className="px-6 py-4">{vendor.complianceScore}/100</td>
                    <td className="px-6 py-4">{vendor.punctuality}/100</td>
                    <td className="px-6 py-4">{vendor.reliability}/100</td>
                    <td className="px-6 py-4">
                      <StatusPill value={vendor.riskLevel} tone={getRiskTone(vendor.riskLevel)} />
                    </td>
                    <td className="px-6 py-4">
                      <StatusPill
                        value={vendor.recommendation}
                        tone={getRecommendationTone(vendor.recommendation)}
                      />
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(vendor.lastEvaluation).toLocaleDateString("id-ID")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ProcurementLayout>
  )
}

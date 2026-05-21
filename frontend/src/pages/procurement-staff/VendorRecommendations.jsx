import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import { ApprovalPagination } from "../../components/admin/ApprovalWorkspace"
import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { formatQualificationLabel, formatSelectionLabel } from "../../components/admin/vendorReviewUtils"
import { listAllVendors, listVendorsPage } from "../../lib/vendorsApi"

function Badge({ value, tone = "slate" }) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    rose: "bg-rose-50 text-rose-700 ring-rose-200",
    violet: "bg-violet-50 text-violet-700 ring-violet-200",
    slate: "bg-slate-50 text-slate-600 ring-slate-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${tones[tone] || tones.slate}`}>
      {value || "-"}
    </span>
  )
}

function formatCurrencyRange(min, max) {
  if (min == null || max == null) return "Price not set"
  return `IDR ${Number(min).toLocaleString("id-ID")} - ${Number(max).toLocaleString("id-ID")}`
}

function getSelectionTone(status) {
  if (status === "preferred") return "emerald"
  if (status === "consider_with_caution") return "amber"
  if (status === "not_recommended") return "rose"
  return "slate"
}

function getRiskTone(label) {
  if (label === "low") return "emerald"
  if (label === "medium") return "amber"
  if (label === "high") return "rose"
  return "slate"
}

export default function VendorRecommendations() {
  const navigate = useNavigate()
  const [vendors, setVendors] = useState([])
  const [summaryVendors, setSummaryVendors] = useState([])
  const [pageData, setPageData] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    async function loadResults() {
      try {
        setLoading(true)
        const data = await listVendorsPage({
          page,
          pageSize: 20,
        })
        if (!active) return
        setPageData(data)
        setVendors(data.items || [])
        setError("")
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : "Failed to load vendor selection data.")
        setPageData(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadResults()
    return () => {
      active = false
    }
  }, [page])

  useEffect(() => {
    let active = true

    async function loadSummary() {
      try {
        const data = await listAllVendors()
        if (!active) return
        setSummaryVendors(data)
      } catch {
        if (!active) return
        setSummaryVendors([])
      }
    }

    void loadSummary()
    return () => {
      active = false
    }
  }, [])

  const qualifiedVendors = useMemo(
    () => summaryVendors.filter((vendor) => vendor.qualification_status !== "not_qualified"),
    [summaryVendors]
  )
  const tableVendors = useMemo(
    () => vendors.filter((vendor) => vendor.qualification_status !== "not_qualified"),
    [vendors]
  )
  const preferredVendors = qualifiedVendors.filter((vendor) => vendor.selection_status === "preferred")
  const cautionVendors = qualifiedVendors.filter((vendor) => vendor.selection_status === "consider_with_caution")
  const topVendor = [...qualifiedVendors].sort(
    (a, b) => Number(b.selection_score || 0) - Number(a.selection_score || 0)
  )[0]

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Vendor Selection Recommendation</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Compare qualified vendor candidates using qualification status, initial AHP selection score, onboarding risk, and recommendation output before deciding who should be shortlisted.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Qualified Candidates</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">{qualifiedVendors.length}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Preferred Vendors</p>
            <p className="mt-2 text-3xl font-semibold text-emerald-700">{preferredVendors.length}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Need Caution</p>
            <p className="mt-2 text-3xl font-semibold text-amber-700">{cautionVendors.length}</p>
          </div>
          <div className="rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-400">Top Candidate</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{topVendor?.company_name || topVendor?.name || "-"}</p>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        ) : null}

        <section className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-auto">
            <table className="min-w-[1280px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Vendor</th>
                  <th className="px-6 py-4 font-semibold">Coverage</th>
                  <th className="px-6 py-4 font-semibold">Capability</th>
                  <th className="px-6 py-4 font-semibold">Commercial Offer</th>
                  <th className="px-6 py-4 font-semibold">Qualification</th>
                  <th className="px-6 py-4 font-semibold">Selection Score</th>
                  <th className="px-6 py-4 font-semibold">Risk</th>
                  <th className="px-6 py-4 font-semibold">Recommendation</th>
                  <th className="px-6 py-4 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {loading ? (
                  <tr>
                    <td className="px-6 py-8 text-sm text-slate-500" colSpan={9}>
                      Loading vendor selection data...
                    </td>
                  </tr>
                ) : null}
                {!loading && tableVendors.length === 0 ? (
                  <tr>
                    <td className="px-6 py-8 text-sm text-slate-500" colSpan={9}>
                      No qualified vendors are ready for selection recommendation yet.
                    </td>
                  </tr>
                ) : null}
                {tableVendors.map((item) => (
                  <tr key={item.id}>
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-semibold text-slate-900">{item.company_name || item.name}</p>
                        <p className="text-xs text-slate-400">{item.email || "-"}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">{item.service_coverage || "-"}</td>
                    <td className="px-6 py-4">
                      <p>{item.capability?.vehicle_type || "-"}</p>
                      <p className="mt-1 text-xs text-slate-400">{item.capability?.service_type || "-"}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-slate-900">{formatCurrencyRange(item.price_range_min, item.price_range_max)}</p>
                      <p className="mt-1 text-xs text-slate-400">{item.pricing_model || "-"}</p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge value={formatQualificationLabel(item.qualification_status)} tone={item.qualification_status === "qualified" ? "emerald" : "amber"} />
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">{item.selection_score ?? "-"}</td>
                    <td className="px-6 py-4">
                      <Badge
                        value={
                          item.onboarding_risk_probability != null
                            ? `${Math.round(Number(item.onboarding_risk_probability) * 100)}% ${item.onboarding_risk_label || ""}`.trim()
                            : "-"
                        }
                        tone={getRiskTone(item.onboarding_risk_label)}
                      />
                    </td>
                    <td className="px-6 py-4">
                      <Badge value={formatSelectionLabel(item.selection_status)} tone={getSelectionTone(item.selection_status)} />
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/procurement/vendors/${item.id}`)}
                        className="inline-flex items-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-50"
                      >
                        <DashboardIcon name="clipboard" className="h-4 w-4" />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ApprovalPagination
            page={pageData?.page || page}
            totalPages={pageData?.total_pages || 0}
            total={pageData?.total || 0}
            pageSize={pageData?.page_size || 20}
            loading={loading}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => Math.min(pageData?.total_pages || current, current + 1))}
          />
        </section>
      </div>
    </ProcurementLayout>
  )
}

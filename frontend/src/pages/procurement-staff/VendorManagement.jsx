import { useEffect, useState } from "react"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { getVendorAccountsForProcurement } from "../../lib/procurementApi"

function StatusPill({ status }) {
  const styles = {
    draft: "bg-amber-100 text-amber-700",
    submitted: "bg-sky-100 text-sky-700",
    approved: "bg-emerald-100 text-emerald-700",
    on_hold: "bg-violet-100 text-violet-700",
    rejected: "bg-rose-100 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${styles[status] || "bg-slate-100 text-slate-600"}`}>
      {status || "-"}
    </span>
  )
}

export default function VendorManagement() {
  const [vendors, setVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const loadVendors = async () => {
      setLoading(true)
      setError("")

      try {
        const data = await getVendorAccountsForProcurement()
        setVendors(data)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    loadVendors()
  }, [])

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Vendor Access</h1>
          <p className="mt-3 max-w-2xl text-slate-500">
            Procurement can review vendor account readiness, document status, and operational coverage from this page.
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-auto">
            <table className="min-w-[920px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Company</th>
                  <th className="px-6 py-4 font-semibold">Username</th>
                  <th className="px-6 py-4 font-semibold">Email</th>
                  <th className="px-6 py-4 font-semibold">Phone</th>
                  <th className="px-6 py-4 font-semibold">Site</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {loading && (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center text-slate-400">
                      Loading vendor accounts...
                    </td>
                  </tr>
                )}

                {!loading && vendors.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center text-slate-400">
                      No vendor accounts available yet.
                    </td>
                  </tr>
                )}

                {!loading &&
                  vendors.map((vendor) => (
                    <tr key={vendor.id}>
                      <td className="px-6 py-4 font-semibold text-slate-900">
                        {vendor.company_name || vendor.full_name || "-"}
                      </td>
                      <td className="px-6 py-4">{vendor.username || "-"}</td>
                      <td className="px-6 py-4">{vendor.email || "-"}</td>
                      <td className="px-6 py-4">{vendor.phone || "-"}</td>
                      <td className="px-6 py-4 capitalize">{vendor.site || "-"}</td>
                      <td className="px-6 py-4">
                        <StatusPill status={vendor.status} />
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

import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import AccountActionMenu from "../../../components/admin/AccountActionMenu"
import {
  VendorMetricCard,
  VendorStatusBadge,
} from "../../../components/admin/VendorReviewPanel"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  formatVendorDate,
  getVendorDocumentSummary,
  getVendorName,
  normalizeVendorDocumentStatus,
} from "../../../components/admin/vendorReviewUtils"
import DashboardIcon from "../../../components/layout/DashboardIcon"
import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import { listVendors, reviewVendor } from "../../../lib/vendorsApi"

const VENDOR_ACTION_LABELS = {
  accept: "Approve",
  hold: "Hold",
  reject: "Reject",
  holdReason: "Reason for hold",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the reason for this vendor action",
  save: "Save Action",
}

export default function VendorAccount() {
  const navigate = useNavigate()
  const [vendors, setVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const [statusFilter, setStatusFilter] = useState("pending")
  const [documentFilter, setDocumentFilter] = useState("all")
  const [search, setSearch] = useState("")

  useEffect(() => {
    loadVendors()
  }, [])

  async function loadVendors() {
    setLoading(true)
    setError("")

    try {
      const data = await listVendors()
      setVendors(data)
    } catch (nextError) {
      setError(nextError.message)
      setVendors([])
    } finally {
      setLoading(false)
    }
  }

  async function handleReviewVendor(vendorId, payload) {
    setActionBusy(`${vendorId}:${payload.action}`)
    setError("")

    try {
      await reviewVendor(vendorId, payload)
      await loadVendors()
    } catch (nextError) {
      setError(nextError.message)
      throw nextError
    } finally {
      setActionBusy("")
    }
  }

  const summary = useMemo(() => {
    return vendors.reduce(
      (accumulator, vendor) => {
        accumulator.total += 1
        if (vendor.status === "approved") accumulator.approved += 1
        if (vendor.status === "pending") accumulator.pending += 1
        if (vendor.status === "on_hold") accumulator.onHold += 1
        if (vendor.status === "rejected") accumulator.rejected += 1
        if (vendor.documents_approved) accumulator.verified += 1
        return accumulator
      },
      { total: 0, approved: 0, pending: 0, onHold: 0, rejected: 0, verified: 0 }
    )
  }, [vendors])

  const filteredVendors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return vendors.filter((vendor) => {
      const documentStatus = normalizeVendorDocumentStatus(vendor.document_status)
      const matchesStatus = statusFilter === "all" || vendor.status === statusFilter
      const matchesDocument =
        documentFilter === "all" ||
        documentStatus === documentFilter ||
        (documentFilter === "verified" && vendor.documents_approved)
      const matchesSearch =
        !normalizedSearch ||
        getVendorName(vendor).toLowerCase().includes(normalizedSearch) ||
        (vendor.email || "").toLowerCase().includes(normalizedSearch) ||
        (vendor.contact_person || "").toLowerCase().includes(normalizedSearch)

      return matchesStatus && matchesDocument && matchesSearch
    })
  }, [documentFilter, search, statusFilter, vendors])

  return (
    <AccountManagementLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Vendor Verification
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Vendor approval requests
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Review submitted vendor profiles, inspect document completeness, and approve only when business readiness requirements are satisfied.
              </p>
            </div>

            <button
              type="button"
              onClick={loadVendors}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            >
              <DashboardIcon name="activity" className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <VendorMetricCard label="Total Vendors" value={summary.total} helper="All vendor profiles" icon="building" tone="teal" />
          <VendorMetricCard label="Pending" value={summary.pending} helper="Waiting for approval decision" icon="clock" tone="amber" />
          <VendorMetricCard label="On Hold" value={summary.onHold} helper="Need follow-up or revision" icon="shield" tone="violet" />
          <VendorMetricCard label="Docs Verified" value={summary.verified} helper="Required documents verified" icon="shield" tone="emerald" />
          <VendorMetricCard label="Approved" value={summary.approved} helper="Can proceed to evaluation" icon="check" tone="emerald" />
          <VendorMetricCard label="Rejected" value={summary.rejected} helper="Rejected vendor submissions" icon="x" tone="rose" />
        </div>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px]">
            <div className="flex h-11 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4">
              <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search vendor, contact, or email"
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
            >
              <option value="all">All vendor status</option>
              <option value="pending">Pending vendors</option>
              <option value="on_hold">On hold vendors</option>
              <option value="approved">Approved vendors</option>
              <option value="rejected">Rejected vendors</option>
            </select>

            <select
              value={documentFilter}
              onChange={(event) => setDocumentFilter(event.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
            >
              <option value="all">All document states</option>
              <option value="missing">Missing</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          {loading ? (
            <div className="space-y-4 p-6">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="grid gap-4 md:grid-cols-6">
                  {Array.from({ length: 6 }).map((__, cellIndex) => (
                    <div key={cellIndex} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ))}
            </div>
          ) : filteredVendors.length ? (
            <div className="relative max-h-[560px] overflow-auto">
              <table className="min-w-[1220px] w-full text-left">
                <thead className="sticky top-0 z-30 bg-slate-50 text-sm text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Vendor</th>
                    <th className="px-5 py-4 font-semibold">Contact</th>
                    <th className="px-5 py-4 font-semibold">Capability</th>
                    <th className="px-5 py-4 font-semibold">Required Docs</th>
                    <th className="px-5 py-4 font-semibold">Document State</th>
                    <th className="px-5 py-4 font-semibold">Readiness</th>
                    <th className="px-5 py-4 font-semibold">Created At</th>
                    <th className="sticky right-0 top-0 z-40 border-l border-slate-200 bg-slate-50 px-5 py-4 font-semibold shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.2)]">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {filteredVendors.map((vendor) => {
                    const { verifiedRequiredCount } = getVendorDocumentSummary(vendor)

                    return (
                      <tr key={vendor.id} className="bg-white">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-950">{getVendorName(vendor)}</p>
                          <p className="mt-1 text-xs text-slate-400">{vendor.business_type || "Business type not set"}</p>
                        </td>
                        <td className="px-5 py-4">
                          <p>{vendor.contact_person || "-"}</p>
                          <p className="mt-1 text-xs text-slate-400">{vendor.email || "-"}</p>
                        </td>
                        <td className="px-5 py-4">
                          {vendor.capability?.vehicle_type || "Not set"}
                          <p className="mt-1 text-xs text-slate-400">{vendor.capability?.service_type || "Not set"}</p>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <p className="font-semibold text-slate-900">
                              {verifiedRequiredCount}/{REQUIRED_VENDOR_DOCUMENTS.length}
                            </p>
                            <VendorStatusBadge status={vendor.documents_approved ? "verified" : "pending"} />
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <VendorStatusBadge status={vendor.document_status || "missing"} />
                        </td>
                        <td className="px-5 py-4">
                          <VendorStatusBadge status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
                        </td>
                        <td className="px-5 py-4">{formatVendorDate(vendor.created_at)}</td>
                        <td className="sticky right-0 z-20 border-l border-slate-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/account/vendor/review/${vendor.id}`)}
                              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                            >
                              Lihat Detail
                            </button>
                            <AccountActionMenu
                              disabled={actionBusy.startsWith(`${vendor.id}:`)}
                              labels={VENDOR_ACTION_LABELS}
                              buildPayload={(action, reason) => ({ action, reason })}
                              onAction={(payload) => handleReviewVendor(vendor.id, payload)}
                            />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 py-12 text-center text-sm text-slate-400">
              No vendors match the selected review filters.
            </div>
          )}
        </section>
      </div>
    </AccountManagementLayout>
  )
}

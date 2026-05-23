import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import AccountActionMenu from "../../components/admin/AccountActionMenu"
import {
  ApprovalErrorBanner,
  ApprovalFiltersCard,
  ApprovalMetricCard,
  ApprovalPagination,
  ApprovalPageHeader,
  ApprovalTableCard,
} from "../../components/admin/ApprovalWorkspace"
import { VendorStatusBadge } from "../../components/admin/VendorReviewPanel"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  formatVendorDate,
  getVendorDocumentSummary,
  getVendorName,
  normalizeVendorDocumentStatus,
} from "../../components/admin/vendorReviewUtils"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { listAllVendors, listVendorsPage, reviewVendor } from "../../lib/vendorsApi"

const VENDOR_ACTION_LABELS = {
  accept: "Approve",
  hold: "Send Back",
  reject: "Reject",
  holdReason: "Reason for send back",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the reason for this vendor action",
  save: "Save Action",
}

export default function VendorManagement() {
  const navigate = useNavigate()
  const [vendors, setVendors] = useState([])
  const [summaryVendors, setSummaryVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const [pageData, setPageData] = useState(null)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState("all")
  const [documentFilter, setDocumentFilter] = useState("all")
  const [search, setSearch] = useState("")

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadVendors(page)
    }, 200)
    return () => clearTimeout(timeoutId)
  }, [page, search, statusFilter])

  useEffect(() => {
    void loadSummary()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter])

  async function loadVendors(targetPage = page) {
    setLoading(true)
    setError("")

    try {
      const data = await listVendorsPage({
        page: targetPage,
        pageSize: 20,
        status: statusFilter === "all" ? undefined : statusFilter,
        search: search.trim() || undefined,
      })
      setPageData(data)
      setVendors(data.items || [])
    } catch (nextError) {
      setError(nextError.message)
      setPageData(null)
      setVendors([])
    } finally {
      setLoading(false)
    }
  }

  async function loadSummary() {
    try {
      const globalData = await listAllVendors()
      setSummaryVendors(globalData)
    } catch {
      setSummaryVendors([])
    }
  }

  async function handleReviewVendor(vendorId, payload) {
    setActionBusy(`${vendorId}:${payload.action}`)
    setError("")

    try {
      await reviewVendor(vendorId, payload)
      await Promise.all([loadVendors(page), loadSummary()])
    } catch (nextError) {
      setError(nextError.message)
      throw nextError
    } finally {
      setActionBusy("")
    }
  }

  const summary = useMemo(() => {
    return summaryVendors.reduce(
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
  }, [summaryVendors])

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
    <ProcurementLayout>
      <div className="mx-auto max-w-[1440px] space-y-6">
        <ApprovalPageHeader
          eyebrow="Vendor Qualification"
          title="Qualification review queue"
          description="Review qualification packages, inspect document completeness, and open a detailed page before publishing the qualification decision."
          action={
            <button
              type="button"
              onClick={() => void loadVendors(page)}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            >
              Refresh Data
            </button>
          }
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <ApprovalMetricCard label="Total Vendors" value={summary.total} helper="All vendor profiles" icon="building" tone="teal" />
          <ApprovalMetricCard label="Pending" value={summary.pending} helper="Waiting for approval decision" icon="clock" tone="amber" />
          <ApprovalMetricCard label="On Hold" value={summary.onHold} helper="Need follow-up or revision" icon="shield" tone="violet" />
          <ApprovalMetricCard label="Docs Verified" value={summary.verified} helper="Required documents verified" icon="shield" tone="emerald" />
          <ApprovalMetricCard label="Approved" value={summary.approved} helper="Can proceed to vendor selection" icon="check" tone="emerald" />
          <ApprovalMetricCard label="Rejected" value={summary.rejected} helper="Rejected vendor submissions" icon="x" tone="rose" />
        </div>

        <ApprovalFiltersCard>
          <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search vendor, contact, or email"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-teal-500"
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
            >
              <option value="all">All qualification status</option>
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
        </ApprovalFiltersCard>

        <ApprovalErrorBanner message={error} />

        <ApprovalTableCard>
          {loading ? (
            <div className="space-y-4 p-6">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="grid gap-4 md:grid-cols-9">
                  {Array.from({ length: 9 }).map((__, cellIndex) => (
                    <div key={cellIndex} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ))}
            </div>
          ) : filteredVendors.length ? (
            <>
            <div className="relative max-h-[560px] overflow-auto">
              <table className="min-w-[1380px] w-full text-left">
                <thead className="sticky top-0 z-30 bg-slate-50 text-sm text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Vendor</th>
                    <th className="px-5 py-4 font-semibold">Contact</th>
                    <th className="px-5 py-4 font-semibold">Capability</th>
                    <th className="px-5 py-4 font-semibold">Commercial</th>
                    <th className="px-5 py-4 font-semibold">Required Docs</th>
                    <th className="px-5 py-4 font-semibold">Document State</th>
                    <th className="px-5 py-4 font-semibold">Qualification</th>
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
                          <p className="font-semibold text-slate-900">
                            {vendor.price_range_min != null && vendor.price_range_max != null
                              ? `IDR ${Number(vendor.price_range_min).toLocaleString("id-ID")} - ${Number(vendor.price_range_max).toLocaleString("id-ID")}`
                              : "Price not set"}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">{vendor.pricing_model || "Pricing model not set"}</p>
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
                          <VendorStatusBadge status={vendor.qualification_status || "missing"} />
                        </td>
                        <td className="px-5 py-4">{formatVendorDate(vendor.created_at)}</td>
                        <td className="sticky right-0 z-20 border-l border-slate-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/procurement/vendors/${vendor.id}`)}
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
            <ApprovalPagination
              page={pageData?.page || page}
              totalPages={pageData?.total_pages || 0}
              total={pageData?.total || 0}
              pageSize={pageData?.page_size || 20}
              loading={loading}
              onPrevious={() => setPage((current) => Math.max(1, current - 1))}
              onNext={() => setPage((current) => Math.min(pageData?.total_pages || current, current + 1))}
            />
            </>
          ) : (
            <div className="px-4 py-12 text-center text-sm text-slate-400">
              No vendors match the selected review filters.
            </div>
          )}
        </ApprovalTableCard>
      </div>
    </ProcurementLayout>
  )
}

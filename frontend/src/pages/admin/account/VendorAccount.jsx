import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import AccountActionMenu from "../../../components/admin/AccountActionMenu"
import {
  ApprovalErrorBanner,
  ApprovalFiltersCard,
  ApprovalMetricCard,
  ApprovalPagination,
  ApprovalPageHeader,
  ApprovalTableCard,
} from "../../../components/admin/ApprovalWorkspace"
import {
  VendorStatusBadge,
} from "../../../components/admin/VendorReviewPanel"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  formatVendorDate,
  getVendorDocumentSummary,
  getVendorName,
  normalizeVendorDocumentStatus,
} from "../../../components/admin/vendorReviewUtils"
import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import { listVendorsPage, reviewVendor } from "../../../lib/vendorsApi"
import { usePreferences } from "../../../hooks/usePreferences"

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
  const { t } = usePreferences()
  const actionLabels = {
    accept: t("common.approve", VENDOR_ACTION_LABELS.accept),
    hold: t("common.hold", VENDOR_ACTION_LABELS.hold),
    reject: t("common.reject", VENDOR_ACTION_LABELS.reject),
    holdReason: t("account.reason_hold", VENDOR_ACTION_LABELS.holdReason),
    rejectReason: t("account.reason_reject", VENDOR_ACTION_LABELS.rejectReason),
    reasonPlaceholder: t("account.vendor_action_reason", VENDOR_ACTION_LABELS.reasonPlaceholder),
    save: t("account.save_action", VENDOR_ACTION_LABELS.save),
  }
  const [vendors, setVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const [pageData, setPageData] = useState(null)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState("pending")
  const [documentFilter, setDocumentFilter] = useState("all")
  const [search, setSearch] = useState("")

  const loadVendors = useCallback(async (targetPage = page) => {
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
  }, [page, search, statusFilter])

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadVendors(page)
    }, 200)
    return () => clearTimeout(timeoutId)
  }, [loadVendors, page])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter])

  async function handleReviewVendor(vendorId, payload) {
    setActionBusy(`${vendorId}:${payload.action}`)
    setError("")

    try {
      await reviewVendor(vendorId, payload)
      await loadVendors(page)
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
        if (vendor.status === "revision_requested") accumulator.sentBack += 1
        if (vendor.status === "on_hold") accumulator.onHold += 1
        if (vendor.status === "rejected") accumulator.rejected += 1
        if (vendor.documents_approved) accumulator.verified += 1
        return accumulator
      },
      { total: 0, approved: 0, pending: 0, sentBack: 0, onHold: 0, rejected: 0, verified: 0 }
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
      <div className="mx-auto max-w-[1440px] space-y-6">
        <ApprovalPageHeader
          eyebrow={t("account.vendor_oversight", "Vendor Qualification Oversight")}
          title={t("account.vendor_requests", "Vendor qualification requests")}
          description={t("account.vendor_requests_desc", "Review submitted qualification packages, inspect document completeness, and approve only when business readiness requirements are satisfied.")}
          action={
            <button
              type="button"
              onClick={() => void loadVendors(page)}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-100"
            >
              {t("account.refresh_data", "Refresh Data")}
            </button>
          }
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-7">
          <ApprovalMetricCard label={t("account.total_vendors", "Total Vendors")} value={summary.total} helper={t("account.all_vendor_profiles", "All vendor profiles")} icon="building" tone="teal" />
          <ApprovalMetricCard label={t("status.pending", "Pending")} value={summary.pending} helper={t("account.waiting_decision", "Waiting for approval decision")} icon="clock" tone="amber" />
          <ApprovalMetricCard label={t("status.send_back", "Sent Back")} value={summary.sentBack} helper={t("vendor.management.sent_back_help", "Waiting for vendor correction and resubmission")} icon="file" tone="amber" />
          <ApprovalMetricCard label={t("status.on_hold", "On Hold")} value={summary.onHold} helper={t("vendor.management.on_hold_help", "Review paused by procurement")} icon="shield" tone="violet" />
          <ApprovalMetricCard label={t("account.docs_verified", "Docs Verified")} value={summary.verified} helper={t("account.docs_verified_desc", "Required documents verified")} icon="shield" tone="emerald" />
          <ApprovalMetricCard label={t("status.approved", "Approved")} value={summary.approved} helper={t("account.vendor_selection_ready", "Can proceed to vendor selection")} icon="check" tone="emerald" />
          <ApprovalMetricCard label={t("status.rejected", "Rejected")} value={summary.rejected} helper={t("account.rejected_vendor_desc", "Rejected vendor submissions")} icon="x" tone="rose" />
        </div>

        <ApprovalFiltersCard>
          <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("common.search", "Search")}
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-300"
            />

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
            >
              <option value="all">{t("account.all_qualification", "All qualification status")}</option>
              <option value="pending">{t("account.pending_vendors", "Pending vendors")}</option>
              <option value="revision_requested">{t("status.send_back", "Sent back vendors")}</option>
              <option value="on_hold">{t("account.on_hold_vendors", "On hold vendors")}</option>
              <option value="approved">{t("account.approved_vendors", "Approved vendors")}</option>
              <option value="rejected">{t("account.rejected_vendors", "Rejected vendors")}</option>
            </select>

            <select
              value={documentFilter}
              onChange={(event) => setDocumentFilter(event.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
            >
              <option value="all">{t("account.all_document_states", "All document states")}</option>
              <option value="missing">{t("status.missing", "Missing")}</option>
              <option value="pending">{t("status.pending", "Pending")}</option>
              <option value="verified">{t("status.verified", "Verified")}</option>
              <option value="rejected">{t("status.rejected", "Rejected")}</option>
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
              <table className="min-w-[1360px] w-full text-left">
                <thead className="sticky top-0 z-30 bg-slate-50 text-sm text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)] dark:bg-slate-900 dark:text-slate-400 dark:shadow-[inset_0_-1px_0_0_rgb(30,41,59)]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">{t("common.vendor", "Vendor")}</th>
                    <th className="px-5 py-4 font-semibold">{t("common.contact", "Contact")}</th>
                    <th className="px-5 py-4 font-semibold">{t("common.capability", "Capability")}</th>
                    <th className="px-5 py-4 font-semibold">{t("account.selection", "Selection")}</th>
                    <th className="px-5 py-4 font-semibold">{t("account.required_docs", "Required Docs")}</th>
                    <th className="px-5 py-4 font-semibold">{t("account.document_state", "Document State")}</th>
                    <th className="px-5 py-4 font-semibold">{t("account.qualification", "Qualification")}</th>
                    <th className="px-5 py-4 font-semibold">{t("common.created_at", "Created At")}</th>
                    <th className="sticky right-0 top-0 z-40 border-l border-slate-200 bg-slate-50 px-5 py-4 font-semibold shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.2)] dark:border-slate-800 dark:bg-slate-900">
                      {t("common.action", "Action")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                  {filteredVendors.map((vendor) => {
                    const { verifiedRequiredCount } = getVendorDocumentSummary(vendor)

                    return (
                      <tr key={vendor.id} className="bg-white dark:bg-slate-950">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-950 dark:text-slate-50">{getVendorName(vendor)}</p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.business_type || t("account.business_type_not_set", "Business type not set")}</p>
                        </td>
                        <td className="px-5 py-4">
                          <p>{vendor.contact_person || "-"}</p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.email || "-"}</p>
                        </td>
                        <td className="px-5 py-4">
                          {vendor.capability?.vehicle_type || t("common.not_set", "Not set")}
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.capability?.service_type || t("common.not_set", "Not set")}</p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900 dark:text-slate-50">{t(`vendor.selection_recommendation.${vendor.selection_recommendation || "pending"}`, vendor.selection_recommendation || "Pending")}</p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t("procurement.profile.score", "Score")} {vendor.selection_score ?? "-"}</p>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <p className="font-semibold text-slate-900 dark:text-slate-50">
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
                        <td className="sticky right-0 z-20 border-l border-slate-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)] dark:border-slate-800 dark:bg-slate-950">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/account/vendor/review/${vendor.id}`)}
                              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-300/70 dark:text-teal-100 dark:hover:bg-teal-300/10"
                            >
                              {t("common.view_detail", "View Detail")}
                            </button>
                            <AccountActionMenu
                              disabled={
                                actionBusy.startsWith(`${vendor.id}:`) ||
                                vendor.status !== "pending" ||
                                !vendor.submitted_for_review_at ||
                                Number(vendor.revision_count || 0) >= 3
                              }
                              acceptDisabled={!vendor.profile_complete || !vendor.documents_approved}
                              acceptHelper={t("account.approve_requirements", "Approval requires a complete profile and verified required documents.")}
                              labels={actionLabels}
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
            <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t("account.no_vendor_match", "No vendors match the selected review filters.")}
            </div>
          )}
        </ApprovalTableCard>
      </div>
    </AccountManagementLayout>
  )
}

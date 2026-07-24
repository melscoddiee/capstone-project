import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  ApprovalErrorBanner,
  ApprovalFiltersCard,
  ApprovalLoadingState,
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
import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { listAllVendors, listVendorsPage } from "../../lib/vendorsApi"

const VENDOR_PAGE_SIZE = 20

export default function VendorManagement() {
  const navigate = useNavigate()
  const { language, t } = usePreferences()
  const [vendors, setVendors] = useState([])
  const [queueSummaryVendors, setQueueSummaryVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [pageData, setPageData] = useState(null)
  const [page, setPage] = useState(1)
  const [qualificationFilter, setQualificationFilter] = useState("all")
  const [documentFilter, setDocumentFilter] = useState("all")
  const [startDateFilter, setStartDateFilter] = useState("")
  const [endDateFilter, setEndDateFilter] = useState("")
  const [search, setSearch] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const hasGlobalFilter =
    Boolean(search.trim()) ||
    qualificationFilter !== "all" ||
    documentFilter !== "all" ||
    Boolean(startDateFilter) ||
    Boolean(endDateFilter)

  const loadVendors = useCallback(async (targetPage = page) => {
    setLoading(true)
    setError("")

    try {
      if (hasGlobalFilter) {
        const items = await listAllVendors({
          pageSize: 100,
          search: search.trim() || undefined,
        })
        setPageData({
          items,
          total: items.length,
          page: 1,
          page_size: items.length,
          total_pages: 1,
          has_next: false,
          has_previous: false,
        })
        setVendors(items)
        return
      }

      const [data, queueItems] = await Promise.all([
        listVendorsPage({
          page: targetPage,
          pageSize: 20,
          search: search.trim() || undefined,
          reviewQueue: true,
        }),
        listAllVendors({
          pageSize: 100,
          search: search.trim() || undefined,
          reviewQueue: true,
        }),
      ])
      setPageData(data)
      setVendors(data.items || [])
      setQueueSummaryVendors(queueItems)
    } catch (nextError) {
      setError(nextError.message)
      setPageData(null)
      setVendors([])
    } finally {
      setLoading(false)
    }
  }, [hasGlobalFilter, page, search])

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadVendors(page)
    }, 200)
    return () => clearTimeout(timeoutId)
  }, [loadVendors, page])

  useEffect(() => {
    setPage(1)
  }, [documentFilter, endDateFilter, qualificationFilter, search, startDateFilter])

  const filteredVendors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return vendors.filter((vendor) => {
      const documentStatus = normalizeVendorDocumentStatus(vendor.document_status)
      const qualificationStatus = normalizeVendorDocumentStatus(vendor.qualification_status)
      const createdAt = vendor.created_at ? new Date(vendor.created_at) : null
      const createdTime = createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.getTime() : null
      const startTime = startDateFilter ? new Date(`${startDateFilter}T00:00:00`).getTime() : null
      const endTime = endDateFilter ? new Date(`${endDateFilter}T23:59:59`).getTime() : null
      const matchesQualification = qualificationFilter === "all" || qualificationStatus === qualificationFilter
      const matchesDocument =
        documentFilter === "all" ||
        documentStatus === documentFilter ||
        (documentFilter === "verified" && vendor.documents_approved)
      const matchesStartDate = !startTime || (createdTime != null && createdTime >= startTime)
      const matchesEndDate = !endTime || (createdTime != null && createdTime <= endTime)
      const matchesSearch =
        !normalizedSearch ||
        getVendorName(vendor).toLowerCase().includes(normalizedSearch) ||
        (vendor.email || "").toLowerCase().includes(normalizedSearch) ||
        (vendor.contact_person || "").toLowerCase().includes(normalizedSearch)

      return matchesQualification && matchesDocument && matchesStartDate && matchesEndDate && matchesSearch
    })
  }, [documentFilter, endDateFilter, qualificationFilter, search, startDateFilter, vendors])
  const summary = useMemo(() => {
    const summarySource = hasGlobalFilter ? filteredVendors : queueSummaryVendors
    return {
      total: hasGlobalFilter ? filteredVendors.length : pageData?.total ?? queueSummaryVendors.length,
      approved: summarySource.filter((vendor) => vendor.ready_for_selection || ["qualified", "qualified_with_note"].includes(vendor.qualification_status)).length,
      pending: summarySource.filter((vendor) => vendor.status === "pending").length,
      onHold: summarySource.filter((vendor) => ["on_hold", "revision_requested"].includes(vendor.status)).length,
      rejected: summarySource.filter((vendor) => vendor.status === "rejected").length,
      verified: summarySource.filter((vendor) => vendor.documents_approved).length,
    }
  }, [filteredVendors, hasGlobalFilter, pageData?.total, queueSummaryVendors])
  const activeFilterCount = [
    qualificationFilter !== "all",
    documentFilter !== "all",
    Boolean(startDateFilter),
    Boolean(endDateFilter),
  ].filter(Boolean).length
  const filteredTotalPages = Math.max(1, Math.ceil(filteredVendors.length / VENDOR_PAGE_SIZE))
  const filteredPage = Math.min(page, filteredTotalPages)
  const filteredStartIndex = (filteredPage - 1) * VENDOR_PAGE_SIZE
  const displayedVendors = hasGlobalFilter
    ? filteredVendors.slice(filteredStartIndex, filteredStartIndex + VENDOR_PAGE_SIZE)
    : filteredVendors
  const reviewBlockers = [
    summary.pending ? `${summary.pending} vendor(s) waiting qualification decision` : "",
    summary.onHold ? `${summary.onHold} vendor(s) sent back/on hold` : "",
    summary.total && summary.verified < summary.total ? "some vendors still need required document verification" : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : reviewBlockers[0] || "ready",
    },
    visibleActions: [
      "Refresh Data",
      "Search vendor",
      "Open vendor filter panel",
      "Filter qualification status",
      "Filter document state",
      "Filter created date range",
      "Open vendor detail",
      "Open Ranking & Recommendation for qualified vendors",
    ],
    summaryCards: [
      { label: "Total Vendors", value: summary.total },
      { label: "Pending", value: summary.pending },
      { label: "Docs Verified", value: summary.verified },
      { label: "Qualified Pool", value: summary.approved },
      { label: "Rejected", value: summary.rejected },
    ],
    pageData: {
      readyForEvaluation: summary.verified,
      readinessBlockers: reviewBlockers,
      defaultQueue: "excludes vendors already approved as qualified or qualified with note",
      filters: { search: search.trim(), qualificationFilter, documentFilter, startDateFilter, endDateFilter },
      nextRecommendedStep: reviewBlockers[0] || "Open vendor detail before publishing qualification decision",
    },
  })

  return (
    <ProcurementLayout>
      <div className="w-full space-y-6">
        <ApprovalPageHeader
          eyebrow="Vendor Review"
          title="Vendor review queue"
          description="Validate vendor profiles and documents, then move qualified vendors into Ranking & Recommendation."
          action={
            <button
              type="button"
              onClick={() => void loadVendors(page)}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-100"
            >
              Refresh Data
            </button>
          }
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <ApprovalMetricCard label="Total Vendors" value={summary.total} helper="All vendor profiles" icon="building" tone="teal" />
          <ApprovalMetricCard label="Pending" value={summary.pending} helper="Waiting for qualification decision" icon="clock" tone="amber" />
          <ApprovalMetricCard label="On Hold" value={summary.onHold} helper="Need follow-up or revision" icon="shield" tone="violet" />
          <ApprovalMetricCard label="Docs Verified" value={summary.verified} helper="Required documents verified" icon="shield" tone="emerald" />
          <ApprovalMetricCard label="Qualified Pool" value={summary.approved} helper="Can proceed to ranking and recommendation" icon="check" tone="emerald" />
          <ApprovalMetricCard label="Rejected" value={summary.rejected} helper="Rejected vendor submissions" icon="x" tone="rose" />
        </div>

        <ApprovalFiltersCard>
          <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search vendor, contact, or email"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-300"
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => setFiltersOpen((current) => !current)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 lg:w-auto"
              >
                <DashboardIcon name="filter" className="h-4 w-4" />
                Filter
                {activeFilterCount ? (
                  <span className="rounded-full bg-teal-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-teal-300 dark:text-slate-950">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {filtersOpen ? (
                <div className="absolute right-0 z-50 mt-3 w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-950 sm:w-[420px]">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Filter vendors</p>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-900 dark:hover:text-slate-200"
                      aria-label="Close filter panel"
                    >
                      <DashboardIcon name="x" className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Qualification
                      </span>
                      <select
                        value={qualificationFilter}
                        onChange={(event) => setQualificationFilter(event.target.value)}
                        className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
                      >
                        <option value="all">All qualifications</option>
                        <option value="qualified">Qualified</option>
                        <option value="qualified_with_note">Qualified with note</option>
                        <option value="not_qualified">Not qualified</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Document state
                      </span>
                      <select
                        value={documentFilter}
                        onChange={(event) => setDocumentFilter(event.target.value)}
                        className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
                      >
                        <option value="all">All documents</option>
                        <option value="missing">Missing</option>
                        <option value="pending">Pending</option>
                        <option value="verified">Verified</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Start date
                      </span>
                      <input
                        type="date"
                        value={startDateFilter}
                        onChange={(event) => setStartDateFilter(event.target.value)}
                        className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        End date
                      </span>
                      <input
                        type="date"
                        value={endDateFilter}
                        onChange={(event) => setEndDateFilter(event.target.value)}
                        className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-300"
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setQualificationFilter("all")
                        setDocumentFilter("all")
                        setStartDateFilter("")
                        setEndDateFilter("")
                      }}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200"
                    >
                      Apply Filter
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </ApprovalFiltersCard>

        <ApprovalErrorBanner message={error} />

        <ApprovalTableCard>
          {loading ? (
            <ApprovalLoadingState
              message="Loading vendor review queue..."
              detail={hasGlobalFilter ? "Checking matching vendors across the review dataset." : "Preparing vendors that still need a qualification decision."}
            />
          ) : displayedVendors.length ? (
            <>
            <div className="relative max-h-[560px] overflow-auto">
              <table className="min-w-[1380px] w-full text-left">
                <thead className="sticky top-0 z-30 bg-slate-50 text-sm text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)] dark:bg-slate-900 dark:text-slate-400 dark:shadow-[inset_0_-1px_0_0_rgb(30,41,59)]">
                  <tr>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.vendor", "Vendor")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.contact", "Contact")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.capability", "Capability")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.commercial", "Commercial")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.required_docs", "Required Docs")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.document_state", "Document State")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.management.qualification", "Qualification")}</th>
                    <th className="px-5 py-4 font-semibold">{t("vendor.review.created_at", "Created At")}</th>
                    <th className="sticky right-0 top-0 z-40 border-l border-slate-200 bg-slate-50 px-5 py-4 font-semibold shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.2)] dark:border-slate-800 dark:bg-slate-900">
                      {t("common.actions", "Actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                  {displayedVendors.map((vendor) => {
                    const { verifiedRequiredCount } = getVendorDocumentSummary(vendor)

                    return (
                      <tr key={vendor.id} className="bg-white dark:bg-slate-950">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-950 dark:text-slate-50">{getVendorName(vendor)}</p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.business_type || t("vendor.management.business_type_not_set", "Business type not set")}</p>
                        </td>
                        <td className="px-5 py-4">
                          <p>{vendor.contact_person || "-"}</p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.email || "-"}</p>
                        </td>
                        <td className="px-5 py-4">
                          {vendor.capability?.vehicle_type || t("vendor.review.not_specified", "Not specified")}
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.capability?.service_type || t("vendor.review.not_specified", "Not specified")}</p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900 dark:text-slate-50">
                            {vendor.price_range_min != null && vendor.price_range_max != null
                              ? `IDR ${Number(vendor.price_range_min).toLocaleString(language === "id" ? "id-ID" : "en-US")} - ${Number(vendor.price_range_max).toLocaleString(language === "id" ? "id-ID" : "en-US")}`
                              : t("vendor.review.price_not_set", "Price not set")}
                          </p>
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{vendor.pricing_model || t("vendor.management.pricing_model_not_set", "Pricing model not set")}</p>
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
                        <td className="px-5 py-4">{formatVendorDate(vendor.created_at, language)}</td>
                        <td className="sticky right-0 z-20 border-l border-slate-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)] dark:border-slate-800 dark:bg-slate-950">
                          <div className="flex items-center">
                            <button
                              type="button"
                              onClick={() => navigate(`/procurement/vendors/${vendor.id}`)}
                              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-300/70 dark:text-teal-100 dark:hover:bg-teal-300/10"
                            >
                              {t("vendor.management.view_detail", "View Detail")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {hasGlobalFilter ? (
              <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {t("approval.pagination.showing_prefix", "Showing")}{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {filteredVendors.length ? filteredStartIndex + 1 : 0}
                  </span>{" "}
                  -
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {Math.min(filteredStartIndex + displayedVendors.length, filteredVendors.length)}
                  </span>{" "}
                  {t("approval.pagination.of", "of")}{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{filteredVendors.length}</span>{" "}
                  {t("vendor.management.matching_vendors", "matching vendors")}
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    {t("approval.pagination.page", "Page")} {filteredPage} / {filteredTotalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={loading || filteredPage <= 1}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-900"
                  >
                    {t("approval.pagination.previous", "Previous")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.min(filteredTotalPages, current + 1))}
                    disabled={loading || filteredPage >= filteredTotalPages}
                    className="rounded-xl border border-teal-200 px-4 py-2 text-sm font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-100"
                  >
                    {t("approval.pagination.next", "Next")}
                  </button>
                </div>
              </div>
            ) : (
              <ApprovalPagination
                page={pageData?.page || page}
                totalPages={pageData?.total_pages || 0}
                total={pageData?.total || 0}
                pageSize={pageData?.page_size || 20}
                loading={loading}
                onPrevious={() => setPage((current) => Math.max(1, current - 1))}
                onNext={() => setPage((current) => Math.min(pageData?.total_pages || current, current + 1))}
              />
            )}
            </>
          ) : (
            <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {hasGlobalFilter
                ? t("vendor.management.empty", "No vendors match the selected review filters.")
                : t("vendor.management.empty_review_queue", "No vendors are waiting for review. Qualified vendors are available in Ranking & Recommendation.")}
            </div>
          )}
        </ApprovalTableCard>
      </div>
    </ProcurementLayout>
  )
}

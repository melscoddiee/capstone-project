import { useEffect, useMemo, useState } from "react"

import DashboardIcon from "../../../components/layout/DashboardIcon"
import AdminLayout from "../../../components/layout/AdminLayout"
import {
  approveVendor,
  listVendors,
  rejectVendor,
  rejectVendorDocument,
  verifyVendorDocument,
} from "../../../lib/vendorsApi"

const REQUIRED_DOCUMENTS = ["SIUP", "NPWP", "CERTIFICATION", "PROJECT_HISTORY"]

function normalizeDocumentStatus(status) {
  return status || "missing"
}

function isDocumentVerified(document) {
  return ["verified", "approved"].includes(document?.status)
}

function formatDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function getVendorName(vendor) {
  return vendor?.company_name || vendor?.name || "Unnamed Vendor"
}

function StatusBadge({ status }) {
  const normalized = normalizeDocumentStatus(status)
  const tones = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    missing: "bg-slate-50 text-slate-600 ring-slate-200",
    ready: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    incomplete: "bg-rose-50 text-rose-700 ring-rose-200",
    complete: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${tones[normalized] || tones.missing}`}>
      {normalized}
    </span>
  )
}

function MetricCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
    slate: "bg-slate-50 text-slate-700",
  }

  return (
    <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone] || tones.teal}`}>
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500">{helper}</p>
    </div>
  )
}

function DocumentReviewCard({
  vendorId,
  document,
  actionBusy,
  onVerify,
  onReject,
}) {
  const status = normalizeDocumentStatus(document.status)
  const busyKey = `${vendorId}:${document.id}`

  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-teal-700 ring-1 ring-slate-100">
              <DashboardIcon name="file" className="h-4 w-4" />
            </div>
            <div>
              <p className="font-semibold text-slate-900">{document.document_type}</p>
              <p className="mt-1 text-xs text-slate-400">
                Uploaded {formatDate(document.updated_at || document.created_at)}
              </p>
            </div>
            <StatusBadge status={status} />
          </div>
          <a
            href={document.file_url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-teal-700 underline"
          >
            View uploaded document
            <DashboardIcon name="chevronRight" className="h-4 w-4" />
          </a>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onVerify(vendorId, document.id)}
            disabled={actionBusy === `${busyKey}:verify` || status === "verified"}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <DashboardIcon name="check" className="h-4 w-4" />
            {status === "verified" ? "Verified" : "Verify"}
          </button>
          <button
            type="button"
            onClick={() => onReject(vendorId, document.id)}
            disabled={actionBusy === `${busyKey}:reject` || status === "rejected"}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <DashboardIcon name="x" className="h-4 w-4" />
            Reject
          </button>
        </div>
      </div>
    </div>
  )
}

function VendorReviewCard({
  vendor,
  actionBusy,
  onVerifyDocument,
  onRejectDocument,
  onApproveVendor,
  onRejectVendor,
}) {
  const documentsByType = (vendor.documents || []).reduce((accumulator, document) => {
    accumulator[document.document_type] = document
    return accumulator
  }, {})
  const verifiedRequiredCount = REQUIRED_DOCUMENTS.filter((type) =>
    isDocumentVerified(documentsByType[type])
  ).length
  const uploadedRequiredCount = REQUIRED_DOCUMENTS.filter((type) => documentsByType[type]).length

  return (
    <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-semibold text-slate-950">{getVendorName(vendor)}</h2>
            <StatusBadge status={vendor.status} />
            <StatusBadge status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {vendor.contact_person || "-"} / {vendor.email || "-"} / {vendor.phone || "-"}
          </p>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Capability: {vendor.capability?.vehicle_type || "Not set"} / {vendor.capability?.service_type || "Not set"}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 xl:w-[520px]">
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Profile</p>
            <div className="mt-2">
              <StatusBadge status={vendor.profile_complete ? "complete" : "incomplete"} />
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Required Docs</p>
            <p className="mt-2 text-sm font-semibold text-slate-800">
              {verifiedRequiredCount}/{REQUIRED_DOCUMENTS.length} verified
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Document State</p>
            <div className="mt-2">
              <StatusBadge status={vendor.document_status || "missing"} />
            </div>
          </div>
        </div>
      </div>

      {vendor.validation_issues?.length ? (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
          {vendor.validation_issues.join(" ")}
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {(vendor.documents || []).length ? (
            vendor.documents.map((document) => (
              <DocumentReviewCard
                key={document.id}
                vendorId={vendor.id}
                document={document}
                actionBusy={actionBusy}
                onVerify={onVerifyDocument}
                onReject={onRejectDocument}
              />
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
              No documents uploaded yet.
            </div>
          )}
        </div>

        <aside className="rounded-lg border border-slate-100 bg-slate-50 p-5">
          <div className="flex items-center gap-3">
            <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
            <p className="font-semibold text-slate-950">Approval rule</p>
          </div>
          <div className="mt-4 space-y-3">
            {[
              ["Profile completed", vendor.profile_complete],
              ["Required documents uploaded", uploadedRequiredCount === REQUIRED_DOCUMENTS.length],
              ["Required documents verified", vendor.documents_approved],
            ].map(([label, done]) => (
              <div key={label} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-3">
                <span className="text-sm font-medium text-slate-700">{label}</span>
                <StatusBadge status={done ? "complete" : "pending"} />
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onApproveVendor(vendor.id)}
              disabled={actionBusy === `${vendor.id}:approve` || !vendor.is_vendor_valid || vendor.status === "approved"}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              title={
                vendor.is_vendor_valid
                  ? "Approve vendor"
                  : "Required profile and documents must be verified first"
              }
            >
              <DashboardIcon name="check" className="h-4 w-4" />
              {vendor.status === "approved" ? "Vendor Approved" : "Approve Vendor"}
            </button>
            <button
              type="button"
              onClick={() => onRejectVendor(vendor.id)}
              disabled={actionBusy === `${vendor.id}:reject` || vendor.status === "rejected"}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <DashboardIcon name="x" className="h-4 w-4" />
              Reject Vendor
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}

export default function VendorAccount() {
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

  async function handleVerifyDocument(vendorId, documentId) {
    setActionBusy(`${vendorId}:${documentId}:verify`)
    setError("")

    try {
      await verifyVendorDocument(vendorId, documentId)
      await loadVendors()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleRejectDocument(vendorId, documentId) {
    setActionBusy(`${vendorId}:${documentId}:reject`)
    setError("")

    try {
      await rejectVendorDocument(vendorId, documentId)
      await loadVendors()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleApproveVendor(vendorId) {
    setActionBusy(`${vendorId}:approve`)
    setError("")

    try {
      await approveVendor(vendorId)
      await loadVendors()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleRejectVendor(vendorId) {
    setActionBusy(`${vendorId}:reject`)
    setError("")

    try {
      await rejectVendor(vendorId)
      await loadVendors()
    } catch (nextError) {
      setError(nextError.message)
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
        if (vendor.status === "rejected") accumulator.rejected += 1
        if (vendor.documents_approved) accumulator.verified += 1
        return accumulator
      },
      { total: 0, approved: 0, pending: 0, rejected: 0, verified: 0 }
    )
  }, [vendors])

  const filteredVendors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return vendors.filter((vendor) => {
      const documentStatus = normalizeDocumentStatus(vendor.document_status)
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
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Vendor Verification
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Document review and vendor approval
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Verify required vendor documents before approving the account. Procurement can evaluate vendors only after this flow is complete.
              </p>
            </div>

            <button
              type="button"
              onClick={loadVendors}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
            >
              <DashboardIcon name="activity" className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Total Vendors" value={summary.total} helper="All vendor profiles" icon="building" tone="teal" />
          <MetricCard label="Pending" value={summary.pending} helper="Waiting for admin decision" icon="clock" tone="amber" />
          <MetricCard label="Docs Verified" value={summary.verified} helper="Required documents verified" icon="shield" tone="emerald" />
          <MetricCard label="Approved" value={summary.approved} helper="Can enter procurement evaluation" icon="check" tone="emerald" />
          <MetricCard label="Rejected" value={summary.rejected} helper="Rejected vendor submissions" icon="x" tone="rose" />
        </div>

        <section className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px]">
            <div className="flex h-11 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4">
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
              className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
            >
              <option value="all">All vendor status</option>
              <option value="pending">Pending vendors</option>
              <option value="approved">Approved vendors</option>
              <option value="rejected">Rejected vendors</option>
            </select>

            <select
              value={documentFilter}
              onChange={(event) => setDocumentFilter(event.target.value)}
              className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-teal-500"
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
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
                <div className="h-6 w-56 animate-pulse rounded bg-slate-100" />
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredVendors.length ? (
          <div className="space-y-5">
            {filteredVendors.map((vendor) => (
              <VendorReviewCard
                key={vendor.id}
                vendor={vendor}
                actionBusy={actionBusy}
                onVerifyDocument={handleVerifyDocument}
                onRejectDocument={handleRejectDocument}
                onApproveVendor={handleApproveVendor}
                onRejectVendor={handleRejectVendor}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-400">
            No vendors match the selected review filters.
          </div>
        )}
      </div>
    </AdminLayout>
  )
}

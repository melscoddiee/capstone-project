import { useEffect, useState } from "react"

import ProcurementLayout from "../../components/layout/ProcurementLayout"
import {
  approveVendor,
  approveVendorDocument,
  listVendors,
  rejectVendor,
  rejectVendorDocument,
} from "../../lib/vendorsApi"


function StatusPill({ status }) {
  const styles = {
    pending: "bg-amber-100 text-amber-700",
    approved: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
    missing: "bg-slate-100 text-slate-600",
    ready: "bg-emerald-100 text-emerald-700",
    incomplete: "bg-rose-100 text-rose-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${styles[status] || "bg-slate-100 text-slate-600"}`}>
      {status || "-"}
    </span>
  )
}


function DocumentChip({ vendorId, document, actionBusy, onApprove, onReject }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <p className="font-semibold text-slate-900">{document.document_type}</p>
            <StatusPill status={document.status} />
          </div>
          <a
            href={document.file_url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-sm text-teal-700 underline"
          >
            Open document
          </a>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onApprove(vendorId, document.id)}
            disabled={actionBusy === `${vendorId}:${document.id}:approve`}
            className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={() => onReject(vendorId, document.id)}
            disabled={actionBusy === `${vendorId}:${document.id}:reject`}
            className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            Reject
          </button>
        </div>
      </div>
    </div>
  )
}


export default function VendorManagement() {
  const [vendors, setVendors] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")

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
    } finally {
      setLoading(false)
    }
  }

  async function handleApproveDocument(vendorId, documentId) {
    setActionBusy(`${vendorId}:${documentId}:approve`)
    setError("")

    try {
      await approveVendorDocument(vendorId, documentId)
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

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Vendor Review Queue</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Procurement reviews vendor profile completeness, validates documents, and approves vendors only when all required conditions are satisfied.
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded-[32px] bg-white p-10 text-center text-sm text-slate-400 shadow-sm ring-1 ring-slate-100">
            Loading vendor review queue...
          </div>
        )}

        {!loading && vendors.length === 0 && (
          <div className="rounded-[32px] bg-white p-10 text-center text-sm text-slate-400 shadow-sm ring-1 ring-slate-100">
            No vendors have entered the review queue yet.
          </div>
        )}

        {!loading &&
          vendors.map((vendor) => (
            <div key={vendor.id} className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-semibold text-slate-900">{vendor.company_name || vendor.name}</h2>
                    <StatusPill status={vendor.status} />
                    <StatusPill status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
                  </div>
                  <p className="mt-2 text-sm text-slate-500">
                    Contact: {vendor.contact_person || "-"} • {vendor.email || "-"} • {vendor.phone || "-"}
                  </p>
                  <p className="mt-2 text-sm text-slate-500">
                    Capability: {vendor.capability?.vehicle_type || "-"} / {vendor.capability?.service_type || "-"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <StatusPill status={vendor.document_status || "missing"} />
                  <StatusPill status={vendor.profile_complete ? "approved" : "pending"} />
                </div>
              </div>

              {vendor.validation_issues?.length ? (
                <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700">
                  {vendor.validation_issues.join(" ")}
                </div>
              ) : null}

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">Profile</p>
                  <p className="mt-2 text-base text-slate-700">{vendor.profile_complete ? "Complete" : "Incomplete"}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">Documents</p>
                  <p className="mt-2 text-base text-slate-700">
                    {vendor.documents_approved ? "Approved" : vendor.document_status || "Missing"}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">Readiness</p>
                  <p className="mt-2 text-base text-slate-700">
                    {vendor.ready_for_evaluation ? "Ready for evaluation" : "Incomplete"}
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                {vendor.documents?.length ? (
                  vendor.documents.map((document) => (
                    <DocumentChip
                      key={document.id}
                      vendorId={vendor.id}
                      document={document}
                      actionBusy={actionBusy}
                      onApprove={handleApproveDocument}
                      onReject={handleRejectDocument}
                    />
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-400">
                    No documents uploaded yet.
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleApproveVendor(vendor.id)}
                  disabled={
                    actionBusy === `${vendor.id}:approve` ||
                    !vendor.is_vendor_valid ||
                    vendor.status === "approved"
                  }
                  className="rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {vendor.status === "approved" ? "Approved" : "Approve Vendor"}
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectVendor(vendor.id)}
                  disabled={actionBusy === `${vendor.id}:reject` || vendor.status === "rejected"}
                  className="rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Reject Vendor
                </button>
              </div>
            </div>
          ))}
      </div>
    </ProcurementLayout>
  )
}

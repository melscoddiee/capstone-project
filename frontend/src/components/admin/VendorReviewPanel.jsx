import DashboardIcon from "../layout/DashboardIcon"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  formatVendorDate,
  getVendorDocumentSummary,
  getVendorName,
  normalizeVendorDocumentStatus,
} from "./vendorReviewUtils"

export function VendorStatusBadge({ status }) {
  const normalized = normalizeVendorDocumentStatus(status)
  const tones = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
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

export function VendorMetricCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
    violet: "bg-violet-50 text-violet-700",
  }

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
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

function DetailField({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 text-sm font-medium text-slate-800">{value || "-"}</p>
    </div>
  )
}

function RequirementChecklist({ vendor, uploadedRequiredCount }) {
  const checks = [
    ["Profile completed", vendor.profile_complete],
    ["Required documents uploaded", uploadedRequiredCount === REQUIRED_VENDOR_DOCUMENTS.length],
    ["Required documents verified", vendor.documents_approved],
    ["Ready for evaluation", vendor.ready_for_evaluation],
  ]

  return (
    <div className="space-y-3">
      {checks.map(([label, done]) => (
        <div key={label} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3">
          <span className="text-sm font-medium text-slate-700">{label}</span>
          <VendorStatusBadge status={done ? "complete" : "pending"} />
        </div>
      ))}
    </div>
  )
}

function DocumentActionButtons({
  vendorId,
  document,
  actionBusy,
  onVerify,
  onReject,
}) {
  const status = normalizeVendorDocumentStatus(document.status)
  const busyKey = `${vendorId}:${document.id}`

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <a
        href={document.file_url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
      >
        <DashboardIcon name="file" className="h-4 w-4" />
        View
      </a>
      <button
        type="button"
        onClick={() => onVerify(vendorId, document.id)}
        disabled={actionBusy === `${busyKey}:verify` || status === "verified"}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <DashboardIcon name="check" className="h-4 w-4" />
        {status === "verified" ? "Verified" : "Verify"}
      </button>
      <button
        type="button"
        onClick={() => onReject(vendorId, document.id)}
        disabled={actionBusy === `${busyKey}:reject` || status === "rejected"}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <DashboardIcon name="x" className="h-4 w-4" />
        Reject
      </button>
    </div>
  )
}

export default function VendorReviewPanel({
  vendor,
  actionBusy,
  onVerifyDocument,
  onRejectDocument,
  onApproveVendor,
  onRejectVendor,
}) {
  const { uploadedRequiredCount } = getVendorDocumentSummary(vendor)
  const documents = vendor.documents || []

  return (
    <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-100 bg-white p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-xl font-semibold text-slate-950">{getVendorName(vendor)}</h3>
            <VendorStatusBadge status={vendor.status} />
            <VendorStatusBadge status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Review the company profile, document completeness, and business readiness before approving this vendor.
          </p>

          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <DetailField label="Contact Person" value={vendor.contact_person} />
            <DetailField label="Email" value={vendor.email} />
            <DetailField label="Phone" value={vendor.phone} />
            <DetailField label="Business Type" value={vendor.business_type} />
            <DetailField label="Capability" value={`${vendor.capability?.vehicle_type || "Not set"} / ${vendor.capability?.service_type || "Not set"}`} />
            <DetailField label="Created At" value={formatVendorDate(vendor.created_at)} />
          </div>

          <div className="mt-3">
            <DetailField label="Address" value={vendor.address} />
          </div>

          {vendor.review_note ? (
            <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-6 text-violet-800">
              Latest review note: {vendor.review_note}
            </div>
          ) : null}

          {vendor.validation_issues?.length ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
              {vendor.validation_issues.join(" ")}
            </div>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-lg font-semibold text-slate-950">Document completeness</h3>
            <p className="mt-1 text-sm text-slate-500">Inspect required documents and manage verification directly from this table.</p>
          </div>

          <div className="overflow-auto">
            <table className="min-w-[820px] w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Document</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Required</th>
                  <th className="px-5 py-3 font-semibold">Uploaded At</th>
                  <th className="px-5 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {documents.length ? (
                  documents.map((document) => (
                    <tr key={document.id}>
                      <td className="px-5 py-4 font-semibold text-slate-900">{document.document_type}</td>
                      <td className="px-5 py-4">
                        <VendorStatusBadge status={document.status} />
                      </td>
                      <td className="px-5 py-4">
                        <VendorStatusBadge status={REQUIRED_VENDOR_DOCUMENTS.includes(document.document_type) ? "complete" : "pending"} />
                      </td>
                      <td className="px-5 py-4">{formatVendorDate(document.updated_at || document.created_at)}</td>
                      <td className="px-5 py-4">
                        <DocumentActionButtons
                          vendorId={vendor.id}
                          document={document}
                          actionBusy={actionBusy}
                          onVerify={onVerifyDocument}
                          onReject={onRejectDocument}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" className="px-5 py-10 text-center text-slate-400">
                      No documents uploaded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <aside className="space-y-5">
        <div className="rounded-2xl border border-slate-100 bg-white p-5">
          <div className="flex items-center gap-3">
            <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
            <h3 className="text-lg font-semibold text-slate-950">Approval checklist</h3>
          </div>
          <div className="mt-4">
            <RequirementChecklist vendor={vendor} uploadedRequiredCount={uploadedRequiredCount} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 bg-white p-5">
          <h3 className="text-lg font-semibold text-slate-950">Vendor decision</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Vendor approval stays blocked until required profile data and documents are complete and verified.
          </p>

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
        </div>
      </aside>
    </div>
  )
}

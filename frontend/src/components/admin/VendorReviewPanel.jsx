import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"

import DashboardIcon from "../layout/DashboardIcon"
import { getVendorDocumentLabel, getVendorDocumentRequirementLabel } from "../../lib/vendorDocuments"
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
    qualified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    qualified_with_note: "bg-amber-50 text-amber-700 ring-amber-200",
    not_qualified: "bg-rose-50 text-rose-700 ring-rose-200",
    preferred: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    consider_with_caution: "bg-amber-50 text-amber-700 ring-amber-200",
    not_recommended: "bg-rose-50 text-rose-700 ring-rose-200",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${
        tones[normalized] || tones.missing
      }`}
    >
      {String(normalized).replace(/_/g, " ")}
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
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${
            tones[tone] || tones.teal
          }`}
        >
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

function DetailSection({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function RequirementChecklist({ vendor, uploadedRequiredCount }) {
  const checks = [
    ["Profile completed", vendor.profile_complete],
    ["Required documents uploaded", uploadedRequiredCount === REQUIRED_VENDOR_DOCUMENTS.length],
    ["Required documents verified", vendor.documents_approved],
    ["Ready for selection", vendor.ready_for_selection],
  ]

  return (
    <div className="space-y-3">
      {checks.map(([label, done]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3"
        >
          <span className="text-sm font-medium text-slate-700">{label}</span>
          <VendorStatusBadge status={done ? "complete" : "pending"} />
        </div>
      ))}
    </div>
  )
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

function DocumentPreviewModal({ previewItem, onClose }) {
  if (!previewItem) {
    return null
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-[30px] bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">Document preview</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{getVendorDocumentLabel(previewItem.document_type)}</h2>
            <p className="mt-2 text-sm text-slate-500">
              Uploaded {formatVendorDate(previewItem.updated_at || previewItem.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
            aria-label="Close preview"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          {previewItem.file_url ? (
            <iframe
              src={previewItem.file_url}
              title={`Preview ${getVendorDocumentLabel(previewItem.document_type)}`}
              className="h-[70vh] w-full bg-white"
            />
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-400">
              No uploaded file is available for preview.
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end">
          <a
            href={previewItem.file_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
          >
            <DashboardIcon name="file" className="h-4 w-4" />
            Open in new tab
          </a>
        </div>
      </div>
    </div>,
    globalThis.document.body
  )
}

function DocumentCommentModal({ commentState, onClose, onSubmit, submitting }) {
  const [reason, setReason] = useState("")

  useEffect(() => {
    setReason(commentState?.defaultReason || "")
  }, [commentState])

  if (!commentState) {
    return null
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[28px] bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p
              className={`text-sm font-semibold uppercase tracking-wide ${
                commentState.tone === "rose" ? "text-rose-600" : "text-amber-600"
              }`}
            >
              Document follow-up
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{commentState.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{commentState.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
            aria-label="Close request dialog"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mt-5">
          <label className="text-sm font-medium text-slate-700" htmlFor="document-request-reason">
            Reviewer note
          </label>
          <textarea
            id="document-request-reason"
            rows={4}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Write a specific revision note for this document."
            className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-100"
          />
          <p className="mt-2 text-xs leading-5 text-slate-400">
            This note will be used in the vendor hold flow so the vendor knows exactly what to fix.
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSubmit(reason)}
            disabled={submitting}
            className={`rounded-xl px-4 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
              commentState.tone === "rose"
                ? "bg-rose-500 hover:bg-rose-600"
                : "bg-amber-500 hover:bg-amber-600"
            }`}
          >
            {submitting ? "Saving..." : commentState.submitLabel}
          </button>
        </div>
      </div>
    </div>,
    globalThis.document.body
  )
}

function buildDocumentRows(vendor) {
  const documentsByType = (vendor.documents || []).reduce((accumulator, item) => {
    accumulator[item.document_type] = item
    return accumulator
  }, {})

  const requiredRows = REQUIRED_VENDOR_DOCUMENTS.map((type) => {
    const document = documentsByType[type]
    return {
      rowKey: type,
      document_type: type,
      isRequired: true,
      isUploaded: Boolean(document),
      status: document?.status || "missing",
      file_url: document?.file_url || null,
      expiry_date: document?.expiry_date || null,
      reject_reason: document?.reject_reason || null,
      updated_at: document?.updated_at || document?.created_at || null,
      created_at: document?.created_at || null,
      id: document?.id || null,
      document,
    }
  })

  const optionalRows = (vendor.documents || [])
    .filter((item) => !REQUIRED_VENDOR_DOCUMENTS.includes(item.document_type))
    .map((document) => ({
      rowKey: document.id,
      document_type: document.document_type,
      isRequired: false,
      isUploaded: true,
      status: document.status,
      file_url: document.file_url,
      expiry_date: document.expiry_date,
      reject_reason: document.reject_reason,
      updated_at: document.updated_at || document.created_at,
      created_at: document.created_at,
      id: document.id,
      document,
    }))

  return [...requiredRows, ...optionalRows]
}

function DocumentFileCell({ row, onPreview }) {
  if (!row.file_url) {
    return <span className="text-sm text-slate-400">No file uploaded yet</span>
  }

  const shortUrl = row.file_url.replace(/^https?:\/\//, "")

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => onPreview(row.document)}
        className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 hover:text-teal-800"
      >
        <DashboardIcon name="file" className="h-4 w-4" />
        Open uploaded file
      </button>
      <p className="max-w-[250px] truncate text-xs text-slate-400" title={row.file_url}>
        {shortUrl}
      </p>
    </div>
  )
}

function DocumentActionMenu({ row, actionBusy, onVerify, onReject, onSendBack }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)
  const status = normalizeVendorDocumentStatus(row.status)
  const disabled =
    (row.id && actionBusy.includes(`:${row.id}:`)) ||
    actionBusy.includes(`:${row.document_type}:`)

  useEffect(() => {
    const handleClickOutside = (event) => {
      const target = event.target
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  useEffect(() => {
    if (!open) {
      return undefined
    }

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) {
        return
      }

      const menuWidth = 240
      const estimatedHeight = 200
      const gap = 8
      const viewportPadding = 12
      const openUp =
        window.innerHeight - rect.bottom < estimatedHeight + gap && rect.top > estimatedHeight

      const top = openUp
        ? Math.max(viewportPadding, rect.top - estimatedHeight - gap)
        : Math.min(window.innerHeight - estimatedHeight - viewportPadding, rect.bottom + gap)
      const left = Math.min(
        Math.max(viewportPadding, rect.right - menuWidth),
        window.innerWidth - menuWidth - viewportPadding
      )

      setMenuStyle({
        position: "fixed",
        top,
        left,
        width: menuWidth,
        zIndex: 85,
      })
    }

    updatePosition()
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)

    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [open])

  function runAction(callback) {
    setOpen(false)
    callback()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        aria-label={`Actions for ${getVendorDocumentLabel(row.document_type)}`}
      >
        <DashboardIcon name="more" className="h-5 w-5" />
      </button>

      {open && menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              style={menuStyle}
              className="rounded-2xl border border-slate-100 bg-white p-2 shadow-xl"
            >
              {row.file_url ? (
                <button
                  type="button"
                  onClick={() => runAction(() => onVerify(row.document))}
                  disabled={disabled || status === "verified"}
      title={!row.isUploaded ? "No uploaded file to verify." : status === "verified" ? "Document is already verified." : "Verify document"}
                  className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                    disabled || status === "verified"
                      ? "cursor-not-allowed text-slate-300"
                      : "text-emerald-700 hover:bg-emerald-50"
                  }`}
                >
                  Verify
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="No uploaded file to verify."
                  className="block w-full cursor-not-allowed rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-300"
                >
                  Verify
                </button>
              )}

              <button
                type="button"
                onClick={() => runAction(() => onSendBack(row))}
                disabled={disabled}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-amber-700 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Send Back
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onReject(row))}
                disabled={disabled || !row.isUploaded}
                title={!row.isUploaded ? "No uploaded file to reject." : "Reject document"}
                className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                  disabled || !row.isUploaded
                    ? "cursor-not-allowed text-slate-300"
                    : "text-rose-700 hover:bg-rose-50"
                }`}
              >
                Reject
              </button>
            </div>,
            globalThis.document.body
          )
        : null}
    </div>
  )
}

export default function VendorReviewPanel({
  vendor,
  actionBusy,
  onVerifyDocument,
  onRejectDocument,
  onRequestDocumentResubmission,
}) {
  const { uploadedRequiredCount } = getVendorDocumentSummary(vendor)
  const [previewDocument, setPreviewDocument] = useState(null)
  const [commentState, setCommentState] = useState(null)
  const documentRows = useMemo(() => buildDocumentRows(vendor), [vendor])
  const missingRequired = documentRows.filter((row) => row.isRequired && !row.isUploaded)
  const verifiedRequiredCount = documentRows.filter(
    (row) => row.isRequired && ["verified", "approved"].includes(normalizeVendorDocumentStatus(row.status))
  ).length
  const requestBusy =
    Boolean(commentState) &&
    (actionBusy.includes(`${vendor.id}:${commentState.documentType}:request-upload`) ||
      actionBusy.includes(`${vendor.id}:${commentState.documentId}:reject`))

function openSendBackModal(row) {
    const isUploaded = Boolean(row.isUploaded)
    setCommentState({
      mode: "send_back",
      documentType: row.document_type,
      title: isUploaded ? `Hold ${getVendorDocumentLabel(row.document_type)} for revision` : `Request ${getVendorDocumentLabel(row.document_type)} upload`,
      description: isUploaded
        ? "Write a clear revision note for this file before holding the vendor submission."
        : "Explain what needs to be uploaded so the vendor can complete the missing requirement.",
      submitLabel: isUploaded ? "Send back to vendor" : "Request upload",
      defaultReason: isUploaded
        ? `Please revise ${getVendorDocumentLabel(row.document_type)} before approval.`
        : `Please upload the required document ${getVendorDocumentLabel(row.document_type)}.`,
      tone: "amber",
      documentId: row.id,
    })
  }

  function openRejectModal(row) {
    setCommentState({
      mode: "reject",
      documentType: row.document_type,
      documentId: row.id,
      title: `Reject ${getVendorDocumentLabel(row.document_type)}`,
      description: "Explain clearly why this uploaded document is rejected so the vendor can understand the issue.",
      submitLabel: "Reject document",
      defaultReason: `The uploaded ${getVendorDocumentLabel(row.document_type)} document is rejected and must be resubmitted.`,
      tone: "rose",
    })
  }

  async function handleCommentSubmit(reason) {
    if (!commentState) {
      return
    }

    const trimmed = reason.trim()
    const finalReason = trimmed || commentState.defaultReason

    if (commentState.mode === "reject" && commentState.documentId) {
      await onRejectDocument(vendor.id, commentState.documentId, finalReason, commentState.documentType)
    } else {
      await onRequestDocumentResubmission(vendor.id, commentState.documentType, finalReason)
    }

    setCommentState(null)
  }

  return (
    <>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-xl font-semibold text-slate-950">{getVendorName(vendor)}</h3>
              <VendorStatusBadge status={vendor.status} />
              <VendorStatusBadge status={vendor.qualification_status || "missing"} />
              <VendorStatusBadge status={vendor.selection_status || "missing"} />
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Review the qualification package, document completeness, commercial offer, and business readiness before publishing a qualification decision.
            </p>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <VendorMetricCard
                label="Required Uploaded"
                value={`${uploadedRequiredCount}/${REQUIRED_VENDOR_DOCUMENTS.length}`}
                helper="Required files already submitted."
                icon="file"
                tone="teal"
              />
              <VendorMetricCard
                label="Required Verified"
                value={`${verifiedRequiredCount}/${REQUIRED_VENDOR_DOCUMENTS.length}`}
                helper="Required files already verified."
                icon="shield"
                tone="emerald"
              />
              <VendorMetricCard
                label="Selection Score"
                value={vendor.selection_score ?? "-"}
                helper={vendor.selection_recommendation || "Selection pending"}
                icon="clipboard"
                tone="violet"
              />
              <VendorMetricCard
                label="Onboarding Risk"
                value={vendor.onboarding_risk_label || "-"}
                helper={
                  vendor.onboarding_risk_probability != null
                    ? `${Math.round(Number(vendor.onboarding_risk_probability) * 100)}% probability`
                    : "Risk score not available yet"
                }
                icon="alert"
                tone={
                  vendor.onboarding_risk_label === "high"
                    ? "rose"
                    : vendor.onboarding_risk_label === "medium"
                      ? "amber"
                      : "emerald"
                }
              />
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

          <div className="grid gap-5 xl:grid-cols-3">
            <DetailSection title="Company & Contact" description="Core company identity and procurement contact details.">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField label="Contact Person" value={vendor.contact_person} />
                <DetailField label="Email" value={vendor.email} />
                <DetailField label="Phone" value={vendor.phone} />
                <DetailField label="Business Type" value={vendor.business_type} />
                <DetailField label="Tax ID / NPWP" value={vendor.tax_number} />
                <DetailField label="Created At" value={formatVendorDate(vendor.created_at)} />
              </div>
              <div className="mt-3">
                <DetailField label="Address" value={vendor.address} />
              </div>
            </DetailSection>

            <DetailSection title="Logistics Capability" description="Operational fit used during qualification and selection review.">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField label="Service Coverage" value={vendor.service_coverage} />
                <DetailField label="Vehicle Type" value={vendor.capability?.vehicle_type} />
                <DetailField label="Service Type" value={vendor.capability?.service_type} />
                <DetailField label="Capacity Unit" value={vendor.capability?.capacity_unit} />
                <DetailField label="Fleet Count" value={vendor.capability?.fleet_count} />
                <DetailField label="Backup Unit" value={vendor.backup_unit_available ? "Available" : "Not specified"} />
              </div>
            </DetailSection>

            <DetailSection title="Commercial Offer" description="Initial offer data used for selection comparison.">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField
                  label="Price Range"
                  value={
                    vendor.price_range_min != null && vendor.price_range_max != null
                      ? `IDR ${Number(vendor.price_range_min).toLocaleString("id-ID")} - IDR ${Number(vendor.price_range_max).toLocaleString("id-ID")}`
                      : "Price not set"
                  }
                />
                <DetailField label="Pricing Model" value={vendor.pricing_model} />
                <DetailField label="Payment Term" value={vendor.payment_term} />
                <DetailField label="Lead Time Commitment" value={vendor.lead_time_commitment} />
                <DetailField label="Years in Operation" value={vendor.years_in_operation} />
                <DetailField label="Project References" value={vendor.project_reference_count} />
              </div>
            </DetailSection>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-950">Vendor qualification documents</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Required, conditional, and optional documents are listed below, including the ones that have not been uploaded yet.
                  </p>
                </div>
                <div className="text-right text-sm text-slate-500">
                  <p>{uploadedRequiredCount}/{REQUIRED_VENDOR_DOCUMENTS.length} required files uploaded</p>
                  <p>{verifiedRequiredCount}/{REQUIRED_VENDOR_DOCUMENTS.length} required files verified</p>
                </div>
              </div>
            </div>

            <div className="overflow-auto">
              <table className="min-w-[1100px] w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Document</th>
                    <th className="px-5 py-3 font-semibold">Required</th>
                    <th className="px-5 py-3 font-semibold">Uploaded file</th>
                    <th className="px-5 py-3 font-semibold">Upload state</th>
                    <th className="px-5 py-3 font-semibold">Verification</th>
                    <th className="px-5 py-3 font-semibold">Uploaded at</th>
                    <th className="px-5 py-3 font-semibold">Expiry</th>
                    <th className="sticky right-0 z-10 bg-slate-50 px-5 py-3 font-semibold shadow-[-12px_0_18px_-18px_rgba(15,23,42,0.35)]">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {documentRows.map((row) => (
                    <tr key={row.rowKey}>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{getVendorDocumentLabel(row.document_type)}</p>
                        <p className="mt-1 text-xs uppercase tracking-wide text-slate-400">
                          {getVendorDocumentRequirementLabel(row.document_type)}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-sm font-medium text-slate-700">
                          {getVendorDocumentRequirementLabel(row.document_type)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <DocumentFileCell row={row} onPreview={(document) => setPreviewDocument(document)} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <VendorStatusBadge status={row.isUploaded ? "complete" : "missing"} />
                          <p className="text-xs text-slate-500">
                            {row.isUploaded ? "File uploaded by vendor" : "Waiting for vendor upload"}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <VendorStatusBadge status={row.status} />
                      </td>
                      <td className="px-5 py-4">{formatVendorDate(row.updated_at)}</td>
                      <td className="px-5 py-4">{formatVendorDate(row.expiry_date)}</td>
                      <td className="sticky right-0 z-10 bg-white px-5 py-4 shadow-[-12px_0_18px_-18px_rgba(15,23,42,0.35)]">
                        <DocumentActionMenu
                          row={row}
                          actionBusy={actionBusy}
                          onVerify={(document) => onVerifyDocument(vendor.id, document.id)}
                          onReject={openRejectModal}
                          onSendBack={openSendBackModal}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-6">
          <div className="rounded-2xl border border-slate-100 bg-white p-5">
            <div className="flex items-center gap-3">
              <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
              <h3 className="text-lg font-semibold text-slate-950">Qualification checklist</h3>
            </div>
            <div className="mt-4">
              <RequirementChecklist vendor={vendor} uploadedRequiredCount={uploadedRequiredCount} />
            </div>
            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Selection snapshot</p>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {vendor.selection_recommendation || "Selection recommendation pending"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Score {vendor.selection_score ?? "-"} • Risk {vendor.onboarding_risk_label || "-"}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <DocumentPreviewModal previewItem={previewDocument} onClose={() => setPreviewDocument(null)} />
      <DocumentCommentModal
        commentState={commentState}
        onClose={() => setCommentState(null)}
        onSubmit={handleCommentSubmit}
        submitting={requestBusy}
      />
    </>
  )
}

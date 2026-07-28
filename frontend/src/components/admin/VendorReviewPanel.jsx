import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"

import DashboardIcon from "../layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
import { createSignedDocumentUrl, openSignedDocument } from "../../lib/storage"
import { getVendorDocumentLabel, getVendorDocumentRequirementLabel } from "../../lib/vendorDocuments"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  formatVendorDate,
  formatVendorRiskLabel,
  formatVendorSelectionRecommendation,
  formatVendorStatusLabel,
  formatVendorValidationIssue,
  getVendorDocumentSummary,
  normalizeVendorDocumentStatus,
} from "./vendorReviewUtils"

export function VendorStatusBadge({ status }) {
  const { t } = usePreferences()
  const normalized = normalizeVendorDocumentStatus(status)
  const tones = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
    revision_requested: "bg-amber-50 text-amber-700 ring-amber-200",
    missing: "bg-slate-50 text-slate-600 ring-slate-200",
    ready: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    incomplete: "bg-rose-50 text-rose-700 ring-rose-200",
    complete: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    qualified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    qualified_with_note: "bg-amber-50 text-amber-700 ring-amber-200",
    compliance_review: "bg-sky-50 text-sky-700 ring-sky-200",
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
      {formatVendorStatusLabel(normalized, t)}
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
    slate: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
  }

  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-3 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
          <p className="mt-1 text-xl font-semibold text-slate-950 dark:text-white">{value}</p>
        </div>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            tones[tone] || tones.teal
          }`}
        >
          <DashboardIcon name={icon} className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{helper}</p>
    </div>
  )
}

function DetailField({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">{value || "-"}</p>
    </div>
  )
}

function DetailSection({ title, description, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-slate-950 dark:text-white">{title}</h3>
        {description ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function RequirementChecklist({ vendor, uploadedRequiredCount }) {
  const { t } = usePreferences()
  const checks = [
    [t("vendor.review.profile_completed", "Profile completed"), vendor.profile_complete],
    [t("vendor.review.required_documents_uploaded", "Required documents uploaded"), uploadedRequiredCount === REQUIRED_VENDOR_DOCUMENTS.length],
    [t("vendor.review.required_documents_verified", "Required documents verified"), vendor.documents_approved],
    [t("vendor.review.ready_for_selection", "Ready for selection"), vendor.ready_for_selection],
  ]

  return (
    <div className="space-y-3">
      {checks.map(([label, done]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950"
        >
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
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
  const { language, t } = usePreferences()
  const [signedUrl, setSignedUrl] = useState("")

  useEffect(() => {
    let active = true

    async function loadSignedUrl() {
      if (!previewItem?.file_url) {
        setSignedUrl("")
        return
      }

      try {
        const nextUrl = await createSignedDocumentUrl(previewItem.file_url)
        if (active) {
          setSignedUrl(nextUrl)
        }
      } catch {
        if (active) {
          setSignedUrl("")
        }
      }
    }

    loadSignedUrl()

    return () => {
      active = false
    }
  }, [previewItem?.file_url])

  if (!previewItem) {
    return null
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-[30px] border border-slate-200/80 bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
              {t("vendor.review.document_preview", "Document preview")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{getVendorDocumentLabel(previewItem.document_type, t)}</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {t("vendor.review.uploaded_date", "Uploaded {date}", {
                date: formatVendorDate(previewItem.updated_at || previewItem.created_at, language),
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700/80 dark:hover:bg-white/5 dark:hover:text-white"
            aria-label={t("vendor.review.close_preview", "Close preview")}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700/70 dark:bg-slate-950">
          {signedUrl ? (
            <iframe
              src={signedUrl}
              title={t("vendor.review.preview_title", "Preview {document}", {
                document: getVendorDocumentLabel(previewItem.document_type, t),
              })}
            className="h-[70vh] w-full bg-white dark:bg-slate-950"
            />
          ) : (
            <div className="px-6 py-16 text-center text-sm text-slate-400 dark:text-slate-500">
              {t("vendor.review.no_preview_file", "No uploaded file is available for preview.")}
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => openSignedDocument(previewItem.file_url)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700/80 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
          >
            <DashboardIcon name="file" className="h-4 w-4" />
            {t("vendor.review.open_new_tab", "Open in new tab")}
          </button>
        </div>
      </div>
    </div>,
    globalThis.document.body
  )
}

function DocumentCommentModal({ commentState, onClose, onSubmit, submitting }) {
  const { t } = usePreferences()
  const [reason, setReason] = useState(commentState?.defaultReason || "")

  if (!commentState) {
    return null
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p
              className={`text-sm font-semibold uppercase tracking-wide ${
                commentState.tone === "rose" ? "text-rose-600" : "text-amber-600"
              }`}
            >
              {t("vendor.review.document_follow_up", "Document follow-up")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{commentState.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{commentState.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700/80 dark:hover:bg-white/5 dark:hover:text-white"
            aria-label={t("vendor.review.close_request_dialog", "Close request dialog")}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="mt-5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="document-request-reason">
            {t("vendor.review.reviewer_note", "Reviewer note")}
          </label>
          <textarea
            id="document-request-reason"
            rows={4}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t("vendor.review.reviewer_note_placeholder", "Write a specific revision note for this document.")}
            className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-teal-400/20"
          />
          <p className="mt-2 text-xs leading-5 text-slate-400 dark:text-slate-500">
            {t("vendor.review.reviewer_note_hint", "This note will be used in the vendor hold flow so the vendor knows exactly what to fix.")}
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={() => onSubmit(reason)}
            disabled={submitting}
            className={`rounded-xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              commentState.tone === "rose"
                ? "border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:bg-rose-400/10"
                : "border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70 dark:hover:bg-amber-400/10"
            }`}
          >
            {submitting ? t("vendor.review.saving", "Saving...") : commentState.submitLabel}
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
  const { t } = usePreferences()
  if (!row.file_url) {
    return <span className="text-sm text-slate-400 dark:text-slate-500">{t("vendor.review.no_file_uploaded", "No file uploaded yet")}</span>
  }

  const shortUrl = row.file_url.replace(/^https?:\/\//, "")

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => onPreview(row.document)}
        className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-200 dark:hover:text-teal-100"
      >
        <DashboardIcon name="file" className="h-4 w-4" />
        {t("vendor.review.open_uploaded_file", "Open uploaded file")}
      </button>
      <p className="max-w-[250px] truncate text-xs text-slate-400 dark:text-slate-500" title={row.file_url}>
        {shortUrl}
      </p>
    </div>
  )
}

function DocumentActionMenu({ row, actionBusy, workflowLocked, revisionRequestDisabled, onVerify, onReject, onSendBack }) {
  const { t } = usePreferences()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)
  const status = normalizeVendorDocumentStatus(row.status)
  const disabled =
    workflowLocked ||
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
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-teal-400/60 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
        aria-label={t("vendor.review.actions_for_document", "Actions for {document}", {
          document: getVendorDocumentLabel(row.document_type, t),
        })}
      >
        <DashboardIcon name="more" className="h-5 w-5" />
      </button>

      {open && menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              style={menuStyle}
              className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-[0_18px_50px_rgba(0,0,0,0.34)]"
            >
              {row.file_url ? (
                <button
                  type="button"
                  onClick={() => runAction(() => onVerify(row.document))}
                  disabled={disabled || status === "verified"}
                  title={
                    !row.isUploaded
                      ? t("vendor.review.no_file_to_verify", "No uploaded file to verify.")
                      : status === "verified"
                        ? t("vendor.review.document_already_verified", "Document is already verified.")
                        : t("vendor.review.verify_document", "Verify document")
                  }
                  className={`block w-full rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${
                    disabled || status === "verified"
                      ? "cursor-not-allowed border-transparent text-slate-300 dark:text-slate-600"
                      : "border-transparent text-emerald-700 hover:border-emerald-200 hover:bg-emerald-50 dark:text-emerald-100 dark:hover:border-emerald-300/70 dark:hover:bg-emerald-400/10"
                  }`}
                >
                  {t("vendor.review.verify", "Verify")}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title={t("vendor.review.no_file_to_verify", "No uploaded file to verify.")}
                  className="block w-full cursor-not-allowed rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-medium text-slate-300 dark:text-slate-600"
                >
                  {t("vendor.review.verify", "Verify")}
                </button>
              )}

              <button
                type="button"
                onClick={() => runAction(() => onSendBack(row))}
                disabled={disabled || revisionRequestDisabled}
                className="block w-full rounded-xl border border-transparent px-3 py-2.5 text-left text-sm font-medium text-amber-700 transition hover:border-amber-200 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-amber-100 dark:hover:border-amber-300/70 dark:hover:bg-amber-400/10"
              >
                {t("vendor.review.send_back", "Send Back")}
              </button>

              <button
                type="button"
                onClick={() => runAction(() => onReject(row))}
                disabled={disabled || revisionRequestDisabled || !row.isUploaded}
                title={!row.isUploaded ? t("vendor.review.no_file_to_reject", "No uploaded file to reject.") : t("vendor.review.reject_document", "Reject document")}
                className={`block w-full rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${
                  disabled || revisionRequestDisabled || !row.isUploaded
                    ? "cursor-not-allowed border-transparent text-slate-300 dark:text-slate-600"
                    : "border-transparent text-rose-700 hover:border-rose-200 hover:bg-rose-50 dark:text-rose-100 dark:hover:border-rose-300/70 dark:hover:bg-rose-400/10"
                }`}
              >
                {t("vendor.review.reject", "Reject")}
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
  reviewActions = null,
  onVerifyDocument,
  onRejectDocument,
  onRequestDocumentResubmission,
  workflowLocked = false,
  revisionRequestDisabled = false,
}) {
  const { language, t } = usePreferences()
  const { uploadedRequiredCount } = getVendorDocumentSummary(vendor)
  const [previewDocument, setPreviewDocument] = useState(null)
  const [commentState, setCommentState] = useState(null)
  const documentRows = useMemo(() => buildDocumentRows(vendor), [vendor])
  const missingRequiredCount = documentRows.filter((row) => row.isRequired && !row.isUploaded).length
  const verifiedRequiredCount = documentRows.filter(
    (row) => row.isRequired && ["verified", "approved"].includes(normalizeVendorDocumentStatus(row.status))
  ).length
  const pendingRequiredCount = Math.max(uploadedRequiredCount - verifiedRequiredCount, 0)
  const requestBusy =
    Boolean(commentState) &&
    (actionBusy.includes(`${vendor.id}:${commentState.documentType}:request-upload`) ||
      actionBusy.includes(`${vendor.id}:${commentState.documentId}:reject`))
  const reviewHistory = vendor.review_history || []

  function auditDocumentLabel(log) {
    if (log.entity_type !== "document") return ""
    const matchingDocument = (vendor.documents || []).find(
      (document) => String(document.id) === String(log.entity_id)
    )
    const documentType = matchingDocument?.document_type || String(log.entity_id).split(":").pop()
    return getVendorDocumentLabel(documentType, t)
  }

function openSendBackModal(row) {
    const isUploaded = Boolean(row.isUploaded)
    const documentLabel = getVendorDocumentLabel(row.document_type, t)
    setCommentState({
      mode: "send_back",
      documentType: row.document_type,
      title: isUploaded
        ? t("vendor.review.send_back_document_title", "Send back {document} for revision", { document: documentLabel })
        : t("vendor.review.request_document_title", "Request {document} upload", { document: documentLabel }),
      description: isUploaded
        ? t("vendor.review.send_back_document_desc", "Write a clear revision note before returning this submission to the vendor.")
        : t("vendor.review.request_document_desc", "Explain what needs to be uploaded so the vendor can complete the missing requirement."),
      submitLabel: isUploaded ? t("vendor.review.send_back_to_vendor", "Send back to vendor") : t("vendor.review.request_upload", "Request upload"),
      defaultReason: isUploaded
        ? t("vendor.review.default_revise_document", "Please revise {document} before qualification.", { document: documentLabel })
        : t("vendor.review.default_upload_document", "Please upload the required document {document}.", { document: documentLabel }),
      tone: "amber",
      documentId: row.id,
    })
  }

  function openRejectModal(row) {
    const documentLabel = getVendorDocumentLabel(row.document_type, t)
    setCommentState({
      mode: "reject",
      documentType: row.document_type,
      documentId: row.id,
      title: t("vendor.review.reject_document_title", "Reject {document}", { document: documentLabel }),
      description: t("vendor.review.reject_document_desc", "Explain clearly why this uploaded document is rejected so the vendor can understand the issue."),
      submitLabel: t("vendor.review.reject_document", "Reject document"),
      defaultReason: t("vendor.review.default_reject_document", "The uploaded {document} document is rejected and must be resubmitted.", {
        document: documentLabel,
      }),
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
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div>
              <h3 className="text-xl font-semibold text-slate-950 dark:text-white">{t("vendor.review.summary_title", "Review summary")}</h3>
              {/* <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Focus on required documents and readiness blockers before publishing the vendor approval decision.
              </p> */}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <VendorMetricCard
                label={t("vendor.review.required_uploaded", "Required Uploaded")}
                value={`${uploadedRequiredCount}/${REQUIRED_VENDOR_DOCUMENTS.length}`}
                helper={missingRequiredCount
                  ? t("vendor.review.required_missing_count", "{count} required file missing.", { count: missingRequiredCount })
                  : t("vendor.review.all_required_submitted", "All required files submitted.")}
                icon="file"
                tone="teal"
              />
              <VendorMetricCard
                label={t("vendor.review.required_verified", "Required Verified")}
                value={`${verifiedRequiredCount}/${REQUIRED_VENDOR_DOCUMENTS.length}`}
                helper={pendingRequiredCount
                  ? t("vendor.review.pending_verification_count", "{count} uploaded file pending verification.", { count: pendingRequiredCount })
                  : t("vendor.review.all_required_verified", "All uploaded required files verified.")}
                icon="shield"
                tone="emerald"
              />
              {/* Onboarding Risk & Selection Score are Stage 2 ML outputs that
                  only become meaningful after procurement explicitly approves
                  the vendor in Stage 1. We require BOTH status=approved (a real
                  procurement decision was made) AND qualification_status is
                  qualified/qualified_with_note. This prevents the auto-derived
                  qualification_status from leaking ML preview numbers before
                  a human has actually accepted the vendor. */}
              {vendor.status === "approved" && ["qualified", "qualified_with_note"].includes(vendor.qualification_status) ? (
                <VendorMetricCard
                  label={t("vendor.review.onboarding_risk", "Onboarding Risk")}
                  value={vendor.onboarding_risk_label ? formatVendorRiskLabel(vendor.onboarding_risk_label, t) : "-"}
                  helper={
                    vendor.onboarding_risk_probability != null
                      ? t("vendor.review.risk_probability", "{value}% probability", { value: Math.round(Number(vendor.onboarding_risk_probability) * 100) })
                      : t("vendor.review.risk_not_available", "Risk score not available yet")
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
              ) : (
                <VendorMetricCard
                  label={t("vendor.review.onboarding_risk", "Onboarding Risk")}
                  value="—"
                  helper={t("vendor.review.risk_after_qualification", "Available after qualification")}
                  icon="alert"
                  tone="slate"
                />
              )}
              {vendor.status === "approved" && ["qualified", "qualified_with_note"].includes(vendor.qualification_status) ? (
                <VendorMetricCard
                  label={t("vendor.review.selection_score", "Selection Score")}
                  value={vendor.selection_score ?? "-"}
                  helper={
                    vendor.selection_recommendation
                      ? formatVendorSelectionRecommendation(vendor.selection_recommendation, t)
                      : t("vendor.review.selection_recommendation_pending", "Selection recommendation pending")
                  }
                  icon="barChart"
                  tone={
                    normalizeVendorDocumentStatus(vendor.selection_status) === "not_recommended"
                      ? "rose"
                      : normalizeVendorDocumentStatus(vendor.selection_status) === "consider_with_caution"
                        ? "amber"
                        : "emerald"
                  }
                />
              ) : (
                <VendorMetricCard
                  label={t("vendor.review.selection_score", "Selection Score")}
                  value="—"
                  helper={t("vendor.review.selection_after_qualification", "Available after qualification")}
                  icon="barChart"
                  tone="slate"
                />
              )}
            </div>

            {vendor.review_note ? (
              <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-6 text-violet-800 dark:border-violet-300/70 dark:bg-transparent dark:text-violet-100">
                {t("vendor.review.latest_review_note", "Latest review note: {note}", { note: vendor.review_note })}
              </div>
            ) : null}

            {vendor.validation_issues?.length ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800 dark:border-amber-300/70 dark:bg-transparent dark:text-amber-100">
                {vendor.validation_issues.map((issue) => formatVendorValidationIssue(issue, t)).join(" ")}
              </div>
            ) : null}
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <DetailSection title={t("vendor.review.company_contact", "Company & Contact")} description={t("vendor.review.company_contact_desc", "Core company identity and procurement contact details.")}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField label={t("vendor.review.contact_person", "Contact Person")} value={vendor.contact_person} />
                <DetailField label={t("common.email", "Email")} value={vendor.email} />
                <DetailField label={t("vendor.review.phone", "Phone")} value={vendor.phone} />
                <DetailField label={t("vendor.review.business_type", "Business Type")} value={vendor.business_type} />
                <DetailField label={t("vendor.review.tax_id", "Tax ID / NPWP")} value={vendor.tax_number} />
                <DetailField label={t("vendor.review.created_at", "Created At")} value={formatVendorDate(vendor.created_at, language)} />
              </div>
              <div className="mt-3">
                <DetailField label={t("vendor.review.address", "Address")} value={vendor.address} />
              </div>
            </DetailSection>

            <DetailSection title={t("vendor.review.logistics_capability", "Logistics Capability")} description={t("vendor.review.logistics_capability_desc", "Operational fit used during qualification and selection review.")}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField label={t("vendor.review.service_coverage", "Service Coverage")} value={vendor.service_coverage} />
                <DetailField label={t("vendor.review.vehicle_type", "Vehicle Type")} value={vendor.capability?.vehicle_type} />
                <DetailField label={t("vendor.review.service_type", "Service Type")} value={vendor.capability?.service_type} />
                <DetailField label={t("vendor.review.capacity_unit", "Capacity Unit")} value={vendor.capability?.capacity_unit} />
                <DetailField label={t("vendor.review.fleet_count", "Fleet Count")} value={vendor.capability?.fleet_count} />
                <DetailField label={t("vendor.review.backup_unit", "Backup Unit")} value={vendor.backup_unit_available ? t("status.available", "Available") : t("vendor.review.not_specified", "Not specified")} />
              </div>
            </DetailSection>

            <DetailSection title={t("vendor.review.commercial_offer", "Commercial Offer")} description={t("vendor.review.commercial_offer_desc", "Initial offer data used for selection comparison.")}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
                <DetailField
                  label={t("vendor.review.price_range", "Price Range")}
                  value={
                    vendor.price_range_min != null && vendor.price_range_max != null
                      ? `IDR ${Number(vendor.price_range_min).toLocaleString(language === "id" ? "id-ID" : "en-US")} - IDR ${Number(vendor.price_range_max).toLocaleString(language === "id" ? "id-ID" : "en-US")}`
                      : t("vendor.review.price_not_set", "Price not set")
                  }
                />
                <DetailField label={t("vendor.review.pricing_model", "Pricing Model")} value={vendor.pricing_model} />
                <DetailField label={t("vendor.review.payment_term", "Payment Term")} value={vendor.payment_term} />
                <DetailField label={t("vendor.review.lead_time_commitment", "Lead Time Commitment")} value={vendor.lead_time_commitment} />
                <DetailField label={t("vendor.review.years_in_operation", "Years in Operation")} value={vendor.years_in_operation} />
                <DetailField label={t("vendor.review.project_references", "Project References")} value={vendor.project_reference_count} />
              </div>
            </DetailSection>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700/70">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-950 dark:text-white">{t("vendor.review.vendor_documents", "Vendor documents")}</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {t("vendor.review.vendor_documents_desc", "Required, conditional, and optional documents are listed below, including the ones that have not been uploaded yet.")}
                  </p>
                </div>
                <div className="text-right text-sm text-slate-500 dark:text-slate-400">
                  <p>{t("vendor.review.required_files_uploaded_ratio", "{uploaded}/{total} required files uploaded", {
                    uploaded: uploadedRequiredCount,
                    total: REQUIRED_VENDOR_DOCUMENTS.length,
                  })}</p>
                  <p>{t("vendor.review.required_files_verified_ratio", "{verified}/{total} required files verified", {
                    verified: verifiedRequiredCount,
                    total: REQUIRED_VENDOR_DOCUMENTS.length,
                  })}</p>
                </div>
              </div>
            </div>

            <div className="overflow-auto">
              <table className="min-w-[1100px] w-full text-left">
                <thead className="bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.document", "Document")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.required", "Required")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.uploaded_file", "Uploaded file")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.upload_state", "Upload state")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.verification", "Verification")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.uploaded_at", "Uploaded at")}</th>
                    <th className="px-5 py-3 font-semibold">{t("vendor.review.expiry", "Expiry")}</th>
                    <th className="sticky right-0 z-10 bg-slate-50 px-5 py-3 font-semibold shadow-[-12px_0_18px_-18px_rgba(15,23,42,0.35)] dark:bg-slate-950 dark:shadow-[-12px_0_18px_-18px_rgba(0,0,0,0.8)]">
                      {t("common.actions", "Actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-700/70 dark:text-slate-200">
                  {documentRows.map((row) => (
                    <tr key={row.rowKey}>
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{getVendorDocumentLabel(row.document_type, t)}</p>
                        <p className="mt-1 text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">
                          {getVendorDocumentRequirementLabel(row.document_type, t)}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                          {getVendorDocumentRequirementLabel(row.document_type, t)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <DocumentFileCell row={row} onPreview={(document) => setPreviewDocument(document)} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <VendorStatusBadge status={row.isUploaded ? "complete" : "missing"} />
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {row.isUploaded
                              ? t("vendor.review.file_uploaded_by_vendor", "File uploaded by vendor")
                              : t("vendor.review.waiting_vendor_upload", "Waiting for vendor upload")}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <VendorStatusBadge status={row.status} />
                      </td>
                      <td className="px-5 py-4">{formatVendorDate(row.updated_at, language)}</td>
                      <td className="px-5 py-4">{formatVendorDate(row.expiry_date, language)}</td>
                      <td className="sticky right-0 z-10 bg-white px-5 py-4 shadow-[-12px_0_18px_-18px_rgba(15,23,42,0.35)] dark:bg-slate-950 dark:shadow-[-12px_0_18px_-18px_rgba(0,0,0,0.8)]">
                        <DocumentActionMenu
                          row={row}
                          actionBusy={actionBusy}
                          workflowLocked={workflowLocked}
                          revisionRequestDisabled={revisionRequestDisabled}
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
          {reviewActions}

          <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex items-center gap-3">
              <DashboardIcon name="shield" className="h-5 w-5 text-teal-700 dark:text-teal-200" />
              <h3 className="text-lg font-semibold text-slate-950 dark:text-white">{t("vendor.review.checklist_title", "Review checklist")}</h3>
            </div>
            <div className="mt-4">
              <RequirementChecklist vendor={vendor} uploadedRequiredCount={uploadedRequiredCount} />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex items-center gap-3">
              <DashboardIcon name="clock" className="h-5 w-5 text-teal-700 dark:text-teal-200" />
              <h3 className="text-lg font-semibold text-slate-950 dark:text-white">
                {t("vendor.review.audit_trail", "Audit trail")}
              </h3>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              {t("vendor.review.audit_trail_desc", "Immutable history of submissions, document reviews, and procurement decisions.")}
            </p>

            {reviewHistory.length ? (
              <ol className="mt-4 max-h-[420px] space-y-4 overflow-y-auto pr-1">
                {reviewHistory.map((log) => {
                  const documentLabel = auditDocumentLabel(log)
                  return (
                    <li key={log.review_id} className="border-l-2 border-teal-200 pl-3 dark:border-teal-700">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold capitalize text-slate-900 dark:text-white">
                          {String(log.action || "event").replaceAll("_", " ")}
                        </p>
                        <time className="text-xs text-slate-400 dark:text-slate-500">
                          {log.created_at
                            ? new Date(log.created_at).toLocaleString(language === "id" ? "id-ID" : "en-US", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "-"}
                        </time>
                      </div>
                      <p className="mt-1 text-xs capitalize text-slate-500 dark:text-slate-400">
                        {log.actor_role || t("vendor.review.system_actor", "system")}
                        {documentLabel ? ` · ${documentLabel}` : ""}
                      </p>
                      {log.from_status || log.to_status ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <VendorStatusBadge status={log.from_status || "missing"} />
                          <span className="text-xs text-slate-400">→</span>
                          <VendorStatusBadge status={log.to_status || "missing"} />
                        </div>
                      ) : null}
                      {log.review_note ? (
                        <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{log.review_note}</p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-slate-400 dark:text-slate-500">
                {t("vendor.review.no_audit_history", "No review events recorded yet.")}
              </p>
            )}
          </div>
        </aside>
      </div>

      <DocumentPreviewModal previewItem={previewDocument} onClose={() => setPreviewDocument(null)} />
      {commentState ? (
        <DocumentCommentModal
          key={`${commentState.mode}-${commentState.documentType}-${commentState.documentId || "missing"}`}
          commentState={commentState}
          onClose={() => setCommentState(null)}
          onSubmit={handleCommentSubmit}
          submitting={requestBusy}
        />
      ) : null}
    </>
  )
}

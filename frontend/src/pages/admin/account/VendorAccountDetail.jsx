import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import ApprovalDecisionBar from "../../../components/admin/ApprovalDecisionBar"
import VendorReviewPanel, { VendorStatusBadge } from "../../../components/admin/VendorReviewPanel"
import {
  getVendorDocumentLabel,
  getVendorApprovalReadiness,
  getVendorName,
} from "../../../components/admin/vendorReviewUtils"
import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import {
  getVendorDetail,
  requestVendorDocumentRevision,
  reviewVendor,
  verifyVendorDocument,
} from "../../../lib/vendorsApi"
import { usePreferences } from "../../../hooks/usePreferences"

const VENDOR_ACTION_LABELS = {
  accept: "Approve",
  send_back: "Send Back",
  reject: "Reject",
  sendBackReason: "Reason for send back",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the message that will be shared with the vendor",
  save: "Save Message",
}

export default function VendorAccountDetail() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const actionLabels = {
    accept: t("common.approve", VENDOR_ACTION_LABELS.accept),
    send_back: t("status.send_back", VENDOR_ACTION_LABELS.send_back),
    reject: t("common.reject", VENDOR_ACTION_LABELS.reject),
    sendBackReason: t("approval.reason_send_back", VENDOR_ACTION_LABELS.sendBackReason),
    rejectReason: t("approval.reason_reject", VENDOR_ACTION_LABELS.rejectReason),
    reasonPlaceholder: t("approval.vendor_message_placeholder", VENDOR_ACTION_LABELS.reasonPlaceholder),
    save: t("approval.save_message", VENDOR_ACTION_LABELS.save),
  }
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const approvalReadiness = vendor ? getVendorApprovalReadiness(vendor) : null
  const waitingForVendorResubmission = vendor?.status === "revision_requested"
  const revisionLimitReached = Number(vendor?.revision_count || 0) >= 3
  const isComplianceReview = vendor?.qualification_status === "compliance_review"
  const missingActiveSubmission = vendor?.status === "pending" && !vendor?.submitted_for_review_at

  async function loadVendor(targetVendorId = vendorId) {
    if (!targetVendorId) return

    setLoading(true)
    setError("")

    try {
      const data = await getVendorDetail(targetVendorId)
      setVendor(data)
    } catch (nextError) {
      setError(nextError.message)
      setVendor(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!vendorId) return undefined

    let active = true

    const fetchVendor = async () => {
      setLoading(true)
      setError("")

      try {
        const data = await getVendorDetail(vendorId)
        if (active) {
          setVendor(data)
        }
      } catch (nextError) {
        if (active) {
          setError(nextError.message)
          setVendor(null)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    fetchVendor()

    return () => {
      active = false
    }
  }, [vendorId])

  async function handleVerifyDocument(targetVendorId, documentId) {
    setActionBusy(`${targetVendorId}:${documentId}:verify`)
    setError("")

    try {
      await verifyVendorDocument(targetVendorId, documentId)
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleRejectDocument(targetVendorId, documentId, reason, documentType) {
    setActionBusy(`${targetVendorId}:${documentId}:reject`)
    setError("")

    try {
      await requestVendorDocumentRevision(targetVendorId, documentType, {
        action: "reject",
        reason: `${getVendorDocumentLabel(documentType) || "Document"}: ${reason}`,
      })
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleReviewVendor(payload) {
    if (!vendorId) return

    setActionBusy(`${vendorId}:${payload.action}`)
    setError("")

    try {
      await reviewVendor(vendorId, payload)
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
      throw nextError
    } finally {
      setActionBusy("")
    }
  }

  async function handleRequestDocumentResubmission(targetVendorId, documentType, reason) {
    setActionBusy(`${targetVendorId}:${documentType}:request-upload`)
    setError("")

    try {
      await requestVendorDocumentRevision(targetVendorId, documentType, {
        action: "send_back",
        reason:
          reason || `Required document ${getVendorDocumentLabel(documentType)} must be uploaded or revised before admin approval.`,
      })
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  return (
    <AccountManagementLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                {t("account.vendor_oversight", "Vendor Qualification Oversight")}
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                {vendor ? getVendorName(vendor) : t("account.vendor_detail", "Vendor detail")}
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                {t("account.vendor_detail_desc", "Review vendor qualification completeness in a dedicated page while keeping the same verification layout.")}
              </p>
              {vendor ? (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <VendorStatusBadge status={vendor.status} />
                  <VendorStatusBadge status={vendor.qualification_status || "missing"} />
                  <VendorStatusBadge status={vendor.selection_status || "missing"} />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <div
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  approvalReadiness?.isReadyForApproval
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                {approvalReadiness?.isReadyForApproval
                  ? t("account.ready_qualify", "Ready to qualify")
                  : t("account.waiting_qualification_package", "Waiting for complete qualification package")}
              </div>
              <button
                type="button"
                onClick={() => navigate("/admin/account/vendor")}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                {t("common.back_to_list", "Back to List")}
              </button>
              <button
                type="button"
                onClick={loadVendor}
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t("account.refresh_detail", "Refresh Detail")}
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <ApprovalDecisionBar
            disabled={!vendor || missingActiveSubmission || waitingForVendorResubmission || isComplianceReview || actionBusy.startsWith(`${vendorId}:`)}
            status={vendor?.status}
            sendBackDisabled={revisionLimitReached}
            holdDisabled={revisionLimitReached}
            acceptDisabled={!approvalReadiness?.isReadyForApproval}
            hiddenActions={["accept_with_note", "hold", "send_back"]}
            acceptHelper={
              missingActiveSubmission
                ? t("account.vendor_not_submitted", "Decision actions stay locked until the vendor explicitly submits a complete package.")
                : isComplianceReview
                ? t("account.compliance_review_locked", "Qualification and selection are locked until every changed required document is verified.")
                : waitingForVendorResubmission
                ? t("account.waiting_vendor_resubmission", "Decision actions are locked until the vendor submits the requested revision.")
                : t("account.approve_requirements", "Approve becomes available after the qualification profile is complete and all required documents are uploaded and verified.")
            }
            labels={actionLabels}
            onAction={handleReviewVendor}
          />
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm">
            {t("account.loading_vendor_detail", "Loading vendor review detail...")}
          </div>
        ) : vendor ? (
          <VendorReviewPanel
            vendor={vendor}
            actionBusy={actionBusy}
            workflowLocked={missingActiveSubmission || waitingForVendorResubmission || vendor.status === "on_hold" || vendor.status === "rejected"}
            revisionRequestDisabled={revisionLimitReached}
            onVerifyDocument={handleVerifyDocument}
            onRejectDocument={handleRejectDocument}
            onRequestDocumentResubmission={handleRequestDocumentResubmission}
          />
        ) : (
          <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm">
            {t("account.vendor_detail_not_found", "Vendor detail not found.")}
          </div>
        )}
      </div>
    </AccountManagementLayout>
  )
}

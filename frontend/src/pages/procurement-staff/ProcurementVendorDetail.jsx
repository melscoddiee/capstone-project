import { useCallback, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import ApprovalDecisionBar from "../../components/admin/ApprovalDecisionBar"
import QualificationScoreCard from "../../components/admin/QualificationScoreCard"
import VendorReviewPanel, { VendorStatusBadge } from "../../components/admin/VendorReviewPanel"
import { ApprovalErrorBanner } from "../../components/admin/ApprovalWorkspace"
import {
  getVendorDocumentLabel,
  getVendorApprovalReadiness,
  getVendorName,
  formatVendorSelectionRecommendation,
} from "../../components/admin/vendorReviewUtils"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { usePreferences } from "../../hooks/usePreferences"
import {
  getVendorDetail,
  reviewVendor,
  verifyVendorDocument,
  requestVendorDocumentRevision,
} from "../../lib/vendorsApi"

function isReadyForSelectionStage(vendor) {
  return (
    vendor?.status === "approved" &&
    ["qualified", "qualified_with_note"].includes(vendor?.qualification_status)
  )
}

function StageTransferPanel({ vendor, onOpenRanking }) {
  const { t } = usePreferences()

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 shadow-sm dark:border-emerald-300/60 dark:bg-emerald-400/10 dark:text-emerald-100">
      <p className="text-xs font-semibold uppercase tracking-wide">
        {t("procurement.vendor_detail.stage_two_ready", "Moved to Stage 2")}
      </p>
      <h3 className="mt-2 text-lg font-semibold">
        {t("procurement.vendor_detail.ranking_ready_title", "Ready for Ranking & Recommendation")}
      </h3>
      <p className="mt-2 text-sm leading-6">
        {t(
          "procurement.vendor_detail.ranking_ready_desc",
          "This vendor is already qualified and no longer appears in the default Vendor Review queue. Continue selection from the ranking workspace."
        )}
      </p>
      <div className="mt-4 rounded-lg border border-emerald-200 bg-white/70 px-3 py-2 text-sm dark:border-emerald-300/40 dark:bg-slate-950/30">
        <span className="font-semibold">
          {t("procurement.vendor_detail.current_recommendation", "Current recommendation")}:
        </span>{" "}
        {formatVendorSelectionRecommendation(vendor.selection_recommendation, t)
          || t("vendor.selection_recommendation.pending", "Pending")}
      </div>
      <button
        type="button"
        onClick={onOpenRanking}
        className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 dark:bg-emerald-300 dark:text-slate-950 dark:hover:bg-emerald-200"
      >
        {t("procurement.vendor_detail.open_ranking", "Open Ranking & Recommendation")}
      </button>
    </div>
  )
}

export default function ProcurementVendorDetail() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [loadErrorStatus, setLoadErrorStatus] = useState(null)
  const [actionBusy, setActionBusy] = useState("")
  const approvalReadiness = vendor ? getVendorApprovalReadiness(vendor) : null
  const readyForSelectionStage = isReadyForSelectionStage(vendor)
  const waitingForVendorResubmission = vendor?.status === "revision_requested"
  const revisionLimitReached = Number(vendor?.revision_count || 0) >= 3
  const isComplianceReview = vendor?.qualification_status === "compliance_review"
  const missingActiveSubmission = vendor?.status === "pending" && !vendor?.submitted_for_review_at

  const loadVendor = useCallback(async (targetVendorId = vendorId) => {
    if (!targetVendorId) {
      return
    }

    setLoading(true)
    setError("")
    setLoadErrorStatus(null)

    try {
      const data = await getVendorDetail(targetVendorId)
      setVendor(data)
    } catch (nextError) {
      setError(nextError.message)
      setLoadErrorStatus(nextError.status || null)
      setVendor(null)
    } finally {
      setLoading(false)
    }
  }, [vendorId])

  useEffect(() => {
    void loadVendor()
  }, [loadVendor])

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
        reason: `${getVendorDocumentLabel(documentType, t) || t("vendor.review.document", "Document")}: ${reason}`,
      })
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleReviewVendor(payload) {
    if (!vendorId) {
      return
    }

    setActionBusy(`${vendorId}:${payload.action}`)
    setError("")

    try {
      await reviewVendor(vendorId, payload)
      if (["accept", "accept_with_note"].includes(payload.action)) {
        navigate("/procurement/recommendations")
        return
      }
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
          reason ||
          t("procurement.vendor_detail.default_resubmission_reason", "Required document {document} must be uploaded or revised before vendor qualification.", {
            document: getVendorDocumentLabel(documentType, t),
          }),
      })
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  return (
    <ProcurementLayout>
      <div className="w-full space-y-6">
        <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none lg:p-7">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600 dark:text-teal-300">
                {readyForSelectionStage
                  ? t("procurement.vendor_detail.stage_two_eyebrow", "Ranking & Recommendation")
                  : t("procurement.vendor_detail.eyebrow", "Vendor Review")}
              </p>
              <div className="mt-3">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                  {vendor ? getVendorName(vendor, t("vendor.review.unnamed_vendor", "Unnamed Vendor")) : t("procurement.vendor_detail.title", "Vendor detail")}
                </h1>
                {vendor ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <VendorStatusBadge status={vendor.status} />
                    <VendorStatusBadge status={vendor.qualification_status || "missing"} />
                    <VendorStatusBadge status={vendor.selection_status || "missing"} />
                    {vendor.revision_count > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-300/60 dark:bg-amber-400/10 dark:text-amber-100">
                        {t(
                          "procurement.vendor_detail.revision",
                          "Revision {count} / {max}",
                          { count: vendor.revision_count, max: 3 }
                        )}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {vendor?.last_send_back_reason && vendor.status === "revision_requested" ? (
                  <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-300/60 dark:bg-amber-400/10 dark:text-amber-100">
                    <span className="font-semibold">
                      {t("procurement.vendor_detail.pending_revision", "Pending revision:")}
                    </span>{" "}
                    {vendor.last_send_back_reason}
                  </div>
                ) : null}
              </div>
              {/* <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Review profile readiness, required documents, and final approval decision from one focused page.
              </p> */}
            </div>

            <div className="flex flex-wrap items-center gap-3 xl:justify-end">
              <div
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                  readyForSelectionStage
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70"
                    : approvalReadiness?.isReadyForApproval
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70"
                    : "border-amber-300 bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70"
                }`}
              >
                {readyForSelectionStage
                  ? t("procurement.vendor_detail.ready_for_ranking", "Ready for ranking")
                  : approvalReadiness?.isReadyForApproval
                  ? t("procurement.vendor_detail.ready_for_approval", "Ready to qualify")
                  : t("procurement.vendor_detail.waiting_complete_package", "Waiting for complete package")}
              </div>
              {readyForSelectionStage ? (
                <button
                  type="button"
                  onClick={() => navigate("/procurement/recommendations")}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70 dark:hover:bg-emerald-400/10"
                >
                  {t("procurement.vendor_detail.open_ranking_short", "Ranking")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => navigate("/procurement/vendors")}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
              >
                {t("procurement.vendor_detail.back_to_list", "Back to List")}
              </button>
              <button
                type="button"
                onClick={() => void loadVendor()}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/80 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
              >
                {t("common.refresh", "Refresh")}
              </button>
            </div>
          </div>
        </section>

        <ApprovalErrorBanner message={error} />

        {!loading && vendor?.qualification_score ? (
          <QualificationScoreCard score={vendor.qualification_score} />
        ) : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            {t("procurement.vendor_detail.loading", "Loading vendor review detail...")}
          </div>
        ) : vendor ? (
          <VendorReviewPanel
            vendor={vendor}
            actionBusy={actionBusy}
            workflowLocked={missingActiveSubmission || waitingForVendorResubmission || vendor.status === "on_hold" || vendor.status === "rejected"}
            revisionRequestDisabled={revisionLimitReached}
            reviewActions={
              readyForSelectionStage ? (
                <StageTransferPanel
                  vendor={vendor}
                  onOpenRanking={() => navigate("/procurement/recommendations")}
                />
              ) : (
                <ApprovalDecisionBar
                  title={t("procurement.vendor_detail.decision", "Decision")}
                  description={
                    missingActiveSubmission
                      ? t(
                          "procurement.vendor_detail.not_submitted",
                          "Decision actions stay locked until the vendor explicitly submits a complete package."
                        )
                      : isComplianceReview
                      ? t(
                          "procurement.vendor_detail.compliance_review",
                          "Qualification and selection are locked until every changed required document is verified."
                        )
                      : waitingForVendorResubmission
                      ? t(
                          "procurement.vendor_detail.waiting_resubmission",
                          "Decision actions are locked until the vendor submits the requested revision."
                        )
                      : t("procurement.vendor_detail.decision_desc", "Decide whether this vendor is qualified for the selection shortlist. Document revision stays in this review flow.")
                  }
                  disabled={
                    !vendor ||
                    missingActiveSubmission ||
                    isComplianceReview ||
                    waitingForVendorResubmission ||
                    actionBusy.startsWith(`${vendorId}:`)
                  }
                  status={vendor.status}
                  sendBackDisabled={revisionLimitReached}
                  holdDisabled={revisionLimitReached}
                  acceptDisabled={!approvalReadiness?.isReadyForApproval}
                  hiddenActions={["accept_with_note", "hold", "send_back"]}
                  acceptHelper={
                    missingActiveSubmission || waitingForVendorResubmission || isComplianceReview
                      ? ""
                      : t("procurement.vendor_detail.approve_helper", "Qualify is available after profile, required uploads, and verification are complete. Use Qualified with Note only for conditional cases.")
                  }
                  labels={{
                    accept: t("procurement.vendor_detail.approve", "Qualify"),
                    acceptWithNote: t("procurement.vendor_detail.qualify_with_note", "Qualify with Note"),
                    send_back: t("procurement.vendor_detail.send_back", "Send Back"),
                    reject: t("procurement.vendor_detail.reject", "Disqualify"),
                    acceptWithNoteReason: t("procurement.vendor_detail.qualify_note_reason", "Qualification note"),
                    sendBackReason: t("procurement.vendor_detail.send_back_reason", "Reason for send back"),
                    rejectReason: t("procurement.vendor_detail.reject_reason", "Reason for disqualification"),
                    reasonPlaceholder: t("procurement.vendor_detail.reason_placeholder", "Write the message that will be shared with the vendor"),
                    save: t("procurement.vendor_detail.save_message", "Save Message"),
                    fieldLabel: t("procurement.vendor_detail.message", "Message"),
                  }}
                  layout="stacked"
                  onAction={handleReviewVendor}
                />
              )
            }
            onVerifyDocument={handleVerifyDocument}
            onRejectDocument={handleRejectDocument}
            onRequestDocumentResubmission={handleRequestDocumentResubmission}
          />
        ) : loadErrorStatus === 404 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            {t("procurement.vendor_detail.not_found", "Vendor detail not found.")}
          </div>
        ) : null}
      </div>
    </ProcurementLayout>
  )
}

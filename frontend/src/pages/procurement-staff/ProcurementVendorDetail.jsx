import { useCallback, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import ApprovalDecisionBar from "../../components/admin/ApprovalDecisionBar"
import VendorReviewPanel, { VendorStatusBadge } from "../../components/admin/VendorReviewPanel"
import { ApprovalErrorBanner } from "../../components/admin/ApprovalWorkspace"
import {
  getVendorDocumentLabel,
  getVendorApprovalReadiness,
  getVendorName,
} from "../../components/admin/vendorReviewUtils"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import {
  getVendorDetail,
  reviewVendor,
  verifyVendorDocument,
  rejectVendorDocument,
} from "../../lib/vendorsApi"

const VENDOR_ACTION_LABELS = {
  accept: "Approve",
  send_back: "Send Back",
  reject: "Reject",
  sendBackReason: "Reason for send back",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the message that will be shared with the vendor",
  save: "Save Message",
}

export default function ProcurementVendorDetail() {
  const navigate = useNavigate()
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const approvalReadiness = vendor ? getVendorApprovalReadiness(vendor) : null

  const loadVendor = useCallback(async (targetVendorId = vendorId) => {
    if (!targetVendorId) {
      return
    }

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
      await rejectVendorDocument(targetVendorId, documentId)
      if (reason) {
        await reviewVendor(targetVendorId, {
          action: "hold",
          reason: `${getVendorDocumentLabel(documentType) || "Document"}: ${reason}`,
        })
      }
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
      await reviewVendor(targetVendorId, {
        action: "hold",
        reason:
          reason ||
          `Required document ${getVendorDocumentLabel(documentType)} must be uploaded or revised before procurement approval.`,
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
                Vendor Review
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                  {vendor ? getVendorName(vendor) : "Vendor detail"}
                </h1>
                {vendor ? (
                  <>
                    <VendorStatusBadge status={vendor.status} />
                    <VendorStatusBadge status={vendor.qualification_status || "missing"} />
                    <VendorStatusBadge status={vendor.selection_status || "missing"} />
                  </>
                ) : null}
              </div>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Review profile readiness, required documents, and final approval decision from one focused page.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 xl:justify-end">
              <div
                className={`rounded-lg border px-3 py-2 text-sm font-semibold ${
                  approvalReadiness?.isReadyForApproval
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70"
                    : "border-amber-300 bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70"
                }`}
              >
                {approvalReadiness?.isReadyForApproval
                  ? "Ready for approval"
                  : "Waiting for complete package"}
              </div>
              <button
                type="button"
                onClick={() => navigate("/procurement/vendors")}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Back to List
              </button>
              <button
                type="button"
                onClick={() => void loadVendor()}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/80 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
              >
                Refresh
              </button>
            </div>
          </div>
        </section>

        <ApprovalErrorBanner message={error} />

        {loading ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Loading vendor review detail...
          </div>
        ) : vendor ? (
          <VendorReviewPanel
            vendor={vendor}
            actionBusy={actionBusy}
            reviewActions={
              <ApprovalDecisionBar
                title="Decision"
                description="Choose one action after reviewing blockers."
                disabled={!vendor || actionBusy.startsWith(`${vendorId}:`)}
                acceptDisabled={!approvalReadiness?.isReadyForApproval}
                acceptHelper="Approve is available after profile, required uploads, and verification are complete."
                labels={VENDOR_ACTION_LABELS}
                layout="stacked"
                onAction={handleReviewVendor}
              />
            }
            onVerifyDocument={handleVerifyDocument}
            onRejectDocument={handleRejectDocument}
            onRequestDocumentResubmission={handleRequestDocumentResubmission}
          />
        ) : (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Vendor detail not found.
          </div>
        )}
      </div>
    </ProcurementLayout>
  )
}

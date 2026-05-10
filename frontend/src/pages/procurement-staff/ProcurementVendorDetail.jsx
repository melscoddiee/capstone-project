import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"

import AccountActionMenu from "../../components/admin/AccountActionMenu"
import VendorReviewPanel, { VendorStatusBadge } from "../../components/admin/VendorReviewPanel"
import { ApprovalErrorBanner, ApprovalPageHeader } from "../../components/admin/ApprovalWorkspace"
import {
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
  hold: "Send Back",
  reject: "Reject",
  holdReason: "Reason for send back",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the message that will be shared with the vendor",
  save: "Save Message",
}

export default function ProcurementVendorDetail() {
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")
  const approvalReadiness = vendor ? getVendorApprovalReadiness(vendor) : null

  async function loadVendor(targetVendorId = vendorId) {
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
  }

  useEffect(() => {
    void loadVendor()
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
      await rejectVendorDocument(targetVendorId, documentId)
      if (reason) {
        await reviewVendor(targetVendorId, {
          action: "hold",
          reason: `${documentType || "Document"}: ${reason}`,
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
          `Required document ${documentType} must be uploaded or revised before procurement approval.`,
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
      <div className="mx-auto max-w-[1440px] space-y-6 px-1">
        <ApprovalPageHeader
          eyebrow="Vendor Registry"
          title={vendor ? getVendorName(vendor) : "Vendor detail"}
          description="Review document completeness, verification status, and final vendor decision from one dedicated procurement page."
          action={
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  approvalReadiness?.isReadyForApproval
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                {approvalReadiness?.isReadyForApproval
                  ? "Ready to approve"
                  : "Waiting for complete documents"}
              </div>
              <button
                type="button"
                onClick={() => void loadVendor()}
                disabled={loading}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Refresh Detail
              </button>
              <AccountActionMenu
                disabled={!vendor || actionBusy.startsWith(`${vendorId}:`)}
                acceptDisabled={!approvalReadiness?.isReadyForApproval}
                acceptHelper="Approve becomes available after the profile is complete and all required documents are uploaded and verified."
                labels={VENDOR_ACTION_LABELS}
                buildPayload={(action, reason) => ({ action, reason })}
                onAction={handleReviewVendor}
              />
            </div>
          }
        />

        {vendor ? (
          <div className="flex flex-wrap items-center gap-3">
            <VendorStatusBadge status={vendor.status} />
            <VendorStatusBadge status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
          </div>
        ) : null}

        <ApprovalErrorBanner message={error} />

        {loading ? (
          <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm">
            Loading vendor review detail...
          </div>
        ) : vendor ? (
          <VendorReviewPanel
            vendor={vendor}
            actionBusy={actionBusy}
            onVerifyDocument={handleVerifyDocument}
            onRejectDocument={handleRejectDocument}
            onRequestDocumentResubmission={handleRequestDocumentResubmission}
          />
        ) : (
          <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm">
            Vendor detail not found.
          </div>
        )}
      </div>
    </ProcurementLayout>
  )
}

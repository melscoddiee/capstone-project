import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"

import AccountActionMenu from "../../../components/admin/AccountActionMenu"
import VendorReviewPanel, { VendorStatusBadge } from "../../../components/admin/VendorReviewPanel"
import { getVendorName } from "../../../components/admin/vendorReviewUtils"
import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import {
  approveVendor,
  getVendorDetail,
  rejectVendor,
  rejectVendorDocument,
  reviewVendor,
  verifyVendorDocument,
} from "../../../lib/vendorsApi"

const VENDOR_ACTION_LABELS = {
  accept: "Approve",
  hold: "Hold",
  reject: "Reject",
  holdReason: "Reason for hold",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the reason for this vendor action",
  save: "Save Action",
}

export default function VendorAccountDetail() {
  const navigate = useNavigate()
  const { vendorId } = useParams()
  const [vendor, setVendor] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionBusy, setActionBusy] = useState("")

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

  async function handleRejectDocument(targetVendorId, documentId) {
    setActionBusy(`${targetVendorId}:${documentId}:reject`)
    setError("")

    try {
      await rejectVendorDocument(targetVendorId, documentId)
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleApproveVendor(targetVendorId) {
    setActionBusy(`${targetVendorId}:approve`)
    setError("")

    try {
      await approveVendor(targetVendorId)
      await loadVendor()
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setActionBusy("")
    }
  }

  async function handleRejectVendor(targetVendorId) {
    setActionBusy(`${targetVendorId}:reject`)
    setError("")

    try {
      await rejectVendor(targetVendorId)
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

  return (
    <AccountManagementLayout>
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <button
                type="button"
                onClick={() => navigate("/admin/account/vendor")}
                className="text-sm font-medium text-teal-600 hover:underline"
              >
                ← Back to vendor accounts
              </button>
              <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-teal-600">
                Vendor Review Detail
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                {vendor ? getVendorName(vendor) : "Vendor detail"}
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Review vendor completeness in a dedicated page without collapsing the table row, while keeping the same verification layout.
              </p>
              {vendor ? (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <VendorStatusBadge status={vendor.status} />
                  <VendorStatusBadge status={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={loadVendor}
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Refresh Detail
              </button>
              <AccountActionMenu
                disabled={!vendor || actionBusy.startsWith(`${vendorId}:`)}
                labels={VENDOR_ACTION_LABELS}
                buildPayload={(action, reason) => ({ action, reason })}
                onAction={handleReviewVendor}
              />
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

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
            onApproveVendor={handleApproveVendor}
            onRejectVendor={handleRejectVendor}
          />
        ) : (
          <div className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center text-sm text-slate-400 shadow-sm">
            Vendor detail not found.
          </div>
        )}
      </div>
    </AccountManagementLayout>
  )
}

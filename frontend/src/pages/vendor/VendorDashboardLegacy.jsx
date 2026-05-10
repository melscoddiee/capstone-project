import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import VendorPerformanceSummary, { PerformanceCategoryBadge } from "./VendorPerformanceSummary"
import { VENDOR_MENU } from "./vendorNavigation"

function StatusBadge({ status }) {
  const tones = {
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    missing: "bg-slate-50 text-slate-600 ring-slate-200",
    complete: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    incomplete: "bg-rose-50 text-rose-700 ring-rose-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${tones[status] || tones.missing}`}>
      {status || "missing"}
    </span>
  )
}

function MetricCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700 ring-teal-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    rose: "bg-rose-50 text-rose-700 ring-rose-100",
    slate: "bg-slate-50 text-slate-700 ring-slate-100",
  }

  return (
    <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase text-slate-400">{label}</p>
          <div className="mt-4 text-2xl font-semibold text-slate-900">{value}</div>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${tones[tone]}`}>
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-slate-500">{helper}</p>
    </div>
  )
}

function ActivityItem({ icon, title, detail, time, tone = "slate" }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
    slate: "bg-slate-50 text-slate-600",
  }

  return (
    <div className="flex gap-4 rounded-lg border border-slate-100 bg-white p-4">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
        <DashboardIcon name={icon} className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-900">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-500">{detail}</p>
        <p className="mt-2 text-xs font-medium uppercase text-slate-400">{time}</p>
      </div>
    </div>
  )
}

function ProfileSummaryCard({ vendor }) {
  const capability = vendor?.capability

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-3">
        <DashboardIcon name="building" className="h-5 w-5 text-teal-700" />
        <p className="text-xl font-semibold text-slate-900">Profile Summary</p>
      </div>
      <div className="mt-5 grid gap-3">
        {[
          ["Company", vendor?.company_name || vendor?.name || "-"],
          ["Contact", vendor?.contact_person || vendor?.email || "-"],
          ["Phone", vendor?.phone || "-"],
          ["Service", capability?.service_type || "Not selected"],
          ["Capacity", capability?.capacity_unit || "Not selected"],
        ].map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-4 rounded-lg bg-slate-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className="max-w-[65%] text-right text-sm font-semibold text-slate-700">{value}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function UploadedDocumentsCard({ documents = [], onManage }) {
  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <DashboardIcon name="file" className="h-5 w-5 text-teal-700" />
          <p className="text-xl font-semibold text-slate-900">Uploaded Documents</p>
        </div>
        <button
          type="button"
          onClick={onManage}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          Manage
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {documents.length ? (
          documents.slice(0, 5).map((document) => (
            <div key={document.id || document.document_type} className="flex items-center justify-between gap-4 rounded-lg border border-slate-100 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{document.document_type}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Uploaded {document.updated_at ? new Date(document.updated_at).toLocaleDateString("id-ID") : "-"}
                </p>
              </div>
              <StatusBadge status={document.status} />
            </div>
          ))
        ) : (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
            No documents uploaded yet.
          </div>
        )}
      </div>
    </section>
  )
}

function NotificationPanel({ vendor, performance }) {
  const rejectedCount = (vendor?.documents || []).filter((item) => item.status === "rejected").length
  const pendingCount = (vendor?.documents || []).filter((item) => item.status === "pending").length
  const items = [
    rejectedCount
      ? {
          title: "Document action required",
          detail: `${rejectedCount} document${rejectedCount > 1 ? "s need" : " needs"} replacement before approval can continue.`,
          tone: "rose",
        }
      : null,
    pendingCount
      ? {
          title: "Documents under review",
          detail: `${pendingCount} document${pendingCount > 1 ? "s are" : " is"} waiting for admin verification.`,
          tone: "amber",
        }
      : null,
    vendor?.ready_for_evaluation
      ? {
          title: "Ready for procurement evaluation",
          detail: "Your profile and documents are ready for procurement scoring.",
          tone: "emerald",
        }
      : null,
    performance?.evaluation_status === "Evaluated"
      ? {
          title: "Performance feedback available",
          detail: performance.insight,
          tone: "teal",
        }
      : null,
  ].filter(Boolean)

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-3">
        <DashboardIcon name="bell" className="h-5 w-5 text-teal-700" />
        <p className="text-xl font-semibold text-slate-900">Notifications</p>
      </div>

      <div className="mt-5 space-y-3">
        {items.length ? (
          items.slice(0, 4).map((item) => (
            <div key={item.title} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">{item.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">{item.detail}</p>
            </div>
          ))
        ) : (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
            No new notifications.
          </div>
        )}
      </div>
    </section>
  )
}

function formatDate(value) {
  if (!value) {
    return "No timestamp"
  }

  return new Date(value).toLocaleString("id-ID")
}

function buildActivities(vendor, performance) {
  const activities = []

  if (performance?.updated_at) {
    activities.push({
      icon: "barChart",
      title: "Performance summary updated",
      detail: performance.insight,
      time: formatDate(performance.updated_at),
      tone: performance.performance_category === "Poor" ? "rose" : "teal",
    })
  }

  if (vendor?.status) {
    activities.push({
      icon: vendor.status === "approved" ? "check" : "shield",
      title: "Vendor approval status",
      detail: `Current account status is ${vendor.status}.`,
      time: formatDate(vendor.reviewed_at || vendor.created_at),
      tone: vendor.status === "approved" ? "emerald" : vendor.status === "rejected" ? "rose" : "amber",
    })
  }

  ;(vendor?.documents || []).slice(0, 3).forEach((document) => {
    activities.push({
      icon: "file",
      title: `${document.document_type} document`,
      detail: `Verification status is ${document.status}.`,
      time: formatDate(document.reviewed_at || document.updated_at || document.created_at),
      tone: ["verified", "approved"].includes(document.status) ? "emerald" : document.status === "rejected" ? "rose" : "amber",
    })
  })

  return activities.slice(0, 5)
}

export default function VendorDashboardLegacy() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [performanceResult, setPerformanceResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const effectiveRole = getEffectiveRole(user)
  const redirectPath = getApprovedRoute(user)
  const userId = user?.id || ""

  useEffect(() => {
    if (!effectiveRole) {
      return
    }

    if (effectiveRole !== "vendor") {
      navigate(redirectPath)
      return
    }

    async function loadDashboard() {
      setLoading(true)
      setError("")

      try {
        const [profileOutcome, performanceOutcome] = await Promise.allSettled([
          getMyVendorProfile(),
          getMyEvaluationResult(),
        ])

        if (profileOutcome.status === "fulfilled") {
          setVendor(profileOutcome.value)
        } else if (!profileOutcome.reason.message.toLowerCase().includes("not found")) {
          setError(profileOutcome.reason.message)
        }

        setPerformanceResult(
          performanceOutcome.status === "fulfilled" ? performanceOutcome.value : null
        )
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    void loadDashboard()
  }, [effectiveRole, navigate, redirectPath, userId])

  const activities = useMemo(
    () => buildActivities(vendor, performanceResult),
    [vendor, performanceResult]
  )
  const pendingDocuments = (vendor?.documents || []).filter((item) => item.status === "pending").length
  const rejectedDocuments = (vendor?.documents || []).filter((item) => item.status === "rejected").length
  const category = performanceResult?.performance_category || performanceResult?.ml_prediction_category

  return (
    <PortalLayout brand="Vendor Workspace" accountLabel="Vendor Dashboard" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <section className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-teal-600">Vendor DSS Overview</p>
              <h1 className="mt-3 text-4xl font-semibold leading-tight text-slate-900">
                {vendor?.company_name || vendor?.name || "Vendor Dashboard"}
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Track approval readiness, document verification, and summarized DSS performance feedback from one workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate("/vendor/profile")}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                <DashboardIcon name="building" className="h-4 w-4" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => navigate("/vendor/documents")}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <DashboardIcon name="upload" className="h-4 w-4" />
                Upload Documents
              </button>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg bg-white p-8 text-slate-400 shadow-sm ring-1 ring-slate-100">
            Loading vendor dashboard...
          </div>
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Approval Status"
                value={<StatusBadge status={vendor?.status || "pending"} />}
                helper="Admin verifies legal profile and required documents before procurement evaluation."
                icon="shield"
                tone={vendor?.status === "approved" ? "emerald" : vendor?.status === "rejected" ? "rose" : "amber"}
              />
              <MetricCard
                label="Evaluation Readiness"
                value={<StatusBadge status={vendor?.ready_for_evaluation ? "complete" : "incomplete"} />}
                helper={vendor?.ready_for_evaluation ? "Ready for procurement evaluation." : "Complete profile and document verification first."}
                icon="clipboard"
                tone={vendor?.ready_for_evaluation ? "emerald" : "amber"}
              />
              <MetricCard
                label="Document Verification"
                value={<StatusBadge status={vendor?.document_status || "missing"} />}
                helper={`${pendingDocuments} pending and ${rejectedDocuments} rejected documents require attention.`}
                icon="file"
                tone={rejectedDocuments ? "rose" : pendingDocuments ? "amber" : "teal"}
              />
              <MetricCard
                label="ML Prediction"
                value={<PerformanceCategoryBadge category={category} />}
                helper="Only summarized performance feedback is shown to vendors."
                icon="barChart"
                tone={category === "Good" ? "emerald" : category === "Poor" ? "rose" : "amber"}
              />
            </div>

            <VendorPerformanceSummary result={performanceResult} />

            <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
              <ProfileSummaryCard vendor={vendor} />
              <UploadedDocumentsCard
                documents={vendor?.documents || []}
                onManage={() => navigate("/vendor/documents")}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
              <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xl font-semibold text-slate-900">Recent Activity</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Latest profile, document, and evaluation updates.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/vendor/notifications")}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
                  >
                    <DashboardIcon name="bell" className="h-4 w-4" />
                    View All
                  </button>
                </div>

                <div className="mt-5 space-y-3">
                  {activities.length ? (
                    activities.map((activity) => (
                      <ActivityItem key={`${activity.title}-${activity.time}`} {...activity} />
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
                      No dashboard activity yet.
                    </div>
                  )}
                </div>
              </section>

              <div className="space-y-6">
                <NotificationPanel vendor={vendor} performance={performanceResult} />
                <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
                  <p className="text-xl font-semibold text-slate-900">Readiness Checklist</p>
                  <div className="mt-5 space-y-3">
                    {[
                      ["Profile complete", vendor?.profile_complete],
                      ["Required documents uploaded", vendor?.required_documents_uploaded],
                      ["Documents verified", vendor?.documents_approved],
                      ["Ready for evaluation", vendor?.ready_for_evaluation],
                    ].map(([label, done]) => (
                      <div key={label} className="flex items-center justify-between rounded-lg border border-slate-100 p-4">
                        <span className="text-sm font-medium text-slate-700">{label}</span>
                        <StatusBadge status={done ? "complete" : "pending"} />
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </PortalLayout>
  )
}

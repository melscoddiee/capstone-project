import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentDefinition,
} from "../../lib/vendorDocuments"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { PerformanceCategoryBadge } from "./VendorPerformanceSummary"
import { VENDOR_MENU } from "./vendorNavigation"

function StatusBadge({ status }) {
  const tones = {
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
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

function getDocumentCounts(vendor) {
  const documents = vendor?.documents || []
  const documentsByType = documents.reduce((accumulator, document) => {
    accumulator[document.document_type] = document
    return accumulator
  }, {})
  const requiredUploaded = REQUIRED_VENDOR_DOCUMENTS.filter((type) => documentsByType[type]).length
  const missingRequired = REQUIRED_VENDOR_DOCUMENTS.filter((type) => !documentsByType[type])
  const rejected = documents.filter((item) => item.status === "rejected")
  const pending = documents.filter((item) => item.status === "pending")
  const verified = documents.filter((item) => ["verified", "approved"].includes(item.status))

  return {
    requiredUploaded,
    requiredTotal: REQUIRED_VENDOR_DOCUMENTS.length,
    missingRequired,
    rejected,
    pending,
    verified,
  }
}

function getNextAction(vendor, performance) {
  const documentCounts = getDocumentCounts(vendor)

  if (!vendor) {
    return {
      tone: "amber",
      icon: "building",
      title: "Complete your company profile",
      description: "Add your company identity, service capability, commercial terms, and required documents.",
      label: "Complete Profile",
      path: "/vendor/profile",
    }
  }

  if (vendor.status === "rejected") {
    return {
      tone: "rose",
      icon: "alert",
      title: "Review the admin rejection note",
      description: vendor.review_note || "Your submission needs correction before the account can continue.",
      label: "View Review Summary",
      path: "/vendor/profile?section=review",
    }
  }

  if (documentCounts.rejected.length) {
    const firstRejected = documentCounts.rejected[0]
    return {
      tone: "rose",
      icon: "file",
      title: `Replace ${getVendorDocumentDefinition(firstRejected.document_type).label}`,
      description: firstRejected.reject_reason || "A rejected document must be corrected before admin review can continue.",
      label: "Fix Document",
      path: "/vendor/profile?section=documents",
    }
  }

  if (!vendor.profile_complete) {
    return {
      tone: "amber",
      icon: "building",
      title: "Complete company profile details",
      description: "Some required company, service, or commercial information is still missing.",
      label: "Complete Profile",
      path: "/vendor/profile",
    }
  }

  if (documentCounts.missingRequired.length) {
    return {
      tone: "amber",
      icon: "upload",
      title: `Upload ${getVendorDocumentDefinition(documentCounts.missingRequired[0]).label}`,
      description: `${documentCounts.missingRequired.length} required document${documentCounts.missingRequired.length > 1 ? "s are" : " is"} still missing.`,
      label: "Upload Documents",
      path: "/vendor/profile?section=documents",
    }
  }

  if (!vendor.documents_approved) {
    return {
      tone: "amber",
      icon: "clock",
      title: "Waiting for document verification",
      description: "Your required documents are uploaded and waiting for admin verification.",
      label: "View Documents",
      path: "/vendor/profile?section=documents",
    }
  }

  if (!vendor.ready_for_evaluation) {
    return {
      tone: "teal",
      icon: "shield",
      title: "Waiting for procurement review",
      description: "Your account is nearly ready. Procurement will continue after the final readiness review.",
      label: "View Summary",
      path: "/vendor/profile?section=review",
    }
  }

  if (performance?.updated_at) {
    return {
      tone: "emerald",
      icon: "barChart",
      title: "Performance feedback is available",
      description: performance.recommendation || "Review the latest category and improvement recommendation from procurement.",
      label: "View Feedback",
      path: "/vendor/feedback",
    }
  }

  return {
    tone: "emerald",
    icon: "check",
    title: "Account ready for procurement",
    description: "Your profile and required documents are ready. You can monitor updates from notifications.",
    label: "View Notifications",
    path: "/vendor/notifications",
  }
}

function ActionCenterCard({ action, vendor, onNavigate }) {
  const tones = {
    teal: "border-teal-100 bg-teal-50 text-teal-700",
    amber: "border-amber-100 bg-amber-50 text-amber-700",
    emerald: "border-emerald-100 bg-emerald-50 text-emerald-700",
    rose: "border-rose-100 bg-rose-50 text-rose-700",
  }

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-7">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-4">
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border ${tones[action.tone] || tones.teal}`}>
            <DashboardIcon name={action.icon} className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">Next required action</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900">{action.title}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{action.description}</p>
            {vendor?.review_note ? (
              <div className="mt-4 rounded-lg border border-sky-100 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-700">
                {vendor.review_note}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate(action.path)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 text-sm font-semibold text-white transition hover:bg-teal-700"
          >
            <DashboardIcon name={action.icon} className="h-4 w-4" />
            {action.label}
          </button>
          <button
            type="button"
            onClick={() => onNavigate("/vendor/notifications")}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
          >
            <DashboardIcon name="bell" className="h-4 w-4" />
            Notifications
          </button>
        </div>
      </div>
    </section>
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

function ProgressChecklist({ vendor, documentCounts, onNavigate }) {
  const items = [
    {
      label: "Company profile",
      done: Boolean(vendor?.profile_complete),
      path: "/vendor/profile",
    },
    {
      label: "Required documents",
      done: documentCounts.requiredUploaded === documentCounts.requiredTotal,
      path: "/vendor/profile?section=documents",
    },
    {
      label: "Admin verification",
      done: Boolean(vendor?.documents_approved),
      path: "/vendor/profile?section=review",
    },
    {
      label: "Procurement review ready",
      done: Boolean(vendor?.ready_for_evaluation),
      path: "/vendor/profile?section=review",
    },
  ]
  const completedCount = items.filter((item) => item.done).length

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-900">Account readiness</p>
          <p className="mt-1 text-sm text-slate-500">Complete these steps before procurement can fully review your account.</p>
        </div>
        <span className="inline-flex w-fit rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-100">
          {completedCount}/{items.length} complete
        </span>
      </div>

      <div className="mt-5 space-y-3">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.path)}
            className="flex w-full items-center justify-between gap-4 rounded-lg border border-slate-100 p-4 text-left transition hover:border-teal-200 hover:bg-teal-50"
          >
            <div className="flex items-center gap-3">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                <DashboardIcon name={item.done ? "check" : "clock"} className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-slate-800">{item.label}</span>
            </div>
            <StatusBadge status={item.done ? "complete" : "pending"} />
          </button>
        ))}
      </div>
    </section>
  )
}

function DocumentSummaryCard({ documentCounts, onNavigate }) {
  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xl font-semibold text-slate-900">Documents</p>
          <p className="mt-1 text-sm text-slate-500">Required documents are prioritized for admin verification.</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/vendor/profile?section=documents")}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          <DashboardIcon name="file" className="h-4 w-4" />
          Manage
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {[
          ["Required uploaded", `${documentCounts.requiredUploaded}/${documentCounts.requiredTotal}`, "teal"],
          ["Rejected", documentCounts.rejected.length, "rose"],
          ["Pending review", documentCounts.pending.length, "amber"],
          ["Verified", documentCounts.verified.length, "emerald"],
        ].map(([label, value, tone]) => (
          <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className={`mt-3 text-2xl font-semibold ${
              tone === "rose" ? "text-rose-700" : tone === "amber" ? "text-amber-700" : tone === "emerald" ? "text-emerald-700" : "text-teal-700"
            }`}>
              {value}
            </p>
          </div>
        ))}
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

function formatJourneyStep(value) {
  if (!value) {
    return "Profile"
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function buildActivities(vendor, performance) {
  const activities = []

  ;(vendor?.review_history || []).slice(0, 3).forEach((item) => {
    activities.push({
      icon: item.entity_type === "document" ? "file" : item.entity_type === "evaluation" ? "barChart" : "shield",
      title: `${item.entity_type} ${item.action}`,
      detail: item.review_note || item.reject_reason || "Workflow state updated through the unified vendor journey.",
      time: formatDate(item.created_at),
      tone: item.to_status === "approved" ? "emerald" : item.to_status === "rejected" ? "rose" : item.to_status === "on_hold" ? "amber" : "teal",
    })
  })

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

function PerformanceSnapshotCard({ performance, latestEvaluation, onNavigate }) {
  const category = performance?.performance_category || performance?.ml_prediction_category || latestEvaluation?.status

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xl font-semibold text-slate-900">Performance snapshot</p>
          <p className="mt-1 text-sm text-slate-500">A short summary of the latest procurement feedback.</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/vendor/feedback")}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          <DashboardIcon name="barChart" className="h-4 w-4" />
          View Feedback
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Category</p>
          <div className="mt-3">
            <PerformanceCategoryBadge category={category || null} />
          </div>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Evaluation score</p>
          <p className="mt-3 text-2xl font-semibold text-slate-900">{latestEvaluation?.ahp_score ?? latestEvaluation?.total_score ?? "-"}</p>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Period</p>
          <p className="mt-3 text-base font-semibold text-slate-900">{performance?.evaluation_period || "Not evaluated yet"}</p>
        </div>
      </div>
      {(performance?.recommendation || latestEvaluation?.decision_note) ? (
        <div className="mt-4 rounded-lg border border-sky-100 bg-sky-50 p-4 text-sm leading-6 text-sky-700">
          {performance?.recommendation || latestEvaluation?.decision_note}
        </div>
      ) : null}
    </section>
  )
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
  const latestEvaluation = vendor?.latest_evaluation
  const documentCounts = useMemo(() => getDocumentCounts(vendor), [vendor])
  const nextAction = useMemo(
    () => getNextAction(vendor, performanceResult),
    [vendor, performanceResult]
  )
  const performanceCategory =
    performanceResult?.performance_category ||
    performanceResult?.ml_prediction_category ||
    latestEvaluation?.status

  return (
    <PortalLayout brand="Vendor Workspace" accountLabel="Home" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">Vendor account overview</p>
              <h1 className="mt-3 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                {vendor?.company_name || vendor?.name || "Vendor Workspace"}
              </h1>
              <p className="mt-3 max-w-3xl text-base leading-7 text-slate-500">
                Check your account status, complete required actions, and monitor procurement updates from one place.
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Account status</p>
              <div className="mt-2">
                <StatusBadge status={vendor?.status || "pending"} />
              </div>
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
            Loading vendor home...
          </div>
        ) : (
          <>
            <ActionCenterCard action={nextAction} vendor={vendor} onNavigate={navigate} />

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Account status"
                value={<StatusBadge status={vendor?.status || "pending"} />}
                helper="Admin verifies your company profile and required documents."
                icon="shield"
                tone={vendor?.status === "approved" ? "emerald" : vendor?.status === "rejected" ? "rose" : vendor?.status === "on_hold" ? "amber" : "amber"}
              />
              <MetricCard
                label="Current step"
                value={formatJourneyStep(vendor?.current_journey_step)}
                helper="Shows where your account is in the review process."
                icon="clipboard"
                tone="teal"
              />
              <MetricCard
                label="Required documents"
                value={`${documentCounts.requiredUploaded}/${documentCounts.requiredTotal}`}
                helper={documentCounts.missingRequired.length ? `${documentCounts.missingRequired.length} required document${documentCounts.missingRequired.length > 1 ? "s are" : " is"} still missing.` : "All required documents have been uploaded."}
                icon="file"
                tone={documentCounts.missingRequired.length || documentCounts.rejected.length ? "amber" : "emerald"}
              />
              <MetricCard
                label="Performance category"
                value={<PerformanceCategoryBadge category={performanceCategory || null} />}
                helper={performanceCategory ? "Latest published procurement feedback." : "Performance feedback will appear after evaluation."}
                icon="barChart"
                tone={performanceCategory === "Good" ? "emerald" : performanceCategory === "Poor" ? "rose" : "amber"}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
              <ProgressChecklist
                vendor={vendor}
                documentCounts={documentCounts}
                onNavigate={navigate}
              />
              <DocumentSummaryCard documentCounts={documentCounts} onNavigate={navigate} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
              <PerformanceSnapshotCard
                performance={performanceResult}
                latestEvaluation={latestEvaluation}
                onNavigate={navigate}
              />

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
            </div>
          </>
        )}
      </div>
    </PortalLayout>
  )
}

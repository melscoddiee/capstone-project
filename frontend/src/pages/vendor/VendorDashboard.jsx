import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../hooks/useAuth"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentLabel,
} from "../../lib/vendorDocuments"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { getVendorMenu } from "./vendorNavigation"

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

function getNextAction(vendor, performance, t) {
  const documentCounts = getDocumentCounts(vendor)

  if (!vendor) {
    return {
      tone: "warning",
      icon: "building",
      label: t("vendor.dashboard.complete_profile", "Complete Profile"),
      title: t("vendor.dashboard.complete_vendor_profile", "Complete Vendor Profile"),
      description: t("vendor.dashboard.complete_vendor_profile_desc", "Add your company identity and primary services."),
      path: "/vendor/profile",
    }
  }

  if (vendor.status === "revision_requested") {
    return {
      tone: "danger",
      icon: "alert",
      label: t("vendor.dashboard.view_note", "View Note"),
      title: t("vendor.dashboard.revision_needed", "Revision Needed"),
      description: vendor.review_note || t("vendor.dashboard.admin_note_needs_fix", "There is an admin note that needs follow-up."),
      path: "/vendor/profile?section=review",
    }
  }

  if (vendor.status === "on_hold") {
    return {
      tone: "warning",
      icon: "clock",
      label: t("vendor.dashboard.view_note", "View Note"),
      title: t("vendor.status.on_hold", "Review On Hold"),
      description: vendor.review_note || t("waiting.hold_desc", "Procurement paused this review."),
      path: "/vendor/profile?section=review",
    }
  }

  if (vendor.status === "rejected") {
    return {
      tone: "danger",
      icon: "alert",
      label: t("vendor.dashboard.view_note", "View Note"),
      title: t("vendor.dashboard.disqualified", "Vendor Disqualified"),
      description: vendor.review_note || t("waiting.rejected_desc", "This decision is final unless procurement reopens it."),
      path: "/vendor/profile?section=review",
    }
  }

  if (documentCounts.rejected.length) {
    const firstRejected = documentCounts.rejected[0]
    return {
      tone: "danger",
      icon: "file",
      label: t("vendor.dashboard.fix_document", "Fix Document"),
      title: t("vendor.dashboard.document_rejected_title", "{document} Rejected", {
        document: getVendorDocumentLabel(firstRejected.document_type, t),
      }),
      description: firstRejected.reject_reason || t("vendor.dashboard.replace_document_desc", "Replace the document so it can be verified again."),
      path: `/vendor/profile?section=documents&document=${encodeURIComponent(firstRejected.document_type)}`,
    }
  }

  if (!vendor.profile_complete) {
    return {
      tone: "warning",
      icon: "building",
      label: t("vendor.dashboard.manage_profile", "Manage Profile"),
      title: t("vendor.dashboard.profile_incomplete", "Profile Incomplete"),
      description: t("vendor.dashboard.profile_incomplete_desc", "Complete your company data, services, and contact details."),
      path: "/vendor/profile",
    }
  }

  if (documentCounts.missingRequired.length) {
    return {
      tone: "warning",
      icon: "upload",
      label: t("vendor.dashboard.upload_document", "Upload Document"),
      title: t("vendor.dashboard.required_documents_incomplete", "Required Documents Incomplete"),
      description: t("vendor.dashboard.missing_documents_count", "{count} document(s) still need to be uploaded.", {
        count: documentCounts.missingRequired.length,
      }),
      path: `/vendor/profile?section=documents&document=${encodeURIComponent(documentCounts.missingRequired[0])}`,
    }
  }

  if (!vendor.documents_approved) {
    return {
      tone: "warning",
      icon: "clock",
      label: t("vendor.dashboard.check_documents", "Check Documents"),
      title: t("vendor.dashboard.waiting_verification", "Waiting Verification"),
      description: t("vendor.dashboard.waiting_verification_desc", "Documents have been submitted and are being checked by admin."),
      path: "/vendor/profile?section=documents",
    }
  }

  if (performance?.updated_at) {
    return {
      tone: "success",
      icon: "bell",
      label: t("vendor.dashboard.view_feedback", "View Feedback"),
      title: t("vendor.dashboard.feedback_available", "Feedback Available"),
      description: performance.recommendation || t("vendor.dashboard.performance_note_available", "There is a performance note to review."),
      path: "/vendor/feedback",
    }
  }

  return {
    tone: "success",
    icon: "shield",
    label: t("vendor.dashboard.view_performance", "View Performance"),
    title: t("vendor.dashboard.account_ready", "Account Ready"),
    description: t("vendor.dashboard.account_ready_desc", "Your profile and main documents are ready for operations."),
    path: "/vendor/feedback",
  }
}

function formatStatus(status, t) {
  const map = {
    approved: t("vendor.dashboard.status_active", "Active"),
    verified: t("vendor.dashboard.status_active", "Active"),
    pending: t("vendor.status.pending", "Pending"),
    revision_requested: t("vendor.dashboard.status_revision", "Revision"),
    rejected: t("vendor.status.rejected", "Disqualified"),
    on_hold: t("vendor.status.on_hold", "On hold"),
    compliance_review: t("vendor.status.compliance_review", "Compliance review"),
  }

  return map[status] || t("vendor.status.pending", "Pending")
}

function MetricCard({ title, value, badge, accent }) {
  return (
    <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="flex items-start justify-between gap-4">
        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-semibold ${accent}`}>
          +
        </div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-600">
          {badge}
        </span>
      </div>
      <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{title}</p>
      <p className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">{value}</p>
    </div>
  )
}

function VendorMobileDashboard({
  vendor,
  user,
  loading,
  error,
  nextAction,
  documentCounts,
  onNavigate,
}) {
  const { t } = usePreferences()
  const displayName = vendor?.company_name || vendor?.name || user?.company_name || user?.full_name || "Vendor"
  const accountStatus = vendor?.status || user?.status || "pending"
  const profileComplete = Boolean(vendor?.profile_complete)
  const documentsNeedAction = documentCounts.missingRequired.length + documentCounts.rejected.length

  return (
    <div className="vendor-mobile-dashboard">
      <section className="vendor-mobile-shell-card">
        <main className="vendor-mobile-dashboard-body">
          <div className="vendor-mobile-hero">
            <div>
              <h1>{displayName}</h1>
              <p>{t("vendor.dashboard.mobile_summary", "Account status and task summary.")}</p>
            </div>
            <span className={`vendor-mobile-status-pill ${accountStatus}`}>
              <DashboardIcon name={accountStatus === "approved" ? "check" : "clock"} />
              {formatStatus(accountStatus, t)}
            </span>
          </div>

          {error ? (
            <div className="vendor-mobile-alert danger">{error}</div>
          ) : null}

          {loading ? (
            <div className="vendor-mobile-card vendor-mobile-loading">{t("vendor.dashboard.loading", "Loading dashboard...")}</div>
          ) : (
            <>
              <div className={`vendor-mobile-priority-container ${nextAction.tone}`}>
                <div className="vendor-mobile-priority-header-row">
                  <span className="vendor-mobile-priority-icon">
                    <DashboardIcon name={nextAction.icon} />
                  </span>
                  <div className="vendor-mobile-priority-titles">
                    <small>{t("vendor.dashboard.priority_task", "Priority Task")}</small>
                    <strong>{nextAction.title}</strong>
                  </div>
                </div>

                <p className="vendor-mobile-priority-desc">
                  {nextAction.description}
                </p>

                <button
                  type="button"
                  className="vendor-mobile-priority-action-btn"
                  onClick={() => onNavigate(nextAction.path)}
                >
                  {nextAction.label}
                </button>
              </div>

              <section className="vendor-mobile-card vendor-mobile-completion">
                <div className="vendor-mobile-card-title">
                  <h2>{t("vendor.dashboard.completion_status", "Completion Status")}</h2>
                  <button type="button" onClick={() => onNavigate("/vendor/profile")}>
                    {t("vendor.dashboard.manage", "Manage")}
                  </button>
                </div>

                <div className="vendor-mobile-check-row">
                  <span className={profileComplete ? "success" : "warning"}>
                    <DashboardIcon name={profileComplete ? "check" : "clock"} />
                  </span>
                  <strong>{t("vendor.dashboard.profile_services", "Profile & Services")}</strong>
                  <em>{profileComplete ? t("vendor.status.complete", "Complete") : t("vendor.dashboard.needs_action", "Needs Action")}</em>
                </div>

                <div className="vendor-mobile-check-row">
                  <span className={documentsNeedAction ? "warning" : "success"}>
                    <DashboardIcon name={documentsNeedAction ? "alert" : "check"} />
                  </span>
                  <strong>{t("vendor.dashboard.required_documents", "Required Documents")}</strong>
                  <em className={documentsNeedAction ? "warning" : ""}>
                    {documentsNeedAction
                      ? t("vendor.dashboard.needs_action_count", "{count} need action", { count: documentsNeedAction })
                      : t("vendor.status.complete", "Complete")}
                  </em>
                </div>
              </section>
            </>
          )}
        </main>
      </section>
    </div>
  )
}

export default function VendorDashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = usePreferences()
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

  const documentCounts = useMemo(() => getDocumentCounts(vendor), [vendor])
  const latestEvaluation = vendor?.latest_evaluation
  const nextAction = useMemo(
    () => getNextAction(vendor, performanceResult, t),
    [performanceResult, t, vendor]
  )
  const performanceCategory =
    performanceResult?.performance_category ||
    performanceResult?.ml_prediction_category ||
    latestEvaluation?.status
  const vendorReadinessBlockers = [
    !vendor ? t("vendor.dashboard.blocker_profile_missing", "vendor profile missing") : "",
    vendor && !vendor.profile_complete ? t("vendor.dashboard.blocker_profile_incomplete", "profile incomplete") : "",
    documentCounts.missingRequired.length ? t("vendor.dashboard.blocker_required_missing", "{count} required document(s) missing", { count: documentCounts.missingRequired.length }) : "",
    documentCounts.rejected.length ? t("vendor.dashboard.blocker_rejected_documents", "{count} rejected document(s) need replacement", { count: documentCounts.rejected.length }) : "",
    vendor && !vendor.documents_approved ? t("vendor.dashboard.blocker_documents_unverified", "documents not fully verified") : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : vendor?.status || user?.status || "pending",
    },
    visibleActions: [
      nextAction?.label,
      t("vendor.dashboard.manage_profile", "Manage Profile"),
      documentCounts.missingRequired.length || documentCounts.rejected.length ? t("vendor.dashboard.upload_or_replace_documents", "Upload or replace documents") : "",
      performanceCategory ? t("vendor.dashboard.view_feedback", "View Feedback") : "",
    ].filter(Boolean),
    summaryCards: [
      { label: t("vendor.dashboard.vendor_status", "Vendor Status"), value: vendor?.status || user?.status || "pending" },
      { label: t("vendor.dashboard.required_documents", "Required Documents"), value: `${documentCounts.requiredUploaded}/${documentCounts.requiredTotal}` },
      { label: t("vendor.dashboard.rejected_documents", "Rejected Documents"), value: documentCounts.rejected.length },
      { label: t("vendor.dashboard.latest_evaluation", "Latest Evaluation"), value: performanceCategory || "pending" },
    ],
    pageData: {
      vendorStatus: vendor?.status || user?.status || "pending",
      vendorNextAction: nextAction?.title || "",
      missingRequiredDocuments: documentCounts.missingRequired,
      rejectedDocuments: documentCounts.rejected.map((document) => document.document_type),
      pendingDocuments: documentCounts.pending.length,
      requiredDocumentsUploaded: `${documentCounts.requiredUploaded}/${documentCounts.requiredTotal}`,
      documentsApproved: Boolean(vendor?.documents_approved),
      readyForEvaluation: Boolean(vendor?.ready_for_evaluation),
      readinessBlockers: vendorReadinessBlockers,
      nextRecommendedStep: nextAction?.description || vendorReadinessBlockers[0] || t("vendor.dashboard.review_dashboard", "Review vendor dashboard"),
    },
  })

  return (
    <PortalLayout
      brand={t("vendor.dashboard.workspace", "Vendor Workspace")}
      accountLabel={vendor?.company_name || user?.company_name || "Vendor"}
      menu={getVendorMenu(t)}
      mobileTitle={t("vendor.dashboard.home", "Home")}
      mobileSubtitle={vendor?.company_name || user?.company_name || "Vendor"}
    >
      <VendorMobileDashboard
        vendor={vendor}
        user={user}
        loading={loading}
        error={error}
        nextAction={nextAction}
        documentCounts={documentCounts}
        onNavigate={navigate}
      />

      {/* Backup Mode Banner — shown when procurement has placed the vendor
          on the backup list. The vendor still has full workspace access so
          they can keep their profile current, but jobs and operational
          actions are paused until they are activated as a primary vendor. */}
      {vendor?.selection_status === "consider_with_caution" ? (
        <div className="vendor-dashboard-desktop mb-6 overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-amber-100/40 p-5 shadow-sm dark:border-amber-300/40 dark:from-amber-950/30 dark:to-amber-900/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/20 dark:text-amber-200">
                <DashboardIcon name="layers" className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                  {t("vendor.dashboard.backup_status", "Backup Vendor")}
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                  {t("vendor.dashboard.backup_title", "Currently on Standby")}
                </p>
                <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {t(
                    "vendor.dashboard.backup_message",
                    "You are part of the procurement backup pool. Keep your profile and documents up to date — we will notify you when activated as a primary vendor.",
                  )}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-amber-200/60 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-400/20 dark:text-amber-100">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {t("vendor.dashboard.backup_chip", "On standby")}
            </span>
          </div>
        </div>
      ) : null}

      <div className="vendor-dashboard-desktop grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  {t("vendor.dashboard.portal", "Vendor Portal")}
                </p>
                <h1 className="mt-3 text-4xl font-semibold leading-tight text-slate-900 dark:text-white">
                  {t("vendor.dashboard.welcome_back", "Welcome back,")}
                  <br />
                  {vendor?.company_name || user?.company_name || user?.full_name || t("vendor.dashboard.vendor_partner", "Vendor Partner")}!
                </h1>
                <p className="mt-4 max-w-xl text-lg text-slate-500 dark:text-slate-400">
                  {t("vendor.dashboard.overview_desc", "Here is an overview of your vendor account, document submission progress, and recent evaluation readiness.")}
                </p>
              </div>

              <div className="rounded-[28px] border border-emerald-100 bg-emerald-50 px-6 py-5 text-center dark:border-emerald-300/70 dark:bg-transparent">
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
                  {t("vendor.dashboard.account", "Account")}
                </p>
                <p className="mt-1 text-2xl font-semibold text-emerald-700">{formatStatus(vendor?.status || user?.status, t)}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <MetricCard
              title={t("vendor.dashboard.documents_submitted", "Documents Submitted")}
              value={`${documentCounts.requiredUploaded} / ${documentCounts.requiredTotal}`}
              badge={documentCounts.pending.length ? t("common.pending_review", "Pending Review") : t("vendor.dashboard.current", "Current")}
              accent="bg-teal-50 text-teal-600"
            />
            <MetricCard
              title={t("vendor.dashboard.compliance_status", "Compliance Status")}
              value={vendor?.documents_approved ? t("vendor.status.ready", "Ready") : t("vendor.dashboard.review", "Review")}
              badge={vendor?.documents_approved ? t("vendor.status.verified", "Verified") : t("status.in_progress", "In Progress")}
              accent="bg-lime-50 text-lime-600"
            />
            <MetricCard
              title={t("vendor.dashboard.latest_evaluation", "Latest Evaluation")}
              value={performanceCategory || "-"}
              badge={performanceCategory ? t("status.available", "Available") : t("vendor.status.pending", "Pending")}
              accent="bg-blue-50 text-blue-600"
            />
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">{t("vendor.dashboard.account_snapshot", "Account Snapshot")}</p>
            <div className="mt-5 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>{t("vendor.dashboard.company_name", "Company Name")}</span>
                <span className="font-medium text-slate-900 dark:text-white">{vendor?.company_name || user?.company_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>{t("common.username", "Username")}</span>
                <span className="font-medium text-slate-900 dark:text-white">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>{t("vendor.dashboard.site_coverage", "Site Coverage")}</span>
                <span className="font-medium capitalize text-slate-900 dark:text-white">{user?.site || "-"}</span>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">{t("vendor.dashboard.next_step", "Next Step")}</p>
            <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
              <p className="font-semibold text-slate-900 dark:text-white">{nextAction.title}</p>
              <p className="mt-2 leading-6">{nextAction.description}</p>
              <button
                type="button"
                onClick={() => navigate(nextAction.path)}
                className="mt-4 inline-flex h-10 items-center justify-center rounded-2xl bg-teal-700 px-4 text-sm font-semibold text-white"
              >
                {nextAction.label}
              </button>
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  )
}

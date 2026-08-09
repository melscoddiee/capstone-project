import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import PendingWorkspaceLayout from "../../components/layout/PendingWorkspaceLayout"
import DashboardIcon from "../../components/layout/DashboardIcon"
import MobileAdminReviewNote from "../../components/driver/MobileAdminReviewNote"
import PendingCompetencyScheduleCard from "../../components/driver/PendingCompetencyScheduleCard"
import ApprovalRedirectScreen from "../../components/ui/ApprovalRedirectScreen"
import ConfirmDialog from "../../components/ui/ConfirmDialog"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useAuth } from "../../hooks/useAuth"
import { supabase } from "../../lib/supabase"
import { useApprovalStatusWatch } from "../../hooks/useApprovalStatusWatch"
import { useDriverCompetency } from "../../hooks/useDriverCompetency"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { getMyVendorProfile } from "../../lib/vendorsApi"
import { getPendingCompetencyStage } from "../../lib/driverCompetency"
import {
  LOW_EGRESS_MODE_ENABLED,
  LOW_EGRESS_NOTICE,
} from "../../lib/egressMode"
import {
  APPROVAL_STATUS,
  formatSiteLabel,
  getApprovedRoute,
  getEffectiveRole,
  getRoleLabel,
} from "../../utils/authFlow"
import { getPendingProgress } from "../../utils/pendingAccess"

function formatDateLabel(value, language) {
  if (!value) return "-"

  try {
    return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  } catch {
    return "-"
  }
}

function formatStatusLabel(status, blocked, t) {
  if (blocked) return t("status.blocked", "Blocked")
  if (!status) return APPROVAL_STATUS.DRAFT
  return t(`status.${status}`, String(status).replace(/_/g, " "))
}

function statusTone(status, blocked) {
  if (blocked) {
    return "bg-amber-100 text-amber-700"
  }

  if (status === APPROVAL_STATUS.APPROVED) {
    return "bg-emerald-100 text-emerald-700"
  }

  if (status === APPROVAL_STATUS.SUBMITTED) {
    return "bg-sky-100 text-sky-700"
  }

  if (status === APPROVAL_STATUS.SEND_BACK) {
    return "bg-amber-100 text-amber-800"
  }

  if (status === "on_hold") {
    return "bg-violet-100 text-violet-700"
  }

  if (status === "rejected") {
    return "bg-rose-100 text-rose-700"
  }

  return "bg-slate-100 text-slate-700"
}

function buildReviewNotice(status, note, t) {
  if (status === APPROVAL_STATUS.SEND_BACK) {
    return {
      tone: "amber",
      title: t("waiting.revision_title", "Admin sent your account back for revision"),
      description: note || t("waiting.revision_desc", "Please update the requested data, then resubmit your onboarding package."),
    }
  }

  if (status === APPROVAL_STATUS.ON_HOLD) {
    return {
      tone: "violet",
      title: t("waiting.hold_title", "Your account is currently on hold"),
      description: note || t("waiting.hold_desc", "Admin has paused the review temporarily and will contact you through the latest note."),
    }
  }

  if (status === APPROVAL_STATUS.REJECTED) {
    return {
      tone: "rose",
      title: t("waiting.rejected_title", "Your account request was rejected"),
      description: note || t("waiting.rejected_desc", "Please review the admin message carefully before continuing."),
    }
  }

  return null
}

function buildTimeline(progress, t) {
  const status = progress.status
  const profileComplete = progress.profileComplete
  const documentsComplete = progress.documentsComplete
  const submitted = status === APPROVAL_STATUS.SUBMITTED
  const approved = status === APPROVAL_STATUS.APPROVED
  const isVendor = progress.role === "vendor"
  const profilePath = isVendor ? "/vendor/setup" : "/onboarding"
  const documentsPath = isVendor ? "/vendor/setup?section=documents" : "/onboarding"
  const waitingAdmin = [
    APPROVAL_STATUS.SUBMITTED,
    APPROVAL_STATUS.SEND_BACK,
    APPROVAL_STATUS.ON_HOLD,
    APPROVAL_STATUS.REJECTED,
  ].includes(status)

  return [
    {
      key: "account",
      stepLabel: t("waiting.step", "Step {number}", { number: 1 }),
      title: t("waiting.account_ready", "Account ready"),
      description: t("waiting.registration_completed", "Registration completed."),
      state: "done",
      ctaLabel: t("waiting.current_page", "Current page"),
      ctaPath: "/waiting-approval",
      disabled: true,
      icon: "dashboard",
    },
    {
      key: "profile",
      stepLabel: t("waiting.step", "Step {number}", { number: 2 }),
      title: t("waiting.complete_profile", "Complete profile"),
      description: isVendor ? t("waiting.vendor_profile_desc", "Qualification identity and company data.") : t("waiting.driver_profile_desc", "Identity and address."),
      state: profileComplete ? "done" : "current",
      ctaLabel: t("common.profile", "Profile"),
      ctaPath: profilePath,
      icon: "user",
    },
    {
      key: "documents",
      stepLabel: t("waiting.step", "Step {number}", { number: 3 }),
      title: t("waiting.upload_documents", "Upload documents"),
      description: isVendor
        ? t("waiting.vendor_docs_desc", "Qualification files, capability files, and supporting offer documents.")
        : t("waiting.driver_docs_desc", "KTP, SIM, and driver photo."),
      state: documentsComplete
        ? "done"
        : profileComplete
          ? "current"
          : "upcoming",
      ctaLabel: t("common.upload", "Upload"),
      ctaPath: documentsPath,
      icon: "file",
    },
    {
      key: "submit",
      stepLabel: t("waiting.step", "Step {number}", { number: 4 }),
      title: t("common.submit", "Submit"),
      description: documentsComplete ? t("waiting.submit_desc", "Send qualification package to review.") : t("waiting.unlock_desc", "Unlocks after all requirements."),
      state: submitted || approved
        ? "done"
        : documentsComplete
          ? "current"
          : "upcoming",
      ctaLabel: documentsComplete ? t("common.submit", "Submit") : t("waiting.complete_first", "Complete first"),
      ctaPath: profilePath,
      icon: "clipboard",
    },
    {
      key: "review",
      stepLabel: t("waiting.step", "Step {number}", { number: 5 }),
      title: progress.siteBlocked ? t("waiting.scope_check", "Scope check") : t("waiting.qualification_review", "Qualification review"),
      description: progress.siteBlocked ? t("waiting.outside_scope", "Outside active scope.") : t("waiting.review_desc", "Waiting verification and selection readiness check."),
      state: progress.siteBlocked
        ? "blocked"
        : approved
          ? "done"
          : waitingAdmin
            ? "current"
            : "upcoming",
      ctaLabel: progress.siteBlocked ? t("common.profile", "Profile") : t("common.check", "Check"),
      ctaPath: profilePath,
      icon: progress.siteBlocked ? "alert" : "shield",
    },
    {
      key: "access",
      stepLabel: t("waiting.step", "Step {number}", { number: 6 }),
      title: t("waiting.completed", "Completed"),
      description: approved ? t("waiting.unlocked", "Qualified and workspace unlocked.") : t("waiting.after_approval", "Available after approval."),
      state: approved ? "done" : "upcoming",
      ctaLabel: approved ? t("waiting.go_workspace", "Go to workspace") : t("waiting.wait_approval", "Wait approval"),
      ctaPath: approved ? getApprovedRoute({ role: progress.role }) : "/waiting-approval",
      disabled: !approved,
      icon: "home",
    },
  ]
}

function TimelineStepCard({ item, isLast, onNavigate }) {
  const { t } = usePreferences()
  const palette = {
    done: {
      dot: "border-emerald-400 bg-white text-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.08)]",
      chip: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
      card: "border-2 border-emerald-300 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.06)]",
      line: "bg-emerald-200",
      iconWrap: "bg-slate-50 text-slate-600",
      button: "bg-slate-900 text-white hover:bg-slate-800",
      badge: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100",
    },
    current: {
      dot: "border-sky-400 bg-white text-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.08)]",
      chip: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
      card: "border-2 border-sky-300 bg-white shadow-[0_22px_55px_rgba(59,130,246,0.12)]",
      line: "bg-sky-200",
      iconWrap: "bg-slate-50 text-slate-600",
      button: "bg-slate-900 text-white hover:bg-slate-800",
      badge: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
    },
    blocked: {
      dot: "border-sky-300 bg-white text-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.08)]",
      chip: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
      card: "border-2 border-sky-200 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.05)]",
      line: "bg-sky-200",
      iconWrap: "bg-slate-50 text-slate-600",
      button: "bg-slate-900 text-white hover:bg-slate-800",
      badge: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
    },
    upcoming: {
      dot: "border-sky-300 bg-white text-slate-500",
      chip: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
      card: "border-2 border-sky-200 bg-white shadow-[0_14px_35px_rgba(15,23,42,0.04)]",
      line: "bg-sky-200",
      iconWrap: "bg-slate-50 text-slate-500",
      button: "border border-sky-200 bg-sky-50 text-sky-600 hover:bg-sky-100",
      badge: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200",
    },
  }[item.state]

  return (
    <div className="group relative h-full w-full lg:w-[19rem] lg:min-w-[19rem] xl:w-[20rem] xl:min-w-[20rem] 2xl:w-[18rem] 2xl:min-w-[18rem]">
      {!isLast ? (
        <>
          <span className={`absolute bottom-[-1rem] left-6 top-[calc(100%+0.25rem)] w-px 2xl:hidden ${palette.line}`} />
          <span className={`absolute left-[calc(50%+2.4rem)] right-[-0.8rem] top-7 hidden h-px lg:block ${palette.line}`} />
        </>
      ) : null}

      <div className="mb-4 flex items-center gap-3">
        <span className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl border-2 transition-transform duration-300 group-hover:scale-[1.04] ${palette.dot}`}>
          {item.state === "done" ? (
            <DashboardIcon name="check" className="h-5 w-5 text-emerald-600" />
          ) : item.state === "current" ? (
            <DashboardIcon name="clock" className="h-5 w-5 text-sky-600" />
          ) : item.state === "blocked" ? (
            <DashboardIcon name="alert" className="h-5 w-5 text-sky-600" />
          ) : (
            <DashboardIcon name="chevronRight" className="h-5 w-5 text-sky-500" />
          )}
        </span>
        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${palette.chip}`}>
          {item.stepLabel}
        </span>
      </div>

      <div className={`relative flex h-full min-h-[240px] flex-col overflow-hidden rounded-[30px] p-6 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:shadow-[0_26px_60px_rgba(15,23,42,0.10)] ${palette.card}`}>
        <div className="flex items-start justify-between gap-3">
          <div className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-300 group-hover:scale-105 ${palette.iconWrap}`}>
            {item.state === "done" ? (
              <DashboardIcon name="check" className="h-5 w-5" />
            ) : item.state === "current" ? (
              <DashboardIcon name="clock" className="h-5 w-5" />
            ) : item.state === "blocked" ? (
              <DashboardIcon name="alert" className="h-5 w-5" />
            ) : (
              <DashboardIcon name={item.icon} className="h-5 w-5" />
            )}
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${palette.badge}`}
          >
            {item.state === "done" ? t("status.done", "Done") : item.state === "blocked" ? t("common.review", "Review") : t("common.open", "Open")}
          </span>
        </div>
        <div className="mt-5 min-h-[96px]">
          <p className="pr-2 text-[clamp(1.55rem,1.8vw,2rem)] font-semibold leading-[1.12] text-slate-900">
            {item.title}
          </p>
          <p className="mt-2 text-[clamp(0.92rem,0.95vw,1rem)] leading-6 text-slate-500">
            {item.description}
          </p>
        </div>

        <div className="mt-auto pt-6">
          <button
            type="button"
            onClick={() => onNavigate(item.ctaPath)}
            disabled={item.disabled}
            className={`inline-flex min-h-11 w-full items-center justify-center rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-300 ${
              item.disabled
                ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                : `${palette.button} group-hover:shadow-lg`
            }`}
          >
            {item.ctaLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function MobileWaitingApprovalChecklist({ user, progress, competency }) {
  const { t } = usePreferences()
  const hasSubmitted = user?.status === APPROVAL_STATUS.SUBMITTED
  const hasCoreData =
    progress.totalFieldCount > 0 &&
    progress.completedFieldCount >= Math.ceil(progress.totalFieldCount * 0.6)
  const hasDocuments = progress.completedDocumentCount > 0 || progress.documentsComplete
  const { passedTest, scheduledTest } = getPendingCompetencyStage(competency)
  const items = [
    {
      title: t("driver.onboarding.account_created", "Account Created"),
      subtitle: user?.email || t("driver.onboarding.account_ready", "Account ready"),
      state: "done",
      icon: "check",
    },
    {
      title: t("driver.onboarding.personal_vehicle", "Personal Data"),
      subtitle: t(
        "driver.onboarding.personal_vehicle_desc",
        "Provide your identity and address."
      ),
      state: hasSubmitted || hasCoreData ? "done" : "active",
      icon: hasSubmitted || hasCoreData ? "check" : "",
    },
    {
      title: t("driver.onboarding.document_upload", "Document Upload"),
      subtitle: t("driver.onboarding.document_upload_desc", "Upload KTP, SIM, and driver photo."),
      state: hasDocuments || hasSubmitted ? "done" : hasCoreData ? "active" : "pending",
      icon: hasDocuments || hasSubmitted ? "check" : "",
    },
    {
      title: t("driver.onboarding.competency_test", "Competency Test"),
      subtitle: passedTest
        ? t("driver.onboarding.competency_passed", "Competency test completed successfully.")
        : scheduledTest
          ? t("driver.onboarding.competency_scheduled", "Check and attend the scheduled test above.")
          : t("driver.onboarding.competency_waiting", "Admin will schedule this after SIM verification."),
      state: passedTest ? "done" : scheduledTest ? "active" : "locked",
      icon: passedTest ? "check" : scheduledTest ? "calendar" : "lock",
    },
    {
      title: t("driver.onboarding.admin_verification", "Admin Verification"),
      subtitle: t(
        "driver.onboarding.admin_verification_desc",
        "Wait for our team to verify your application."
      ),
      state: hasSubmitted && passedTest ? "active" : "locked",
      icon: hasSubmitted && passedTest ? "clock" : "lock",
    },
  ]

  return (
    <section className="driver-mobile-onboarding-checklist">
      <p className="driver-mobile-section-title">
        {t("driver.onboarding.progress_checklist", "Progress Checklist")}
      </p>
      <div className="driver-mobile-checklist-card">
        {items.map((item) => (
          <div key={item.title} className={`driver-mobile-onboarding-checkitem ${item.state}`}>
            <span>{item.icon ? <DashboardIcon name={item.icon} /> : null}</span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function MobileWaitingApprovalDashboard({ user, progress, competency, onContinue, onLogout }) {
  const { t } = usePreferences()
  const isSubmitted = user?.status === APPROVAL_STATUS.SUBMITTED
  const isRevision =
    user?.status === APPROVAL_STATUS.SEND_BACK ||
    user?.status === APPROVAL_STATUS.REJECTED
  const title = isSubmitted
    ? t("driver.onboarding.application_submitted", "Application Submitted")
    : isRevision
      ? t("driver.onboarding.revision_needed", "Revision Needed")
      : t("driver.onboarding.registration_draft", "Registration Draft")
  const description = isSubmitted
    ? t(
        "driver.onboarding.waiting_admin_desc",
        "Your application is waiting for admin verification."
      )
    : isRevision
      ? t(
          "driver.onboarding.revision_desc",
          "Review the admin note, update your data, then submit again."
        )
      : t(
          "driver.onboarding.registration_draft_desc",
          "Complete your data to join EcoBali as a driver."
        )
  const buttonLabel = isSubmitted
    ? t("driver.onboarding.waiting_verification", "Waiting Verification")
    : isRevision
      ? t("driver.onboarding.fix_registration", "Fix Registration")
      : t("driver.onboarding.continue_registration", "Continue Registration")

  return (
    <div className="driver-mobile-onboarding-home">
      <div className="driver-mobile-onboarding-workspace-header">
        <div className="driver-mobile-workspace-brand">
          <strong>{t("driver.workspace", "Driver Workspace")}</strong>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label={t("workspace.logout", "Logout")}
          title={t("workspace.logout", "Logout")}
          className="driver-mobile-workspace-logout"
        >
          <DashboardIcon name="logout" />
        </button>
      </div>

      <section className="driver-mobile-onboarding-status-card">
        <p>{t("driver.onboarding.status_label", "Onboarding Status")}</p>
        <h1>{title}</h1>
        <span>{description}</span>
        <button type="button" onClick={onContinue} disabled={isSubmitted}>
          {buttonLabel}
          {!isSubmitted ? <DashboardIcon name="arrowRight" className="w-5 h-5" /> : null}
        </button>
      </section>

      <MobileAdminReviewNote
        status={progress.status || user?.status}
        note={progress.reviewNote || user?.review_note}
      />

      <PendingCompetencyScheduleCard competency={competency} compact />

      <MobileWaitingApprovalChecklist user={user} progress={progress} competency={competency} />
    </div>
  )
}

function MobileVendorWaitingDashboard({ user, progress, onContinue, onLogout }) {
  const { t } = usePreferences()
  const currentStatus = progress.status || user?.status
  const isSubmitted = currentStatus === APPROVAL_STATUS.SUBMITTED
  const isRevision = currentStatus === APPROVAL_STATUS.SEND_BACK
  const isOnHold = currentStatus === APPROVAL_STATUS.ON_HOLD
  const isRejected = currentStatus === APPROVAL_STATUS.REJECTED
  const isReadyForReview = progress.profileComplete && progress.documentsComplete
  const title = isSubmitted
    ? t("vendor.pending.title_submitted", "Vendor review in progress")
    : isRevision
      ? t("vendor.pending.title_revision", "Revision needed")
      : isOnHold
        ? t("waiting.hold_title", "Your account is currently on hold")
        : isRejected
          ? t("waiting.rejected_title", "Your account request was rejected")
      : t("vendor.pending.title_default", "Complete vendor access")
  const description = isSubmitted
    ? t("vendor.pending.desc_submitted", "The admin team is reviewing your company data, documents, and operational readiness.")
    : isRevision
      ? t("vendor.pending.desc_revision", "Open your vendor profile, fix the admin notes, then resubmit for review.")
      : isOnHold
        ? t("waiting.hold_desc", "Admin has paused the review. Your data remains read-only until procurement resumes it.")
        : isRejected
          ? t("waiting.rejected_desc", "This decision is final unless procurement explicitly reopens the vendor for revision.")
      : t("vendor.pending.desc_default", "Complete your company profile and documents so the vendor workspace can be verified.")
  const buttonLabel = isSubmitted
    ? t("vendor.pending.btn_submitted", "Under review")
    : isRevision
      ? t("vendor.pending.btn_revision", "Fix profile")
      : isOnHold
        ? t("vendor.pending.btn_hold", "Review paused")
        : isRejected
          ? t("vendor.pending.btn_rejected", "Disqualified")
      : isReadyForReview
        ? t("vendor.pending.btn_check", "Review vendor profile")
        : t("vendor.pending.btn_complete", "Complete profile")
  const items = [
    {
      title: t("vendor.pending.item_account_title", "Vendor account created"),
      subtitle: user?.email || t("vendor.pending.item_account_sub", "Account ready to use"),
      state: "done",
      icon: "check",
    },
    {
      title: t("vendor.pending.item_company_title", "Company info"),
      subtitle: t("vendor.pending.item_company_sub", "Legal data, contacts, and service coverage."),
      state: progress.profileComplete ? "done" : "active",
      icon: progress.profileComplete ? "check" : "",
    },
    {
      title: t("vendor.pending.item_docs_title", "Supporting documents"),
      subtitle: t("vendor.pending.item_docs_sub", "Upload the required documents for the selection process."),
      state: progress.documentsComplete ? "done" : progress.profileComplete ? "active" : "pending",
      icon: progress.documentsComplete ? "check" : "",
    },
    {
      title: t("vendor.pending.item_review_title", "Admin review"),
      subtitle: t("vendor.pending.item_review_sub", "Workspace access opens once approved."),
      state: isSubmitted || isOnHold ? "active" : "locked",
      icon: isSubmitted || isOnHold ? "clock" : "lock",
    },
  ]

  return (
    <div className="vendor-mobile-pending-home">
      <div className="driver-mobile-onboarding-workspace-header">
        <div className="driver-mobile-workspace-brand">
          <strong>{t("vendor.pending.workspace", "Vendor Workspace")}</strong>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label={t("workspace.logout", "Logout")}
          title={t("workspace.logout", "Logout")}
          className="driver-mobile-workspace-logout"
        >
          <DashboardIcon name="logout" />
        </button>
      </div>

      <section className="vendor-mobile-pending-status-card">
        <p>{t("vendor.pending.section", "VENDOR WORKSPACE")}</p>
        <h1>{title}</h1>
        <span>{description}</span>
        <button type="button" onClick={onContinue} disabled={isSubmitted || isOnHold || isRejected}>
          {buttonLabel}
          {!isSubmitted && !isOnHold && !isRejected ? <DashboardIcon name="arrowRight" className="h-5 w-5" /> : null}
        </button>
      </section>

      {progress.reviewNote ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
          <DashboardIcon name="info" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
          <div>
            <p className="text-sm font-semibold">
              {t("vendor.pending.review_note_title", "Reviewer note")}
            </p>
            <p className="mt-1 text-sm leading-6">{progress.reviewNote}</p>
          </div>
        </div>
      ) : null}

      <section className="vendor-mobile-pending-checklist">
        <p className="vendor-mobile-pending-section-title">{t("vendor.pending.progress_setup", "PROGRESS SETUP")}</p>
        <div className="vendor-mobile-pending-checklist-card">
          {items.map((item) => (
            <div key={item.title} className={`vendor-mobile-pending-checkitem ${item.state}`}>
              <span>{item.icon ? <DashboardIcon name={item.icon} /> : null}</span>
              <div>
                <strong>{item.title}</strong>
                <p>{item.subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

export default function WaitingApproval() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, refreshUser } = useAuth()
  const { t, language } = usePreferences()

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }
  const [dismissedVerificationKey, setDismissedVerificationKey] = useState("")
  const [vendorPendingProgress, setVendorPendingProgress] = useState(null)
  const progress = useMemo(
    () => vendorPendingProgress || getPendingProgress(user),
    [user, vendorPendingProgress]
  )
  const roleLabel = t(`role.${progress.role}`, getRoleLabel(progress.role))
  const siteLabel = formatSiteLabel(user?.site)
  const timeline = useMemo(() => buildTimeline(progress, t), [progress, t])
  const isApproved = user?.status === APPROVAL_STATUS.APPROVED
  const effectiveReviewStatus =
    progress.status === "revision_requested"
      ? APPROVAL_STATUS.SEND_BACK
      : progress.status || user?.status
  const hasReviewOutcome = [
    APPROVAL_STATUS.SEND_BACK,
    APPROVAL_STATUS.ON_HOLD,
    APPROVAL_STATUS.REJECTED,
  ].includes(effectiveReviewStatus)
  const showVerificationAnnouncement =
    !hasReviewOutcome &&
    (
      effectiveReviewStatus === APPROVAL_STATUS.SUBMITTED ||
      Boolean(location.state?.showVerificationNotice)
    )
  const verificationDialogKey = `${Boolean(location.state?.showVerificationNotice)}:${user?.status || ""}`
  const verificationDialogOpen =
    verificationDialogKey !== dismissedVerificationKey && showVerificationAnnouncement
  const completedSteps = useMemo(
    () => timeline.filter((item) => item.state === "done").length,
    [timeline]
  )
  const currentStep = useMemo(
    () => timeline.find((item) => item.state === "current" || item.state === "blocked") || timeline[timeline.length - 1],
    [timeline]
  )
  const reviewNotice = useMemo(
    () => buildReviewNotice(
      effectiveReviewStatus,
      progress.reviewNote || user?.review_note,
      t
    ),
    [effectiveReviewStatus, progress.reviewNote, t, user?.review_note]
  )
  const effectiveRole = getEffectiveRole(user)
  const isDriverWaitingWorkspace = progress.role === "driver" || effectiveRole === "driver"
  const isVendorWaitingWorkspace = progress.role === "vendor" || effectiveRole === "vendor"
  const hasMobileWaitingWorkspace = isDriverWaitingWorkspace || isVendorWaitingWorkspace
  const { competency } = useDriverCompetency({
    enabled: Boolean(user?.id) && isDriverWaitingWorkspace && !isApproved,
  })
  const waitingApprovalSnapshot = useMemo(() => {
    const statusLabel = formatStatusLabel(progress.status, progress.siteBlocked, t)
    const nextRecommendedStep = progress.siteBlocked
      ? t("waiting.next_check_scope", "Open the pending profile to check the site scope and confirm the account is within the supported implementation area.")
      : progress.status === APPROVAL_STATUS.SEND_BACK
        ? t("waiting.next_revision", "Open the flagged profile or document step, revise the data, then resubmit it to admin.")
        : progress.status === APPROVAL_STATUS.ON_HOLD
          ? t("waiting.next_hold", "Wait for further information from admin and check the latest notice on this page.")
          : progress.status === APPROVAL_STATUS.REJECTED
            ? t("waiting.next_rejected", "Read the review note carefully and continue only if admin requests a new submission.")
            : progress.status === APPROVAL_STATUS.SUBMITTED
              ? t("waiting.next_submitted", "Wait for admin verification while monitoring the active status and timeline step.")
              : currentStep?.ctaPath === "/waiting-approval"
                ? t("waiting.next_complete", "Complete the remaining onboarding steps so the account can enter review.")
                : t("waiting.next_open_step", "Open {step} and complete the remaining requirements.", { step: currentStep?.title || t("waiting.active_step", "the active step") })

    return {
      pageTitle: t("waiting.page_title", "Waiting Approval"),
      visibleActions: [
        currentStep?.ctaLabel,
        ...timeline
          .filter((item) => !item.disabled)
          .slice(0, 3)
          .map((item) => item.ctaLabel),
      ].filter(Boolean),
      summaryCards: [
        { label: t("common.status", "Status"), value: statusLabel },
        { label: t("common.role", "Role"), value: roleLabel },
        { label: t("waiting.progress", "Progress"), value: t("waiting.steps_complete", "{done}/{total} steps complete", { done: completedSteps, total: timeline.length }) },
        { label: t("waiting.current_focus", "Current focus"), value: currentStep?.title || "-" },
        { label: t("common.site", "Site"), value: siteLabel },
      ],
      pageState: {
        status: progress.siteBlocked ? "blocked" : progress.status || "draft",
      },
      pageData: {
        role: progress.role,
        site: siteLabel,
        currentTimelineStep: currentStep?.title || "",
        currentTimelineAction: currentStep?.ctaLabel || "",
        profileComplete: progress.profileComplete ? "yes" : "no",
        documentsComplete: progress.documentsComplete ? "yes" : "no",
        reviewNotice: reviewNotice?.title || "",
        nextRecommendedStep,
      },
    }
  }, [
    completedSteps,
    currentStep?.ctaLabel,
    currentStep?.ctaPath,
    currentStep?.title,
    progress.documentsComplete,
    progress.profileComplete,
    progress.role,
    progress.siteBlocked,
    progress.status,
    reviewNotice?.title,
    roleLabel,
    siteLabel,
    t,
    timeline,
  ])
  useRegisterPageSnapshot(waitingApprovalSnapshot)

  useEffect(() => {
    let active = true

    if (getEffectiveRole(user) !== "vendor" || isApproved) {
      window.queueMicrotask(() => {
        if (active) {
          setVendorPendingProgress(null)
        }
      })
      return () => {
        active = false
      }
    }

    const loadVendorProgress = async () => {
      try {
        const vendor = await getMyVendorProfile()
        if (!active) {
          return
        }

        setVendorPendingProgress({
          role: "vendor",
          status:
            vendor?.status === "revision_requested"
              ? APPROVAL_STATUS.SEND_BACK
              : vendor?.status || user?.status || APPROVAL_STATUS.DRAFT,
          siteBlocked: false,
          profileComplete: Boolean(vendor?.profile_complete),
          documentsComplete: Boolean(vendor?.required_documents_uploaded),
          reviewNote: vendor?.review_note || null,
        })
      } catch {
        if (active) {
          setVendorPendingProgress(null)
        }
      }
    }

    void loadVendorProgress()

    return () => {
      active = false
    }
  }, [isApproved, user])

  useEffect(() => {
    if (!isApproved) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      navigate(getApprovedRoute(user), { replace: true })
    }, 1400)

    return () => window.clearTimeout(timeoutId)
  }, [isApproved, navigate, user])

  // Realtime push replaces polling: the pending user is notified the moment
  // their own profile row changes (approval), with a safety-net fallback inside
  // the hook. See useApprovalStatusWatch.
  useApprovalStatusWatch({
    userId: user?.id,
    enabled: Boolean(user?.id) && !isApproved,
    onProfileChange: refreshUser,
  })

  function handleCloseVerificationDialog() {
    setDismissedVerificationKey(verificationDialogKey)
    if (location.state?.showVerificationNotice) {
      navigate(location.pathname, { replace: true, state: {} })
    }
  }

  if (isApproved) {
    return (
      <PendingWorkspaceLayout>
        <ApprovalRedirectScreen
          title={t("waiting.access_approved", "{role} access approved", { role: roleLabel })}
          message={t("waiting.redirect_message", "Your {process} has been verified. Redirecting you to the full {role} workspace now.", { process: progress.role === "vendor" ? t("waiting.vendor_registration", "vendor registration") : t("waiting.onboarding", "onboarding"), role: roleLabel.toLowerCase() })}
        />
      </PendingWorkspaceLayout>
    )
  }

  return (
    <PendingWorkspaceLayout>
      {isDriverWaitingWorkspace ? (
        <MobileWaitingApprovalDashboard
          user={user}
          progress={progress}
          competency={competency}
          onContinue={() => navigate("/onboarding")}
          onLogout={handleLogout}
        />
      ) : null}
      {isVendorWaitingWorkspace ? (
        <MobileVendorWaitingDashboard
          user={user}
          progress={progress}
          onContinue={() => navigate("/vendor/setup")}
          onLogout={handleLogout}
        />
      ) : null}

      <div className={`space-y-6 ${hasMobileWaitingWorkspace ? "pending-waiting-desktop-content" : ""}`}>
        {LOW_EGRESS_MODE_ENABLED ? (
          <NoticeBanner message={LOW_EGRESS_NOTICE} tone="info" />
        ) : null}

        {isDriverWaitingWorkspace ? (
          <PendingCompetencyScheduleCard competency={competency} />
        ) : null}

        {showVerificationAnnouncement ? (
          <section className="rounded-[28px] border border-sky-200 bg-sky-50 px-5 py-5 shadow-sm ring-1 ring-sky-100">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                <DashboardIcon name="info" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold text-sky-950">{t("waiting.verification_title", "Your account is under verification")}</p>
                <p className="mt-2 text-sm leading-6 text-sky-900/80">
                  {t("waiting.verification_desc", "Admin is reviewing your onboarding submission. Verification usually takes up to 2 working days, so please keep this dashboard available while waiting for the final approval.")}
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {reviewNotice ? (
          <section
            className={`rounded-[28px] px-5 py-5 shadow-sm ring-1 ${
              reviewNotice.tone === "rose"
                ? "border border-rose-200 bg-rose-50 ring-rose-100"
                : reviewNotice.tone === "violet"
                  ? "border border-violet-200 bg-violet-50 ring-violet-100"
                  : "border border-amber-200 bg-amber-50 ring-amber-100"
            }`}
          >
            <div className="flex items-start gap-4">
              <span
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  reviewNotice.tone === "rose"
                    ? "bg-rose-100 text-rose-700"
                    : reviewNotice.tone === "violet"
                      ? "bg-violet-100 text-violet-700"
                      : "bg-amber-100 text-amber-700"
                }`}
              >
                <DashboardIcon
                  name={reviewNotice.tone === "rose" ? "x" : "info"}
                  className="h-5 w-5"
                />
              </span>
              <div>
                <p
                  className={`text-lg font-semibold ${
                    reviewNotice.tone === "rose"
                      ? "text-rose-950"
                      : reviewNotice.tone === "violet"
                        ? "text-violet-950"
                        : "text-amber-950"
                  }`}
                >
                  {reviewNotice.title}
                </p>
                <p
                  className={`mt-2 text-sm leading-6 ${
                    reviewNotice.tone === "rose"
                      ? "text-rose-900/80"
                      : reviewNotice.tone === "violet"
                        ? "text-violet-900/80"
                        : "text-amber-900/80"
                  }`}
                >
                  {reviewNotice.description}
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {/* Vendor uses the simpler status-card + checklist view (styled for
            desktop in waiting-approval.css), so skip the desktop hero + stepper
            for vendors to avoid duplicating the same onboarding steps. Other
            roles (driver) keep this desktop design. */}
        {!isVendorWaitingWorkspace ? (
          <>
        <section className="overflow-hidden rounded-[32px] bg-[linear-gradient(135deg,#0f7b8a_0%,#0b5f73_100%)] px-6 py-7 text-white shadow-[0_22px_60px_rgba(15,118,135,0.24)] lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <span className="inline-flex rounded-full border border-white/10 bg-white/12 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-white/82 backdrop-blur">
                {t("waiting.pending_workspace", "Pending Workspace")}
              </span>
              <h1 className="mt-4 text-3xl font-semibold leading-tight lg:text-4xl">
                {t("waiting.onboarding_progress", "{role} onboarding progress", { role: roleLabel })}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80 lg:text-base">
                {t("waiting.onboarding_progress_desc", "Track your onboarding stage and move straight to the next action before this account enters the main workspace.")}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:min-w-[360px]">
              <div className="rounded-2xl border border-white/10 bg-white/10 px-4 py-4 backdrop-blur">
                <p className="text-xs uppercase tracking-[0.16em] text-white/65">{t("common.status", "Status")}</p>
                <span
                  className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] ${statusTone(
                    progress.status,
                    progress.siteBlocked
                  )}`}
                >
                  {formatStatusLabel(progress.status, progress.siteBlocked, t)}
                </span>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 px-4 py-4 backdrop-blur">
                <p className="text-xs uppercase tracking-[0.16em] text-white/65">{t("common.site", "Site")}</p>
                <p className="mt-3 text-sm font-semibold text-white">{siteLabel}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/10 px-4 py-4 backdrop-blur">
                <p className="text-xs uppercase tracking-[0.16em] text-white/65">{t("common.created", "Created")}</p>
                <p className="mt-3 text-sm font-semibold text-white">
                  {formatDateLabel(user?.created_at, language)}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">
                {t("waiting.your_step", "Your Step")}
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-900">
                {t("waiting.one_next_action", "One clear next action")}
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                {t("waiting.follow_flow", "Follow the onboarding flow and finish the current step.")}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:min-w-[360px]">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{t("waiting.progress", "Progress")}</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">
                  {t("waiting.steps_complete", "{done}/{total} steps complete", { done: completedSteps, total: timeline.length })}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{t("waiting.next_focus", "Next Focus")}</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">{currentStep?.title || "-"}</p>
              </div>
            </div>
          </div>

          <div className="mt-8">
            <div className="grid gap-5 md:grid-cols-2 lg:hidden">
              {timeline.map((item, index) => (
                <TimelineStepCard
                  key={item.key}
                  item={item}
                  isLast={index === timeline.length - 1}
                  onNavigate={(path) => navigate(path)}
                />
              ))}
            </div>

            <div className="hidden overflow-x-auto pb-4 lg:block">
              <div className="flex min-w-max gap-5 pr-2">
                {timeline.map((item, index) => (
                  <TimelineStepCard
                    key={item.key}
                    item={item}
                    isLast={index === timeline.length - 1}
                    onNavigate={(path) => navigate(path)}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={verificationDialogOpen}
        title={t("waiting.verification_title", "Your account is under verification")}
        message={t("waiting.dialog_message", "Your onboarding submission has been sent successfully. Admin verification usually takes up to 2 working days.")}
        confirmLabel={t("waiting.understood", "Understood")}
        cancelLabel={t("common.close", "Close")}
        onConfirm={handleCloseVerificationDialog}
        onClose={handleCloseVerificationDialog}
        tone="teal"
      />
    </PendingWorkspaceLayout>
  )
}

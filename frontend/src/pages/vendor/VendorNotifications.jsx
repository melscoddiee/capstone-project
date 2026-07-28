import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentDefinition,
} from "../../lib/vendorDocuments"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { getVendorMenu } from "./vendorNavigation"

const READ_KEY = "vendor_notification_read_ids"

function formatDate(value, t) {
  if (!value) {
    return t("vendor.notif.now", "Now")
  }

  return new Date(value).toLocaleString("id-ID")
}

function loadReadIds() {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY) || "[]")
  } catch {
    return []
  }
}

function saveReadIds(ids) {
  localStorage.setItem(READ_KEY, JSON.stringify(ids))
}

function buildDocumentPath(documentType) {
  const suffix = documentType ? `&document=${encodeURIComponent(documentType)}` : ""
  return `/vendor/profile?section=documents${suffix}`
}

function buildNotifications(vendor, performance, t) {
  const notifications = []
  const documents = vendor?.documents || []
  const documentsByType = documents.reduce((accumulator, document) => {
    accumulator[document.document_type] = document
    return accumulator
  }, {})
  const missingRequired = REQUIRED_VENDOR_DOCUMENTS.filter((documentType) => !documentsByType[documentType])
  const rejectedDocuments = documents.filter((document) => document.status === "rejected")

  rejectedDocuments.forEach((document) => {
    const definition = getVendorDocumentDefinition(document.document_type)

    notifications.push({
      id: `document-rejected-${document.id}-${document.updated_at}`,
      icon: "file",
      title: t("vendor.notif.doc_rejected_title", "{label} rejected", { label: definition.label }),
      message: document.reject_reason || t("vendor.notif.doc_rejected_msg", "Re-upload the correct document so admin can review it again."),
      time: document.reviewed_at || document.updated_at || document.created_at,
      tone: "rose",
      actionLabel: t("vendor.notif.fix_document", "Fix document"),
      actionPath: buildDocumentPath(document.document_type),
    })
  })

  missingRequired.forEach((documentType) => {
    const definition = getVendorDocumentDefinition(documentType)

    notifications.push({
      id: `document-missing-${documentType}`,
      icon: "upload",
      title: t("vendor.notif.doc_missing_title", "{label} not uploaded", { label: definition.label }),
      message: definition.description || t("vendor.notif.doc_missing_msg", "This required document is still empty and needs to be completed."),
      time: vendor?.updated_at || vendor?.created_at,
      tone: "amber",
      actionLabel: t("vendor.notif.upload_document", "Upload document"),
      actionPath: buildDocumentPath(documentType),
    })
  })

  if (vendor?.status === "rejected") {
    notifications.push({
      id: `status-rejected-${vendor.reviewed_at || vendor.created_at}`,
      icon: "alert",
      title: t("vendor.notif.disqualified_title", "Vendor disqualified"),
      message: vendor.review_note || t("vendor.notif.disqualified_msg", "This decision is final unless procurement explicitly reopens it."),
      time: vendor.reviewed_at || vendor.created_at,
      tone: "rose",
      actionLabel: t("vendor.notif.view_note", "View decision"),
      actionPath: "/vendor/profile?section=review",
    })
  }

  if (vendor?.status === "revision_requested") {
    notifications.push({
      id: `status-revision-${vendor.reviewed_at || vendor.created_at}`,
      icon: "alert",
      title: t("vendor.notif.review_fix_title", "Revision requested"),
      message: vendor.review_note || t("vendor.notif.review_fix_msg", "Follow the procurement note, save the correction, then resubmit."),
      time: vendor.reviewed_at || vendor.created_at,
      tone: "amber",
      actionLabel: t("vendor.notif.fix_profile", "Fix profile"),
      actionPath: "/vendor/profile?section=review",
    })
  }

  if (performance?.updated_at) {
    notifications.push({
      id: `performance-${performance.updated_at}`,
      icon: "barChart",
      title: t("vendor.notif.performance_title", "Performance feedback available"),
      message: performance.recommendation || t("vendor.notif.performance_msg", "There is a recent performance evaluation for you to check."),
      time: performance.updated_at,
      tone: performance.performance_category === "Poor" ? "rose" : "teal",
      actionLabel: t("vendor.notif.view_feedback", "View feedback"),
      actionPath: "/vendor/feedback",
    })
  }

  const pendingCount = documents.filter((document) => document.status === "pending").length
  if (pendingCount > 0 && !rejectedDocuments.length && !missingRequired.length) {
    notifications.push({
      id: `documents-pending-${pendingCount}-${vendor?.updated_at || vendor?.created_at}`,
      icon: "clock",
      title: t("vendor.notif.docs_reviewing_title", "Documents under review"),
      message: t("vendor.notif.docs_reviewing_msg", "{count} documents submitted and waiting for admin verification.", { count: pendingCount }),
      time: vendor?.updated_at || vendor?.created_at,
      tone: "amber",
      actionLabel: t("vendor.notif.check_documents", "Check documents"),
      actionPath: buildDocumentPath(),
    })
  }

  if (vendor?.status === "approved" && !rejectedDocuments.length && !missingRequired.length) {
    notifications.push({
      id: `status-approved-${vendor.reviewed_at || vendor.created_at}`,
      icon: "check",
      title: t("vendor.notif.account_active_title", "Vendor account active"),
      message: t("vendor.notif.account_active_msg", "Your account is active and ready for the procurement process."),
      time: vendor.reviewed_at || vendor.created_at,
      tone: "emerald",
      actionLabel: t("vendor.notif.view_profile", "View profile"),
      actionPath: "/vendor/profile",
    })
  }

  if (vendor?.status && !["approved", "rejected", "revision_requested", "on_hold"].includes(vendor.status)) {
    notifications.push({
      id: `status-${vendor.status}-${vendor.reviewed_at || vendor.created_at}`,
      icon: "shield",
      title: t("vendor.notif.waiting_verify_title", "Waiting for admin verification"),
      message: t("vendor.notif.waiting_verify_msg", "Your vendor profile is being checked."),
      time: vendor.reviewed_at || vendor.created_at,
      tone: "amber",
      actionLabel: t("vendor.notif.check_progress", "Check progress"),
      actionPath: "/vendor/profile?section=review",
    })
  }

  if (!notifications.length) {
    notifications.push({
      id: "welcome",
      icon: "bell",
      title: t("vendor.notif.empty_title", "No notifications yet"),
      message: t("vendor.notif.empty_msg", "Admin updates, sent-back documents, and performance feedback will appear here."),
      time: vendor?.created_at,
      tone: "teal",
      actionLabel: t("vendor.notif.open_profile", "Open profile"),
      actionPath: "/vendor/profile",
    })
  }

  return notifications.sort((first, second) => new Date(second.time || 0) - new Date(first.time || 0))
}

function NotificationCard({ notification, read, onOpen, t }) {
  const timeLabel = read ? formatDate(notification.time, t) : t("vendor.notif.just_now", "Just now")

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={`vendor-notification-card vendor-notification-tone-${notification.tone || "teal"} ${
        read ? "is-read" : "is-unread"
      }`}
    >
      <span className="vendor-notification-card-icon">
        <DashboardIcon name={notification.icon} className="h-5 w-5" />
        {!read ? <span className="vendor-notification-unread-dot" /> : null}
      </span>
      <span className="vendor-notification-card-body">
        <span className="vendor-notification-card-head">
          <span>{notification.title}</span>
          <span>{timeLabel}</span>
        </span>
        <span className="vendor-notification-card-message">{notification.message}</span>
      </span>
    </button>
  )
}

export default function VendorNotifications() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const { user } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [performance, setPerformance] = useState(null)
  const [readIds, setReadIds] = useState(loadReadIds)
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

    async function loadNotifications() {
      setLoading(true)
      setError("")

      try {
        const [profileOutcome, performanceOutcome] = await Promise.allSettled([
          getMyVendorProfile(),
          getMyEvaluationResult(),
        ])

        if (profileOutcome.status === "fulfilled") {
          setVendor(profileOutcome.value)
        }

        if (performanceOutcome.status === "fulfilled") {
          setPerformance(performanceOutcome.value)
        }
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    void loadNotifications()
  }, [effectiveRole, navigate, redirectPath, userId])

  const notifications = useMemo(
    () => buildNotifications(vendor, performance, t),
    [vendor, performance, t]
  )
  const unreadCount = notifications.filter((item) => !readIds.includes(item.id)).length

  function updateReadIds(nextIds) {
    setReadIds(nextIds)
    saveReadIds(nextIds)
  }

  function openNotification(notification) {
    const nextIds = readIds.includes(notification.id) ? readIds : [...readIds, notification.id]
    updateReadIds(nextIds)
    navigate(notification.actionPath || "/vendor/profile")
  }

  function markAllRead() {
    updateReadIds(notifications.map((item) => item.id))
  }

  return (
    <PortalLayout
      brand={t("vendor.workspace.brand", "Vendor Workspace")}
      accountLabel={t("vendor.nav.notifications", "Notifications")}
      menu={getVendorMenu(t)}
      mobileTitle={t("vendor.nav.notifications", "Notifications")}
      mobileSubtitle={unreadCount > 0 ? t("vendor.notif.unread", "{count} unread", { count: unreadCount }) : t("vendor.notif.updates", "{count} updates", { count: notifications.length })}
    >
      <div className="vendor-notifications-page">
        <header className="vendor-notifications-compact-header vendor-notifications-action-header">
          <button type="button" onClick={markAllRead} className="vendor-notifications-mark-read">
            <DashboardIcon name="check" className="h-4 w-4" />
            {t("vendor.notif.mark_read", "Mark as read")}
          </button>
        </header>

        {error ? (
          <div className="vendor-notifications-error rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="vendor-notifications-loading rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            {t("vendor.notif.loading", "Loading notifications...")}
          </div>
        ) : (
          <section className="vendor-notifications-list">
            {notifications.map((notification) => (
              <NotificationCard
                key={notification.id}
                notification={notification}
                read={readIds.includes(notification.id)}
                onOpen={openNotification}
                t={t}
              />
            ))}
          </section>
        )}
      </div>
    </PortalLayout>
  )
}

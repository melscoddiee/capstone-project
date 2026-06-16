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
import { VENDOR_MENU } from "./vendorNavigation"

const READ_KEY = "vendor_notification_read_ids"

function formatDate(value) {
  if (!value) {
    return "Sekarang"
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

function buildNotifications(vendor, performance) {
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
      title: `${definition.label} ditolak`,
      message: document.reject_reason || "Upload ulang dokumen yang benar agar admin bisa review ulang.",
      time: document.reviewed_at || document.updated_at || document.created_at,
      tone: "rose",
      actionLabel: "Perbaiki dokumen",
      actionPath: buildDocumentPath(document.document_type),
    })
  })

  missingRequired.forEach((documentType) => {
    const definition = getVendorDocumentDefinition(documentType)

    notifications.push({
      id: `document-missing-${documentType}`,
      icon: "upload",
      title: `${definition.label} belum diupload`,
      message: definition.description || "Dokumen wajib ini masih kosong dan perlu dilengkapi.",
      time: vendor?.updated_at || vendor?.created_at,
      tone: "amber",
      actionLabel: "Upload dokumen",
      actionPath: buildDocumentPath(documentType),
    })
  })

  if (vendor?.status === "rejected") {
    notifications.push({
      id: `status-rejected-${vendor.reviewed_at || vendor.created_at}`,
      icon: "alert",
      title: "Review admin perlu diperbaiki",
      message: vendor.review_note || "Ada catatan admin yang perlu ditindaklanjuti sebelum approval.",
      time: vendor.reviewed_at || vendor.created_at,
      tone: "rose",
      actionLabel: "Lihat catatan",
      actionPath: "/vendor/profile?section=review",
    })
  }

  if (performance?.updated_at) {
    notifications.push({
      id: `performance-${performance.updated_at}`,
      icon: "barChart",
      title: "Feedback performa tersedia",
      message: performance.recommendation || "Ada evaluasi performa terbaru yang perlu Anda cek.",
      time: performance.updated_at,
      tone: performance.performance_category === "Poor" ? "rose" : "teal",
      actionLabel: "Lihat feedback",
      actionPath: "/vendor/feedback",
    })
  }

  const pendingCount = documents.filter((document) => document.status === "pending").length
  if (pendingCount > 0 && !rejectedDocuments.length && !missingRequired.length) {
    notifications.push({
      id: `documents-pending-${pendingCount}-${vendor?.updated_at || vendor?.created_at}`,
      icon: "clock",
      title: "Dokumen sedang direview",
      message: `${pendingCount} dokumen sudah masuk dan menunggu verifikasi admin.`,
      time: vendor?.updated_at || vendor?.created_at,
      tone: "amber",
      actionLabel: "Cek dokumen",
      actionPath: buildDocumentPath(),
    })
  }

  if (vendor?.status === "approved" && !rejectedDocuments.length && !missingRequired.length) {
    notifications.push({
      id: `status-approved-${vendor.reviewed_at || vendor.created_at}`,
      icon: "check",
      title: "Akun vendor aktif",
      message: "Akun Anda sudah aktif dan siap mengikuti proses procurement.",
      time: vendor.reviewed_at || vendor.created_at,
      tone: "emerald",
      actionLabel: "Lihat profil",
      actionPath: "/vendor/profile",
    })
  }

  if (vendor?.status && vendor.status !== "approved" && vendor.status !== "rejected") {
    notifications.push({
      id: `status-${vendor.status}-${vendor.reviewed_at || vendor.created_at}`,
      icon: "shield",
      title: "Menunggu verifikasi admin",
      message: "Profil vendor Anda sedang dalam proses pengecekan.",
      time: vendor.reviewed_at || vendor.created_at,
      tone: "amber",
      actionLabel: "Cek progres",
      actionPath: "/vendor/profile?section=review",
    })
  }

  if (!notifications.length) {
    notifications.push({
      id: "welcome",
      icon: "bell",
      title: "Belum ada notifikasi",
      message: "Update admin, dokumen send back, dan feedback performa akan muncul di sini.",
      time: vendor?.created_at,
      tone: "teal",
      actionLabel: "Buka profil",
      actionPath: "/vendor/profile",
    })
  }

  return notifications.sort((first, second) => new Date(second.time || 0) - new Date(first.time || 0))
}

function NotificationCard({ notification, read, onOpen }) {
  const timeLabel = read ? formatDate(notification.time) : "Baru saja"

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
    () => buildNotifications(vendor, performance),
    [vendor, performance]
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
      brand="Vendor Workspace"
      accountLabel="Notifications"
      menu={VENDOR_MENU}
      mobileTitle="Notifikasi"
      mobileSubtitle={vendor?.company_name || user?.company_name || "Vendor"}
    >
      <div className="vendor-notifications-page">
        <header className="vendor-notifications-compact-header">
          <div>
            <h1>Notifikasi</h1>
            <p>{unreadCount > 0 ? `${unreadCount} belum dibaca` : `${notifications.length} update`}</p>
          </div>
          <button type="button" onClick={markAllRead} className="vendor-notifications-mark-read">
            <DashboardIcon name="check" className="h-4 w-4" />
            Tandai dibaca
          </button>
        </header>

        {error ? (
          <div className="vendor-notifications-error rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="vendor-notifications-loading rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Memuat notifikasi...
          </div>
        ) : (
          <section className="vendor-notifications-list">
            {notifications.map((notification) => (
              <NotificationCard
                key={notification.id}
                notification={notification}
                read={readIds.includes(notification.id)}
                onOpen={openNotification}
              />
            ))}
          </section>
        )}
      </div>
    </PortalLayout>
  )
}

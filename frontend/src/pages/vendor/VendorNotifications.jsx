import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { VENDOR_MENU } from "./vendorNavigation"

const READ_KEY = "vendor_notification_read_ids"

function formatDate(value) {
  if (!value) {
    return "Current"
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

function buildNotifications(vendor, performance) {
  const notifications = []

  if (performance?.updated_at) {
    notifications.push({
      id: `performance-${performance.updated_at}`,
      icon: "barChart",
      title: "Performance summary published",
      message: `${performance.performance_category || "Pending"} category: ${performance.recommendation}`,
      time: performance.updated_at,
      tone: performance.performance_category === "Poor" ? "rose" : "teal",
    })
  }

  if (vendor?.status) {
    notifications.push({
      id: `status-${vendor.status}-${vendor.reviewed_at || vendor.created_at}`,
      icon: vendor.status === "approved" ? "check" : "shield",
      title: "Vendor approval update",
      message:
        vendor.status === "approved"
          ? "Your vendor account has been approved for procurement evaluation."
          : vendor.status === "rejected"
          ? "Your vendor submission requires correction before approval."
          : "Your vendor submission is waiting for admin verification.",
      time: vendor.reviewed_at || vendor.created_at,
      tone: vendor.status === "approved" ? "emerald" : vendor.status === "rejected" ? "rose" : "amber",
    })
  }

  ;(vendor?.documents || []).forEach((document) => {
    const verified = ["verified", "approved"].includes(document.status)

    notifications.push({
      id: `document-${document.id}-${document.status}-${document.updated_at}`,
      icon: "file",
      title: `${document.document_type} verification`,
      message:
        verified
          ? "Document verified by admin."
          : document.status === "rejected"
          ? "Document rejected. Please upload a corrected file."
          : "Document is pending admin verification.",
      time: document.reviewed_at || document.updated_at || document.created_at,
      tone: verified ? "emerald" : document.status === "rejected" ? "rose" : "amber",
    })
  })

  if (!notifications.length) {
    notifications.push({
      id: "welcome",
      icon: "bell",
      title: "Vendor workspace ready",
      message: "Complete your profile and upload required documents to start the procurement evaluation flow.",
      time: vendor?.created_at,
      tone: "teal",
    })
  }

  return notifications.sort((first, second) => new Date(second.time || 0) - new Date(first.time || 0))
}

function NotificationCard({ notification, read, onToggle }) {
  const tones = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
  }

  return (
    <button
      type="button"
      onClick={() => onToggle(notification.id)}
      className={`flex w-full gap-4 rounded-lg border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-sm dark:hover:shadow-none ${
        read
          ? "border-slate-100 bg-white dark:border-slate-700/70 dark:bg-slate-950"
          : "border-teal-200 bg-teal-50/50 dark:border-teal-300/70 dark:bg-transparent"
      }`}
    >
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tones[notification.tone] || tones.teal}`}>
        <DashboardIcon name={notification.icon} className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-semibold text-slate-900 dark:text-white">{notification.title}</p>
          {!read ? (
            <span className="rounded-full border border-teal-300 bg-teal-50 px-2 py-0.5 text-xs font-semibold uppercase text-teal-700 ring-1 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70">
              New
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">{notification.message}</p>
        <p className="mt-2 text-xs font-semibold uppercase text-slate-400">
          {formatDate(notification.time)}
        </p>
      </div>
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

  function toggleRead(id) {
    if (readIds.includes(id)) {
      updateReadIds(readIds.filter((item) => item !== id))
      return
    }

    updateReadIds([...readIds, id])
  }

  function markAllRead() {
    updateReadIds(notifications.map((item) => item.id))
  }

  return (
    <PortalLayout brand="Vendor Workspace" accountLabel="Notifications" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-teal-600">Notification Center</p>
              <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">Vendor notifications</h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500 dark:text-slate-400">
                Track approval updates, document verification, performance feedback, and admin review notes.
              </p>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
            >
              <DashboardIcon name="check" className="h-4 w-4" />
              Mark All Read
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Loading notifications...
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Unread</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">{unreadCount}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Total Updates</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">{notifications.length}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Latest</p>
                <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {notifications[0]?.title || "No updates"}
                </p>
              </div>
            </div>

            <section className="space-y-3">
              {notifications.map((notification) => (
                <NotificationCard
                  key={notification.id}
                  notification={notification}
                  read={readIds.includes(notification.id)}
                  onToggle={toggleRead}
                />
              ))}
            </section>
          </>
        )}
      </div>
    </PortalLayout>
  )
}

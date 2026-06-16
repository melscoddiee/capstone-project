import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../hooks/useAuth"
import {
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentDefinition,
} from "../../lib/vendorDocuments"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { VENDOR_MENU } from "./vendorNavigation"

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
      tone: "warning",
      icon: "building",
      label: "Lengkapi Profil",
      title: "Lengkapi Profil Vendor",
      description: "Tambahkan identitas perusahaan dan layanan utama.",
      path: "/vendor/profile",
    }
  }

  if (vendor.status === "rejected") {
    return {
      tone: "danger",
      icon: "alert",
      label: "Lihat Catatan",
      title: "Revisi Dibutuhkan",
      description: vendor.review_note || "Ada catatan admin yang perlu diperbaiki.",
      path: "/vendor/profile?section=review",
    }
  }

  if (documentCounts.rejected.length) {
    const firstRejected = documentCounts.rejected[0]
    return {
      tone: "danger",
      icon: "file",
      label: "Perbaiki Dokumen",
      title: `${getVendorDocumentDefinition(firstRejected.document_type).label} Ditolak`,
      description: firstRejected.reject_reason || "Ganti dokumen agar bisa diverifikasi ulang.",
      path: `/vendor/profile?section=documents&document=${encodeURIComponent(firstRejected.document_type)}`,
    }
  }

  if (!vendor.profile_complete) {
    return {
      tone: "warning",
      icon: "building",
      label: "Kelola Profil",
      title: "Profil Belum Lengkap",
      description: "Lengkapi data perusahaan, layanan, dan kontak.",
      path: "/vendor/profile",
    }
  }

  if (documentCounts.missingRequired.length) {
    return {
      tone: "warning",
      icon: "upload",
      label: "Upload Dokumen",
      title: "Dokumen Wajib Belum Lengkap",
      description: `${documentCounts.missingRequired.length} dokumen masih perlu diupload.`,
      path: `/vendor/profile?section=documents&document=${encodeURIComponent(documentCounts.missingRequired[0])}`,
    }
  }

  if (!vendor.documents_approved) {
    return {
      tone: "warning",
      icon: "clock",
      label: "Cek Dokumen",
      title: "Menunggu Verifikasi",
      description: "Dokumen sudah masuk dan sedang dicek admin.",
      path: "/vendor/profile?section=documents",
    }
  }

  if (performance?.updated_at) {
    return {
      tone: "success",
      icon: "bell",
      label: "Lihat Feedback",
      title: "Feedback Tersedia",
      description: performance.recommendation || "Ada catatan performa yang perlu diperhatikan.",
      path: "/vendor/feedback",
    }
  }

  return {
    tone: "success",
    icon: "shield",
    label: "Lihat Performa",
    title: "Akun Siap Digunakan",
    description: "Profil dan dokumen utama sudah siap untuk operasional.",
    path: "/vendor/feedback",
  }
}

function formatStatus(status) {
  const map = {
    approved: "Aktif",
    verified: "Aktif",
    pending: "Pending",
    rejected: "Revisi",
    on_hold: "Ditahan",
  }

  return map[status] || "Pending"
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
              <p>Ringkasan status akun dan tugas.</p>
            </div>
            <span className={`vendor-mobile-status-pill ${accountStatus}`}>
              <DashboardIcon name={accountStatus === "approved" ? "check" : "clock"} />
              {formatStatus(accountStatus)}
            </span>
          </div>

          {error ? (
            <div className="vendor-mobile-alert danger">{error}</div>
          ) : null}

          {loading ? (
            <div className="vendor-mobile-card vendor-mobile-loading">Memuat dashboard...</div>
          ) : (
            <>
              <div className={`vendor-mobile-priority-container ${nextAction.tone}`}>
                <div className="vendor-mobile-priority-header-row">
                  <span className="vendor-mobile-priority-icon">
                    <DashboardIcon name={nextAction.icon} />
                  </span>
                  <div className="vendor-mobile-priority-titles">
                    <small>Tugas Prioritas</small>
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
                  <h2>Status Kelengkapan</h2>
                  <button type="button" onClick={() => onNavigate("/vendor/profile")}>
                    Kelola
                  </button>
                </div>

                <div className="vendor-mobile-check-row">
                  <span className={profileComplete ? "success" : "warning"}>
                    <DashboardIcon name={profileComplete ? "check" : "clock"} />
                  </span>
                  <strong>Profil & Layanan</strong>
                  <em>{profileComplete ? "Lengkap" : "Perlu Aksi"}</em>
                </div>

                <div className="vendor-mobile-check-row">
                  <span className={documentsNeedAction ? "warning" : "success"}>
                    <DashboardIcon name={documentsNeedAction ? "alert" : "check"} />
                  </span>
                  <strong>Dokumen Wajib</strong>
                  <em className={documentsNeedAction ? "warning" : ""}>
                    {documentsNeedAction ? `${documentsNeedAction} Perlu Aksi` : "Lengkap"}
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
    () => getNextAction(vendor, performanceResult),
    [vendor, performanceResult]
  )
  const performanceCategory =
    performanceResult?.performance_category ||
    performanceResult?.ml_prediction_category ||
    latestEvaluation?.status

  return (
    <PortalLayout
      brand="Vendor Workspace"
      accountLabel={vendor?.company_name || user?.company_name || "Vendor"}
      menu={VENDOR_MENU}
      mobileTitle="Beranda"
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

      <div className="vendor-dashboard-desktop grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Vendor Portal
                </p>
                <h1 className="mt-3 text-4xl font-semibold leading-tight text-slate-900 dark:text-white">
                  Welcome back,
                  <br />
                  {vendor?.company_name || user?.company_name || user?.full_name || "Vendor Partner"}!
                </h1>
                <p className="mt-4 max-w-xl text-lg text-slate-500 dark:text-slate-400">
                  Here&apos;s an overview of your vendor account, document submission progress, and recent evaluation readiness.
                </p>
              </div>

              <div className="rounded-[28px] border border-emerald-100 bg-emerald-50 px-6 py-5 text-center dark:border-emerald-300/70 dark:bg-transparent">
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
                  Account
                </p>
                <p className="mt-1 text-2xl font-semibold text-emerald-700">{formatStatus(vendor?.status || user?.status)}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <MetricCard
              title="Documents Submitted"
              value={`${documentCounts.requiredUploaded} / ${documentCounts.requiredTotal}`}
              badge={documentCounts.pending.length ? "Pending Review" : "Current"}
              accent="bg-teal-50 text-teal-600"
            />
            <MetricCard
              title="Compliance Status"
              value={vendor?.documents_approved ? "Ready" : "Review"}
              badge={vendor?.documents_approved ? "Verified" : "In Progress"}
              accent="bg-lime-50 text-lime-600"
            />
            <MetricCard
              title="Latest Evaluation"
              value={performanceCategory || "-"}
              badge={performanceCategory ? "Available" : "Pending"}
              accent="bg-blue-50 text-blue-600"
            />
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">Account Snapshot</p>
            <div className="mt-5 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Company Name</span>
                <span className="font-medium text-slate-900 dark:text-white">{vendor?.company_name || user?.company_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Username</span>
                <span className="font-medium text-slate-900 dark:text-white">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Site Coverage</span>
                <span className="font-medium capitalize text-slate-900 dark:text-white">{user?.site || "-"}</span>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">Next Step</p>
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

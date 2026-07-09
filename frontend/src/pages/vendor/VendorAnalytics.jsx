import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { PerformanceCategoryBadge } from "./VendorPerformanceSummary"
import { getVendorMenu } from "./vendorNavigation"

const CATEGORY_LEVEL = {
  Good: 92,
  Average: 64,
  Poor: 34,
}

function formatDate(value, t) {
  if (!value) {
    return t("vendor.analytics.not_evaluated", "Not evaluated yet")
  }

  return new Date(value).toLocaleString("id-ID")
}

const KPI_LABEL_KEY = {
  "Delivery Performance": "vendor.analytics.kpi_delivery",
  "Communication Responsiveness": "vendor.analytics.kpi_communication",
  "Compliance Readiness": "vendor.analytics.kpi_compliance",
}

function kpiSlug(label) {
  if (label === "Delivery Performance") return "delivery"
  if (label === "Communication Responsiveness") return "comm"
  return "comp"
}

function getKpiDetail(label, category, t) {
  const slug = kpiSlug(label)
  const state =
    !category || category === "Pending"
      ? "pending"
      : category === "Good"
        ? "good"
        : category === "Poor"
          ? "poor"
          : "average"
  return t(`vendor.analytics.kpi_${slug}_${state}`, "Under evaluation.")
}

function KpiSummaryCard({ label, category, t }) {
  const status = category && category !== "Pending" ? category : t("vendor.analytics.under_review", "Under Review")
  const width = CATEGORY_LEVEL[category] || 18
  const color =
    category === "Good"
      ? "bg-emerald-500"
      : category === "Poor"
      ? "bg-rose-500"
      : "bg-amber-500"

  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-100">{t(KPI_LABEL_KEY[label] || "", label)}</p>
        <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
          {t("vendor.analytics.status_prefix", "Status: {status}", { status })}
        </span>
      </div>
      <div className="mt-4 h-2 rounded-full bg-slate-100">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{getKpiDetail(label, category, t)}</p>
    </div>
  )
}

function TimelinePoint({ title, detail, time, active }) {
  return (
    <div className="relative flex gap-4">
      <div className="flex flex-col items-center">
        <div className={`h-4 w-4 rounded-full ${active ? "bg-teal-600" : "bg-slate-300"}`} />
        <div className="h-full min-h-14 w-px bg-slate-200" />
      </div>
      <div className="pb-5">
        <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">{detail}</p>
        <p className="mt-2 text-xs font-semibold uppercase text-slate-400">{time}</p>
      </div>
    </div>
  )
}

export default function VendorAnalytics() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const { user } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [performance, setPerformance] = useState(null)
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

    async function loadAnalytics() {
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

    void loadAnalytics()
  }, [effectiveRole, navigate, redirectPath, userId])

  const category = performance?.performance_category || performance?.ml_prediction_category
  const analyticsStatus = category || "Pending"
  const documentCoverage = useMemo(() => {
    const documents = vendor?.documents || []
    return {
      verified: documents.filter((item) => ["verified", "approved"].includes(item.status)).length,
      pending: documents.filter((item) => item.status === "pending").length,
      rejected: documents.filter((item) => item.status === "rejected").length,
    }
  }, [vendor])

  return (
    <PortalLayout
      brand={t("vendor.workspace.brand", "Vendor Workspace")}
      accountLabel={t("vendor.analytics.account_label", "Analytics")}
      menu={getVendorMenu(t)}
      mobileTitle={t("vendor.analytics.mobile_title", "Analytics")}
      mobileSubtitle={vendor?.company_name || user?.company_name || "Vendor"}
    >
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-teal-600">{t("vendor.analytics.eyebrow", "Vendor Analytics")}</p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">{t("vendor.analytics.title", "Performance analytics")}</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500 dark:text-slate-400">
            {t("vendor.analytics.desc", "Review summarized DSS insights, verification health, and non-confidential performance trends.")}
          </p>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            {t("vendor.analytics.loading", "Loading analytics...")}
          </div>
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">{t("vendor.analytics.prediction", "Prediction")}</p>
                <div className="mt-4">
                  <PerformanceCategoryBadge category={category} />
                </div>
                <p className="mt-4 text-sm leading-6 text-slate-500">{performance?.insight || t("vendor.analytics.awaiting_insight", "Awaiting evaluation insight.")}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">{t("vendor.analytics.recommendation", "Recommendation")}</p>
                <p className="mt-4 text-base font-semibold leading-7 text-slate-900 dark:text-white">
                  {performance?.recommendation || t("vendor.analytics.awaiting_eval", "Awaiting procurement evaluation.")}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">{t("vendor.analytics.documents", "Documents")}</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">{documentCoverage.verified}</p>
                <p className="mt-2 text-sm text-slate-500">{t("vendor.analytics.verified_documents", "Verified documents")}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">{t("vendor.analytics.readiness", "Readiness")}</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">
                  {vendor?.ready_for_evaluation ? t("vendor.analytics.ready", "Ready") : t("vendor.analytics.in_progress", "In Progress")}
                </p>
                <p className="mt-2 text-sm text-slate-500">{t("vendor.analytics.eligibility", "Procurement evaluation eligibility")}</p>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
              <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">{t("vendor.analytics.kpi_summary", "KPI Summary")}</p>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  {t("vendor.analytics.kpi_summary_desc", "Vendor analytics uses qualitative categories only. Internal KPI scores and AHP weights remain procurement-only.")}
                </p>
                <div className="mt-5 space-y-4">
                  <KpiSummaryCard label="Delivery Performance" category={analyticsStatus} t={t} />
                  <KpiSummaryCard label="Communication Responsiveness" category={analyticsStatus === "Good" ? "Good" : category ? "Average" : "Pending"} t={t} />
                  <KpiSummaryCard label="Compliance Readiness" category={vendor?.documents_approved ? "Good" : documentCoverage.rejected ? "Poor" : "Pending"} t={t} />
                </div>
              </section>

              <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">{t("vendor.analytics.evaluation_trend", "Evaluation Trend")}</p>
                </div>
                <div className="mt-6">
                  <TimelinePoint
                    active
                    title={t("vendor.analytics.current_ml", "Current ML category")}
                    detail={category ? t("vendor.analytics.ml_detail", "Latest summarized prediction is {category}.", { category }) : t("vendor.analytics.ml_none", "No ML prediction has been published yet.")}
                    time={formatDate(performance?.updated_at, t)}
                  />
                  <TimelinePoint
                    active={vendor?.ready_for_evaluation}
                    title={t("vendor.analytics.proc_readiness", "Procurement readiness")}
                    detail={vendor?.ready_for_evaluation ? t("vendor.analytics.ready_detail", "Vendor is ready for evaluation.") : t("vendor.analytics.ready_pending_detail", "Profile or document verification is still in progress.")}
                    time={formatDate(vendor?.reviewed_at || vendor?.created_at, t)}
                  />
                  <TimelinePoint
                    active={vendor?.documents_approved}
                    title={t("vendor.analytics.doc_verification", "Document verification")}
                    detail={t("vendor.analytics.doc_detail", "{verified} verified, {pending} pending, {rejected} rejected.", { verified: documentCoverage.verified, pending: documentCoverage.pending, rejected: documentCoverage.rejected })}
                    time={t("vendor.analytics.doc_state", "Current document state")}
                  />
                </div>
              </section>
            </div>

            <section className="rounded-lg border border-sky-100 bg-sky-50 p-6 text-sm leading-6 text-sky-700 dark:border-sky-300/70 dark:bg-transparent dark:text-sky-100">
              <p className="font-semibold text-sky-900">{t("vendor.analytics.dss_note_title", "DSS Transparency Note")}</p>
              <p className="mt-2">
                {t("vendor.analytics.dss_note", "This page summarizes your vendor performance direction without showing raw KPI calculations, internal procurement comments, vendor ranking, or AHP weighting details.")}
              </p>
            </section>
          </>
        )}
      </div>
    </PortalLayout>
  )
}

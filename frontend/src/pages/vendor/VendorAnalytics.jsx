import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { PerformanceCategoryBadge } from "./VendorPerformanceSummary"
import { VENDOR_MENU } from "./vendorNavigation"

const CATEGORY_LEVEL = {
  Good: 92,
  Average: 64,
  Poor: 34,
}

function formatDate(value) {
  if (!value) {
    return "Not evaluated yet"
  }

  return new Date(value).toLocaleString("id-ID")
}

function getKpiDetail(label, category) {
  if (!category || category === "Pending") {
    if (label === "Delivery Performance") {
      return "Your delivery consistency is currently being evaluated."
    }
    if (label === "Communication Responsiveness") {
      return "Procurement has not published a communication assessment yet."
    }
    return "Document and compliance readiness are still under review."
  }

  if (label === "Delivery Performance") {
    return category === "Good"
      ? "Delivery reliability is strong and consistent."
      : category === "Poor"
      ? "Delivery consistency needs focused improvement."
      : "Delivery performance is acceptable but can still be improved."
  }

  if (label === "Communication Responsiveness") {
    return category === "Good"
      ? "Response time is strong and supports procurement coordination."
      : category === "Poor"
      ? "Response time is too slow for smooth procurement coordination."
      : "Response time is acceptable but can still be improved."
  }

  return category === "Good"
    ? "Required documents and compliance evidence are in good condition."
    : category === "Poor"
    ? "Compliance readiness needs attention before future evaluation."
    : "Compliance readiness is acceptable with room to improve."
}

function KpiSummaryCard({ label, category }) {
  const status = category && category !== "Pending" ? category : "Under Review"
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
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-100">{label}</p>
        <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
          Status: {status}
        </span>
      </div>
      <div className="mt-4 h-2 rounded-full bg-slate-100">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{getKpiDetail(label, category)}</p>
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
      brand="Vendor Workspace"
      accountLabel="Analytics"
      menu={VENDOR_MENU}
      mobileTitle="Analitik"
      mobileSubtitle={vendor?.company_name || user?.company_name || "Vendor"}
    >
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-teal-600">Vendor Analytics</p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">Performance analytics</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500 dark:text-slate-400">
            Review summarized DSS insights, verification health, and non-confidential performance trends.
          </p>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Loading analytics...
          </div>
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Prediction</p>
                <div className="mt-4">
                  <PerformanceCategoryBadge category={category} />
                </div>
                <p className="mt-4 text-sm leading-6 text-slate-500">{performance?.insight || "Awaiting evaluation insight."}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Recommendation</p>
                <p className="mt-4 text-base font-semibold leading-7 text-slate-900 dark:text-white">
                  {performance?.recommendation || "Awaiting procurement evaluation."}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Documents</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">{documentCoverage.verified}</p>
                <p className="mt-2 text-sm text-slate-500">Verified documents</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase text-slate-400">Readiness</p>
                <p className="mt-4 text-3xl font-semibold text-slate-900">
                  {vendor?.ready_for_evaluation ? "Ready" : "In Progress"}
                </p>
                <p className="mt-2 text-sm text-slate-500">Procurement evaluation eligibility</p>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
              <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="barChart" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">KPI Summary</p>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Vendor analytics uses qualitative categories only. Internal KPI scores and AHP weights remain procurement-only.
                </p>
                <div className="mt-5 space-y-4">
                  <KpiSummaryCard label="Delivery Performance" category={analyticsStatus} />
                  <KpiSummaryCard label="Communication Responsiveness" category={analyticsStatus === "Good" ? "Good" : category ? "Average" : "Pending"} />
                  <KpiSummaryCard label="Compliance Readiness" category={vendor?.documents_approved ? "Good" : documentCoverage.rejected ? "Poor" : "Pending"} />
                </div>
              </section>

              <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900 dark:text-white">Evaluation Trend</p>
                </div>
                <div className="mt-6">
                  <TimelinePoint
                    active
                    title="Current ML category"
                    detail={category ? `Latest summarized prediction is ${category}.` : "No ML prediction has been published yet."}
                    time={formatDate(performance?.updated_at)}
                  />
                  <TimelinePoint
                    active={vendor?.ready_for_evaluation}
                    title="Procurement readiness"
                    detail={vendor?.ready_for_evaluation ? "Vendor is ready for evaluation." : "Profile or document verification is still in progress."}
                    time={formatDate(vendor?.reviewed_at || vendor?.created_at)}
                  />
                  <TimelinePoint
                    active={vendor?.documents_approved}
                    title="Document verification"
                    detail={`${documentCoverage.verified} verified, ${documentCoverage.pending} pending, ${documentCoverage.rejected} rejected.`}
                    time="Current document state"
                  />
                </div>
              </section>
            </div>

            <section className="rounded-lg border border-sky-100 bg-sky-50 p-6 text-sm leading-6 text-sky-700 dark:border-sky-300/70 dark:bg-transparent dark:text-sky-100">
              <p className="font-semibold text-sky-900">DSS Transparency Note</p>
              <p className="mt-2">
                This page summarizes your vendor performance direction without showing raw KPI calculations, internal procurement comments, vendor ranking, or AHP weighting details.
              </p>
            </section>
          </>
        )}
      </div>
    </PortalLayout>
  )
}

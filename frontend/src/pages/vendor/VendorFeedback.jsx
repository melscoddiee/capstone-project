import { useEffect, useState } from "react"

import PortalLayout from "../../components/layout/PortalLayout"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import VendorPerformanceSummary from "./VendorPerformanceSummary"
import { VENDOR_MENU } from "./vendorNavigation"

export default function VendorFeedback() {
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    async function loadFeedback() {
      setLoading(true)
      setError("")

      try {
        const [evaluationOutcome, vendorOutcome] = await Promise.allSettled([
          getMyEvaluationResult(),
          getMyVendorProfile(),
        ])

        if (evaluationOutcome.status === "fulfilled") {
          setResult(evaluationOutcome.value)
        } else {
          throw evaluationOutcome.reason
        }

        if (vendorOutcome.status === "fulfilled") {
          setHistory(vendorOutcome.value?.evaluation_history || [])
        } else {
          setHistory([])
        }
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    loadFeedback()
  }, [])

  return (
    <PortalLayout
      brand="Vendor Workspace"
      accountLabel="Performance Feedback"
      menu={VENDOR_MENU}
      mobileTitle="Performa"
      mobileSubtitle="Status kualifikasi dan rapor"
    >
      <div className="vendor-performance-page space-y-6">
        <div className="vendor-performance-hero rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            Performa
          </p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">Performa</h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-500 dark:text-slate-400">
            Status kualifikasi dan rapor kinerja bulanan Anda.
          </p>
        </div>

        {error && (
          <div className="vendor-performance-error rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <VendorPerformanceSummary result={result} history={history} loading={loading} />
      </div>
    </PortalLayout>
  )
}

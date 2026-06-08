import { useEffect, useState } from "react"

import PortalLayout from "../../components/layout/PortalLayout"
import { getMyEvaluationResult } from "../../lib/vendorsApi"
import VendorPerformanceSummary from "./VendorPerformanceSummary"
import { VENDOR_MENU } from "./vendorNavigation"

export default function VendorFeedback() {
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    async function loadFeedback() {
      setLoading(true)
      setError("")

      try {
        const data = await getMyEvaluationResult()
        setResult(data)
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    loadFeedback()
  }, [])

  return (
    <PortalLayout brand="Vendor Workspace" accountLabel="Performance Feedback" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <div className="rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            Performance Feedback
          </p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">Latest performance feedback</h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-500 dark:text-slate-400">
            View your latest performance category, procurement note, and the next improvement action.
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <VendorPerformanceSummary result={result} loading={loading} />
      </div>
    </PortalLayout>
  )
}

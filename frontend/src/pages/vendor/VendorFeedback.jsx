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
    <PortalLayout brand="Vendor Workspace" accountLabel="Evaluation Feedback" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            Vendor Feedback
          </p>
          <h1 className="mt-3 text-4xl font-semibold text-slate-900">Latest Evaluation Result</h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-500">
            View your latest performance category, summarized insight, and improvement recommendation.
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

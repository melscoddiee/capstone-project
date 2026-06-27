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
      mobileSubtitle="Status dan rapor vendor"
    >
      <div className="vendor-performance-page space-y-5">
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

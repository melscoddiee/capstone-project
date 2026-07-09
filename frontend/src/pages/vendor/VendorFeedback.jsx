import { useEffect, useState } from "react"

import PortalLayout from "../../components/layout/PortalLayout"
import { usePreferences } from "../../hooks/usePreferences"
import { getMyEvaluationResult, getMyVendorProfile } from "../../lib/vendorsApi"
import VendorPerformanceSummary from "./VendorPerformanceSummary"
import { getVendorMenu } from "./vendorNavigation"

export default function VendorFeedback() {
  const { t } = usePreferences()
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
      brand={t("vendor.workspace.brand", "Vendor Workspace")}
      accountLabel={t("vendor.feedback.account_label", "Performance Feedback")}
      menu={getVendorMenu(t)}
      mobileTitle={t("vendor.feedback.mobile_title", "Performance")}
      mobileSubtitle={t("vendor.feedback.mobile_subtitle", "Vendor status and report card")}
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

const CATEGORY_STYLES = {
  Good: {
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
    panel: "border-emerald-100 bg-emerald-50",
    text: "text-emerald-700",
  },
  Average: {
    badge: "border-amber-200 bg-amber-50 text-amber-700",
    panel: "border-amber-100 bg-amber-50",
    text: "text-amber-700",
  },
  Poor: {
    badge: "border-rose-200 bg-rose-50 text-rose-700",
    panel: "border-rose-100 bg-rose-50",
    text: "text-rose-700",
  },
}

const EMPTY_RESULT = {
  evaluation_status: "Under Review",
  performance_category: null,
  ml_prediction_category: null,
  insight: "Procurement has not published a performance summary yet.",
  recommendation: "Keep your profile and documents updated while procurement completes the review.",
  decision_note: "Your delivery consistency, communication responsiveness, and compliance readiness are currently being evaluated.",
}

function formatAssessmentType(value) {
  if (!value) {
    return "Monthly review"
  }

  if (value === "monthly") {
    return "Monthly review"
  }

  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

function formatUpdatedAt(value) {
  if (!value) {
    return "Not evaluated yet"
  }

  return new Date(value).toLocaleString("id-ID")
}

function buildFriendlyKpiSummaries(category) {
  if (!category) {
    return [
      ["Delivery Performance", "Under Review", "Your delivery consistency is currently being evaluated."],
      ["Communication Responsiveness", "Under Review", "Procurement has not published a communication assessment yet."],
      ["Compliance Readiness", "Under Review", "Your compliance documents and supporting evidence are still being reviewed."],
    ]
  }

  return [
    [
      "Delivery Performance",
      category,
      category === "Good"
        ? "Your delivery consistency is strong."
        : category === "Poor"
        ? "Delivery consistency needs focused improvement."
        : "Delivery performance is acceptable but can still be improved.",
    ],
    [
      "Communication Responsiveness",
      category === "Good" ? "Good" : category === "Poor" ? "Needs Improvement" : "Average",
      category === "Good"
        ? "Response time is strong and supports smooth coordination."
        : category === "Poor"
        ? "Response time needs improvement for smoother coordination."
        : "Response time is acceptable but can still be improved.",
    ],
    [
      "Compliance Readiness",
      category,
      category === "Good"
        ? "Compliance evidence appears strong."
        : category === "Poor"
        ? "Compliance readiness needs attention before future evaluation."
        : "Compliance readiness is acceptable with room to improve.",
    ],
  ]
}

export function PerformanceCategoryBadge({ category }) {
  const styles = CATEGORY_STYLES[category] || {
    badge: "border-slate-200 bg-slate-50 text-slate-500",
  }

  if (!category) {
    return (
      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase text-slate-500">
        Under Review
      </span>
    )
  }

  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase ${styles.badge}`}>
      {category}
    </span>
  )
}

export default function VendorPerformanceSummary({ result, loading = false }) {
  const safeResult = result || EMPTY_RESULT
  const category = safeResult.performance_category || safeResult.ml_prediction_category
  const styles = CATEGORY_STYLES[category] || {
    panel: "border-slate-100 bg-slate-50",
    text: "text-slate-700",
  }

  if (loading) {
    return (
      <section className="rounded-lg bg-white p-8 text-slate-400 shadow-sm ring-1 ring-slate-100">
        Loading performance summary...
      </section>
    )
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase text-slate-400">
            Vendor Performance
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-slate-900">
            Performance feedback summary
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500">
            A clear summary of your latest evaluation outcome and improvement direction.
          </p>
        </div>

        <span className="inline-flex w-fit rounded-full border border-sky-100 bg-sky-50 px-4 py-2 text-xs font-semibold uppercase text-sky-700">
          {safeResult.evaluation_status || "Under Review"}
        </span>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className={`rounded-lg border p-5 shadow-sm ${styles.panel}`}>
          <p className="text-sm font-semibold uppercase text-slate-500">
            Overall Performance Status
          </p>
          <div className="mt-4">
            <PerformanceCategoryBadge category={category} />
          </div>
          <p className={`mt-4 text-sm font-medium ${styles.text}`}>
            {category ? "Latest performance category" : "Your performance is still under review"}
          </p>
        </div>

        <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold uppercase text-slate-500">
            Evaluation Period
          </p>
          <p className="mt-4 text-2xl font-semibold text-slate-900">
            {safeResult.evaluation_period || "-"}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {formatAssessmentType(safeResult.assessment_type)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold uppercase text-slate-500">
            Last Updated
          </p>
          <p className="mt-4 text-base font-semibold text-slate-900">
            {formatUpdatedAt(safeResult.updated_at)}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Procurement publishes only summarized feedback here.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {buildFriendlyKpiSummaries(category).map(([title, status, detail]) => (
          <div key={title} className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <p className="mt-3 inline-flex rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              Status: {status}
            </p>
            <p className="mt-3 text-sm leading-6 text-slate-500">{detail}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Insight
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600">
            {safeResult.insight}
          </p>
        </div>

        <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Recommendation
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600">
            {safeResult.recommendation}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-sky-100 bg-sky-50 p-5 text-sm leading-6 text-sky-700">
        {safeResult.decision_note}
      </div>
    </section>
  )
}

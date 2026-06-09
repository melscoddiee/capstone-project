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

function formatItemStatus(item) {
  if (item.feedback_status) {
    return item.feedback_status
  }

  if (item.score_category === "strong") {
    return "Strong"
  }

  if (item.score_category === "acceptable") {
    return "Needs monitoring"
  }

  if (item.score_category === "follow_up") {
    return "Follow-up required"
  }

  return "Reviewed"
}

function getItemTone(item) {
  if (item.score_category === "follow_up") {
    return "border-rose-100 bg-rose-50 text-rose-700 ring-rose-200"
  }

  if (item.score_category === "acceptable") {
    return "border-amber-100 bg-amber-50 text-amber-700 ring-amber-200"
  }

  if (item.score_category === "strong") {
    return "border-emerald-100 bg-emerald-50 text-emerald-700 ring-emerald-200"
  }

  return "border-slate-100 bg-slate-50 text-slate-600 ring-slate-200"
}

function buildFriendlyKpiSummaries(result, category) {
  if (result?.items?.length) {
    return result.items.map((item) => ({
      title: item.criteria_domain || item.criteria_name || "Evaluation area",
      subtitle: item.criteria_domain ? item.criteria_name : "",
      status: formatItemStatus(item),
      detail: item.follow_up_note || item.feedback_note || "This area was reviewed by procurement.",
      tone: getItemTone(item),
      hasFollowUp: Boolean(item.follow_up_note),
    }))
  }

  if (!category) {
    return [
      {
        title: "Delivery Performance",
        status: "Under Review",
        detail: "Your delivery consistency is currently being evaluated.",
        tone: "border-slate-100 bg-slate-50 text-slate-600 ring-slate-200",
      },
      {
        title: "Communication Responsiveness",
        status: "Under Review",
        detail: "Procurement has not published a communication assessment yet.",
        tone: "border-slate-100 bg-slate-50 text-slate-600 ring-slate-200",
      },
      {
        title: "Compliance Readiness",
        status: "Under Review",
        detail: "Your compliance documents and supporting evidence are still being reviewed.",
        tone: "border-slate-100 bg-slate-50 text-slate-600 ring-slate-200",
      },
    ]
  }

  return [
    {
      title: "Delivery Performance",
      status: category,
      detail: category === "Good"
        ? "Your delivery consistency is strong."
        : category === "Poor"
        ? "Delivery consistency needs focused improvement."
        : "Delivery performance is acceptable but can still be improved.",
      tone: category === "Good" ? getItemTone({ score_category: "strong" }) : category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
    },
    {
      title: "Communication Responsiveness",
      status: category === "Good" ? "Good" : category === "Poor" ? "Needs Improvement" : "Average",
      detail: category === "Good"
        ? "Response time is strong and supports smooth coordination."
        : category === "Poor"
        ? "Response time needs improvement for smoother coordination."
        : "Response time is acceptable but can still be improved.",
      tone: category === "Good" ? getItemTone({ score_category: "strong" }) : category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
    },
    {
      title: "Compliance Readiness",
      status: category,
      detail: category === "Good"
        ? "Compliance evidence appears strong."
        : category === "Poor"
        ? "Compliance readiness needs attention before future evaluation."
        : "Compliance readiness is acceptable with room to improve.",
      tone: category === "Good" ? getItemTone({ score_category: "strong" }) : category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
    },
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
      <section className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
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
          <h2 className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white">
            Performance feedback summary
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            A clear summary of your latest evaluation outcome and improvement direction.
          </p>
        </div>

        <span className="inline-flex w-fit rounded-full border border-sky-100 bg-sky-50 px-4 py-2 text-xs font-semibold uppercase text-sky-700">
          {safeResult.evaluation_status || "Under Review"}
        </span>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className={`rounded-lg border p-5 shadow-sm dark:bg-transparent dark:shadow-none ${styles.panel}`}>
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

        <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-500">
            Evaluation Period
          </p>
          <p className="mt-4 text-2xl font-semibold text-slate-900 dark:text-white">
            {safeResult.evaluation_period || "-"}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {formatAssessmentType(safeResult.assessment_type)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-500">
            Last Updated
          </p>
          <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            {formatUpdatedAt(safeResult.updated_at)}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Procurement publishes only summarized feedback here.
          </p>
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-slate-400">
              KPI Feedback
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Vendor-facing notes from the latest procurement evaluation.
            </p>
          </div>
          <p className="text-xs font-semibold uppercase text-slate-400">
            {safeResult.items?.length ? `${safeResult.items.length} reviewed areas` : "Summary view"}
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {buildFriendlyKpiSummaries(safeResult, category).map((item) => (
            <div key={`${item.title}-${item.subtitle || item.status}`} className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
              {item.subtitle ? (
                <p className="mt-1 text-xs font-medium text-slate-400">{item.subtitle}</p>
              ) : null}
              <p className={`mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ring-1 ${item.tone}`}>
                {item.status}
              </p>
              <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{item.detail}</p>
              {item.hasFollowUp ? (
                <p className="mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  Follow-up note from procurement
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Insight
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">
            {safeResult.insight}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Recommendation
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">
            {safeResult.recommendation}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-sky-100 bg-sky-50 p-5 text-sm leading-6 text-sky-700 dark:border-sky-300/70 dark:bg-transparent dark:text-sky-100">
        {safeResult.decision_note}
      </div>
    </section>
  )
}

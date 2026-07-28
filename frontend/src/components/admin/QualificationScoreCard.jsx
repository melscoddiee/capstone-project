import { usePreferences } from "../../hooks/usePreferences"

function ToneFromScore(percent) {
  if (percent >= 85) return "emerald"
  if (percent >= 70) return "teal"
  if (percent >= 50) return "amber"
  return "rose"
}

const TONE_CLASSES = {
  emerald: {
    bar: "bg-emerald-500 dark:bg-emerald-400",
    text: "text-emerald-700 dark:text-emerald-300",
    chip: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
  },
  teal: {
    bar: "bg-teal-500 dark:bg-teal-400",
    text: "text-teal-700 dark:text-teal-300",
    chip: "bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-400/10 dark:text-teal-100 dark:ring-teal-300/30",
  },
  amber: {
    bar: "bg-amber-500 dark:bg-amber-400",
    text: "text-amber-700 dark:text-amber-300",
    chip: "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
  },
  rose: {
    bar: "bg-rose-500 dark:bg-rose-400",
    text: "text-rose-700 dark:text-rose-300",
    chip: "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
  },
}

function ScoreBar({ score, max, tone }) {
  const percent = Math.min(100, Math.round((score / max) * 100))
  const cls = TONE_CLASSES[tone] || TONE_CLASSES.teal
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div
        className={`h-full rounded-full ${cls.bar} transition-all`}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

const RECOMMENDATION_CODES = {
  "Ready to qualify": "ready_to_qualify",
  "Qualify with note": "qualify_with_note",
  "Needs improvement before qualification": "needs_improvement",
  "Significant gaps — send back or hold": "significant_gaps",
}

const COMPLIANCE_ITEM_CODES = {
  "Tax number on file": "tax_number_on_file",
  "Business License (NIB/OSS) verified": "business_license_verified",
  "DLH waste hauling permit verified (regulated activity)": "dlh_permit_verified",
  "Operating track record or certification on file": "track_record_or_certification",
}

function BreakdownRow({ label, score, max, weight, detail, tone, weightLabel }) {
  const cls = TONE_CLASSES[tone] || TONE_CLASSES.teal
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {label}
            <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
              {weightLabel || `${Math.round(weight * 100)}%`}
            </span>
          </p>
          {detail ? (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
          ) : null}
        </div>
        <p className={`shrink-0 text-sm font-semibold ${cls.text}`}>
          {score} / {max}
        </p>
      </div>
      <ScoreBar score={score} max={max} tone={tone} />
    </div>
  )
}

export default function QualificationScoreCard({ score }) {
  const { t } = usePreferences()

  if (!score) return null

  const total = score.total ?? 0
  const breakdown = score.breakdown || {}
  const overallTone = ToneFromScore(total)
  const overallCls = TONE_CLASSES[overallTone]

  const docBreakdown = breakdown.document_completeness || {}
  const profileBreakdown = breakdown.profile_completeness || {}
  const complianceBreakdown = breakdown.compliance_check || {}
  const recommendationCode = score.recommendation_code || RECOMMENDATION_CODES[score.recommendation]
  const recommendation = recommendationCode
    ? t(`qualification.score.recommendation.${recommendationCode}`, score.recommendation || "—")
    : score.recommendation || "—"
  const documentDetail = docBreakdown.detail_code === "required_documents_verified"
    ? t(
        "qualification.score.detail.required_documents_verified",
        "{verified}/{total} required documents verified",
        docBreakdown.detail_params || {}
      )
    : docBreakdown.detail
  const profileDetailCode = profileBreakdown.detail_code
    || (profileBreakdown.detail === "All essential profile fields complete" ? "profile_complete" : "profile_incomplete")
  const profileDetail = t(
    `qualification.score.detail.${profileDetailCode}`,
    profileBreakdown.detail || ""
  )
  const formatWeight = (weight) => t(
    "qualification.score.weight",
    "{value}% weight",
    { value: Math.round(weight * 100) }
  )

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch">
        <div className="lg:w-64 lg:shrink-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t("qualification.score.title", "AHP Qualification Score")}
          </p>
          <p className="mt-3 text-5xl font-semibold text-slate-900 dark:text-slate-50">
            {total}
            <span className="ml-1 text-xl font-normal text-slate-400 dark:text-slate-500">/100</span>
          </p>
          <span
            className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-semibold ${overallCls.chip}`}
          >
            {recommendation}
          </span>
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {t(
              "qualification.score.description",
              "Rule-based scoring across 3 dimensions. Procurement makes the final decision; this card is decision support."
            )}
          </p>
        </div>

        <div className="flex-1 space-y-5 border-t border-slate-200/80 pt-5 dark:border-slate-700/70 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <BreakdownRow
            label={t("qualification.score.document_completeness", "Document completeness")}
            score={docBreakdown.score ?? 0}
            max={docBreakdown.max ?? 50}
            weight={docBreakdown.weight ?? 0.5}
            detail={documentDetail}
            weightLabel={formatWeight(docBreakdown.weight ?? 0.5)}
            tone={ToneFromScore(((docBreakdown.score ?? 0) / (docBreakdown.max ?? 50)) * 100)}
          />
          <BreakdownRow
            label={t("qualification.score.profile_completeness", "Profile completeness")}
            score={profileBreakdown.score ?? 0}
            max={profileBreakdown.max ?? 30}
            weight={profileBreakdown.weight ?? 0.3}
            detail={profileDetail}
            weightLabel={formatWeight(profileBreakdown.weight ?? 0.3)}
            tone={ToneFromScore(((profileBreakdown.score ?? 0) / (profileBreakdown.max ?? 30)) * 100)}
          />
          <div className="space-y-2">
            <BreakdownRow
              label={t("qualification.score.compliance_check", "Compliance check")}
              score={complianceBreakdown.score ?? 0}
              max={complianceBreakdown.max ?? 20}
              weight={complianceBreakdown.weight ?? 0.2}
              weightLabel={formatWeight(complianceBreakdown.weight ?? 0.2)}
              tone={ToneFromScore(((complianceBreakdown.score ?? 0) / (complianceBreakdown.max ?? 20)) * 100)}
            />
            {Array.isArray(complianceBreakdown.items) && complianceBreakdown.items.length ? (
              <ul className="mt-2 space-y-1.5 pl-1">
                {complianceBreakdown.items.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <span className="flex items-start gap-2 text-slate-600 dark:text-slate-400">
                      <span
                        className={
                          item.passed
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-400 dark:text-slate-500"
                        }
                      >
                        {item.passed ? "✓" : "○"}
                      </span>
                      <span>
                        {t(
                          `qualification.score.compliance.${item.code || COMPLIANCE_ITEM_CODES[item.label]}`,
                          item.label
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-200">
                      {item.earned}/{item.max}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

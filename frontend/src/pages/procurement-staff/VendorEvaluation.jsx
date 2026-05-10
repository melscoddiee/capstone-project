import { useEffect, useMemo, useState } from "react"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import {
  createVendorEvaluation,
  getEvaluationCriteria,
  getVendorEvaluationRanking,
  listVendors,
} from "../../lib/vendorsApi"

const DRAFT_STORAGE_PREFIX = "vendor-evaluation-draft"

function getCurrentMonthValue() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

function buildInitialItems(criteria, currentItems = {}) {
  return criteria.reduce((accumulator, item) => {
    accumulator[item.criteria_id] = currentItems[item.criteria_id] || {
      poin: 0,
      ada_bukti: false,
      tindak_lanjut: "",
    }
    return accumulator
  }, {})
}

function formatDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function normalizeText(value) {
  return String(value || "").toLowerCase()
}

function getVendorName(vendor) {
  return vendor?.company_name || vendor?.name || "Unnamed Vendor"
}

function getCriterionGroup(criteriaName) {
  return String(criteriaName || "General").split(" - ")[0] || "General"
}

function groupCriteria(criteria) {
  return criteria.reduce((groups, item) => {
    const groupName = item.criteria_domain || getCriterionGroup(item.criteria_name)
    if (!groups[groupName]) {
      groups[groupName] = []
    }
    groups[groupName].push(item)
    return groups
  }, {})
}

function defaultGuidance(criteriaName) {
  const name = normalizeText(criteriaName)
  if (name.includes("responsiveness") || name.includes("communication")) {
    return "30 = responds quickly and consistently, 20 = moderate response time, 10 = slow or inconsistent response."
  }
  if (name.includes("compliance") || name.includes("documentation")) {
    return "30 = fully compliant and complete, 20 = minor issues, 10 = frequent non-compliance or missing evidence."
  }
  return "30 = consistently strong performance, 20 = acceptable with occasional issues, 10 = frequent issues requiring follow-up."
}

function getDraftStorageKey(vendorId) {
  return `${DRAFT_STORAGE_PREFIX}:${vendorId}`
}

function loadDraft(vendorId) {
  if (typeof window === "undefined" || !vendorId) {
    return null
  }

  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(vendorId))
    if (!raw) {
      return null
    }
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function saveDraft(vendorId, payload) {
  if (typeof window === "undefined" || !vendorId) {
    return
  }

  try {
    window.localStorage.setItem(getDraftStorageKey(vendorId), JSON.stringify(payload))
  } catch {
    // Ignore local draft persistence failure.
  }
}

function clearDraft(vendorId) {
  if (typeof window === "undefined" || !vendorId) {
    return
  }

  try {
    window.localStorage.removeItem(getDraftStorageKey(vendorId))
  } catch {
    // Ignore local draft cleanup failure.
  }
}

const SCORE_PRESETS = [
  { value: 30, label: "30", helper: "Strong" },
  { value: 20, label: "20", helper: "Moderate" },
  { value: 10, label: "10", helper: "Needs work" },
]

const CATEGORY_STYLES = {
  Good: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Average: "bg-amber-50 text-amber-700 ring-amber-200",
  Poor: "bg-rose-50 text-rose-700 ring-rose-200",
}

const STATUS_STYLES = {
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  pending: "bg-amber-50 text-amber-700 ring-amber-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  missing: "bg-slate-50 text-slate-600 ring-slate-200",
  ready: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  incomplete: "bg-rose-50 text-rose-700 ring-rose-200",
}

function Badge({ value, type = "status" }) {
  const styles = type === "category" ? CATEGORY_STYLES : STATUS_STYLES

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[value] || "bg-slate-50 text-slate-600 ring-slate-200"}`}>
      {value || "-"}
    </span>
  )
}

function LatestEvaluationPanel({ evaluation }) {
  if (!evaluation) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          Previous result
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          No previous evaluation yet. The first submission will create the initial AHP and ML reference.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        Previous result
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">AHP Score</p>
          <p className="mt-2 text-xl font-semibold text-slate-950">
            {evaluation.ahp_score ?? evaluation.total_score ?? "-"}
          </p>
          <p className="mt-1 text-sm text-slate-500">Criteria version {evaluation.criteria_version || "-"}</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">ML Prediction</p>
          <div className="mt-2">
            <Badge value={evaluation.ml_prediction || "Pending"} type="category" />
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Probability {evaluation.ml_probability != null ? `${Math.round(Number(evaluation.ml_probability) * 100)}%` : "-"}
          </p>
        </div>
      </div>
      {evaluation.recommendation ? (
        <p className="mt-4 text-sm leading-6 text-slate-500">{evaluation.recommendation}</p>
      ) : null}
    </section>
  )
}

function EmptyState({ title, detail }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <DashboardIcon name="clipboard" className="mx-auto h-8 w-8 text-slate-300" />
      <p className="mt-4 font-semibold text-slate-900">{title}</p>
      <p className="mt-2 text-sm text-slate-500">{detail}</p>
    </div>
  )
}

function StatStrip({ vendors, rankings }) {
  const readyCount = vendors.filter((vendor) => vendor.ready_for_evaluation).length
  const evaluatedCount = rankings.length
  const averageScore = rankings.length
    ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
    : 0
  const pendingCount = vendors.filter((vendor) => vendor.status === "pending").length

  return (
    <div className="grid gap-4 md:grid-cols-4">
      {[
        ["Ready Vendors", readyCount, "Eligible for KPI scoring", "check"],
        ["Evaluated", evaluatedCount, "Latest ranking records", "barChart"],
        ["Average KPI", averageScore || "-", "Across evaluated vendors", "activity"],
        ["Pending Verification", pendingCount, "Waiting for approval", "shield"],
      ].map(([label, value, helper, icon]) => (
        <div key={label} className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
              <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <DashboardIcon name={icon} className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-500">{helper}</p>
        </div>
      ))}
    </div>
  )
}

function ScoringGuidelinePanel() {
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <DashboardIcon name="info" className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold text-slate-950">Scoring scale</p>
          <p className="text-sm text-slate-500">Use one scale for all KPI items.</p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">30</p>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              Strong
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Consistently good result with clear evidence.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">20</p>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
              Acceptable
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Meets expectation but still has minor gaps.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">10</p>
            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
              Follow-up
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Repeated issue or weak evidence that needs action.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sm leading-6 text-sky-700">
        KPI-specific guidance is shown inside each section. This panel only explains the shared score scale.
      </div>
    </aside>
  )
}

function EvaluationDrawer({
  vendor,
  criteria,
  form,
  loading,
  submitting,
  success,
  error,
  draftNotice,
  onClose,
  onSubmit,
  onFormChange,
  onItemChange,
}) {
  const groupedCriteria = useMemo(() => groupCriteria(criteria), [criteria])
  const evidenceCount = criteria.filter((item) => Boolean(form.items[item.criteria_id]?.ada_bukti)).length
  const hasEvidence = evidenceCount > 0
  const completionRatio = criteria.length ? Math.round((evidenceCount / criteria.length) * 100) : 0
  const activeCriteriaVersion = criteria[0]?.criteria_version || vendor?.latest_evaluation?.criteria_version || "-"

  if (!vendor) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5">
      <div className="ml-auto flex h-full w-full max-w-[1480px] flex-col overflow-hidden rounded-[28px] bg-[#f8fafc] shadow-2xl">
        <div className="border-b border-slate-200 bg-white px-5 py-5 sm:px-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-600">
                  Vendor evaluation
                </p>
                <Badge value={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
              </div>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{getVendorName(vendor)}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                Score KPI items, attach evidence, then publish the AHP result and ML risk signal.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              aria-label="Close evaluation"
              title="Close"
            >
              <DashboardIcon name="x" className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={onSubmit} className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-5 p-5 sm:p-7 xl:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              {error ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}

              {success ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  {success}
                </div>
              ) : null}

              {draftNotice ? (
                <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
                  {draftNotice}
                </div>
              ) : null}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="space-y-2 text-sm font-medium text-slate-700">
                    <span>Evaluation Period</span>
                    <input
                      type="month"
                      value={form.evaluationPeriod}
                      onChange={(event) => onFormChange("evaluationPeriod", event.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      disabled={loading || submitting}
                      required
                    />
                  </label>

                  <label className="space-y-2 text-sm font-medium text-slate-700">
                    <span>Assessment Type</span>
                    <select
                      value={form.assessmentType}
                      onChange={(event) => onFormChange("assessmentType", event.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      disabled={loading || submitting}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="initial">Initial</option>
                      <option value="insidental">Insidental</option>
                    </select>
                  </label>

                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Evidence
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {hasEvidence ? "Ready" : "Select at least one item"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Criteria Version
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">{activeCriteriaVersion}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Evidence Coverage
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      {evidenceCount} / {criteria.length} items
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Draft Sync
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900">
                      Local autosave
                    </p>
                  </div>
                </div>

                {vendor.validation_issues?.length ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    {vendor.validation_issues.join(" ")}
                  </div>
                ) : null}
              </section>

              <LatestEvaluationPanel evaluation={vendor.latest_evaluation} />

              {loading ? (
                <EmptyState title="Loading criteria" detail="Preparing the AHP KPI checklist." />
              ) : null}

              {!loading && criteria.length === 0 ? (
                <EmptyState title="No criteria available" detail="Evaluation criteria have not been configured yet." />
              ) : null}

              {!loading &&
                Object.entries(groupedCriteria).map(([groupName, groupItems], groupIndex) => (
                  <details
                    key={groupName}
                    open={groupIndex < 2}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
                      <div>
                        <p className="text-base font-semibold text-slate-950">{groupName}</p>
                        <p className="mt-1 text-sm text-slate-500">{groupItems.length} KPI criteria</p>
                      </div>
                      <DashboardIcon name="chevronRight" className="h-5 w-5 text-slate-400" />
                    </summary>

                    <div className="divide-y divide-slate-100">
                      {groupItems.map((item) => {
                        const itemState = form.items[item.criteria_id] || {}
                        const score = Number(itemState.poin || 0)
                        const guidance = item.scoring_guidance || defaultGuidance(item.criteria_name)

                        return (
                          <article key={item.criteria_id} className="p-5">
                            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-3">
                                  <p className="font-semibold text-slate-950">{item.criteria_name}</p>
                                  {item.criteria_domain ? (
                                    <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-100">
                                      {item.criteria_domain}
                                    </span>
                                  ) : null}
                                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                    Weight {item.ahp_weight}
                                  </span>
                                  {item.criteria_version ? (
                                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                      {item.criteria_version}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-2 text-sm leading-6 text-slate-500">
                                  {item.description || "No criteria description available."}
                                </p>
                                <div className="mt-3 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-700">
                                  <span className="font-semibold text-sky-900">Guide: </span>
                                  {guidance}
                                </div>
                              </div>

                              <div className="grid shrink-0 gap-3 sm:grid-cols-[220px_160px] xl:w-[400px]">
                                <div>
                                  <p className="text-sm font-semibold text-slate-700">Score</p>
                                  <div className="mt-2 grid grid-cols-3 gap-2">
                                    {SCORE_PRESETS.map((preset) => (
                                      <button
                                        key={preset.value}
                                        type="button"
                                        onClick={() => onItemChange(item.criteria_id, "poin", preset.value)}
                                        disabled={submitting}
                                        className={`rounded-lg border px-3 py-2 text-center transition ${
                                          score === preset.value
                                            ? "border-teal-600 bg-teal-600 text-white"
                                            : "border-slate-200 bg-white text-slate-700 hover:border-teal-200 hover:bg-teal-50"
                                        }`}
                                      >
                                        <span className="block text-sm font-semibold">{preset.label}</span>
                                        <span className="mt-1 block text-[11px] font-medium opacity-80">{preset.helper}</span>
                                      </button>
                                    ))}
                                  </div>
                                  <input
                                    type="number"
                                    min="0"
                                    max="30"
                                    value={itemState.poin ?? 0}
                                    onChange={(event) => onItemChange(item.criteria_id, "poin", event.target.value)}
                                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                                    disabled={submitting}
                                    required
                                  />
                                </div>

                                <div className="space-y-3">
                                  <label className="flex min-h-[46px] items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(itemState.ada_bukti)}
                                      onChange={(event) => onItemChange(item.criteria_id, "ada_bukti", event.target.checked)}
                                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                                      disabled={submitting}
                                    />
                                    Evidence
                                  </label>

                                  <input
                                    type="text"
                                    value={itemState.tindak_lanjut ?? ""}
                                    onChange={(event) => onItemChange(item.criteria_id, "tindak_lanjut", event.target.value)}
                                    className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                                    placeholder="Follow-up note"
                                    disabled={submitting}
                                  />
                                </div>
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  </details>
                ))}
            </div>

            <div className="space-y-4 xl:sticky xl:top-0 xl:self-start">
              <ScoringGuidelinePanel />
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                  Vendor readiness
                </p>
                <div className="mt-4 space-y-3">
                  {[
                    ["Profile complete", vendor.profile_complete],
                    ["Documents uploaded", vendor.required_documents_uploaded],
                    ["Documents verified", vendor.documents_approved],
                    ["Ready for evaluation", vendor.ready_for_evaluation],
                  ].map(([label, done]) => (
                    <div key={label} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3">
                      <span className="text-sm font-medium text-slate-700">{label}</span>
                      <Badge value={done ? "ready" : "incomplete"} />
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Evidence completion
                  </p>
                  <p className="mt-2 text-base font-semibold text-slate-900">{completionRatio}%</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Separate from AHP score, evidence coverage helps reviewers justify the submission.
                  </p>
                </div>
              </section>
            </div>
          </div>

          <div className="sticky bottom-0 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                {hasEvidence
                  ? "Ready to submit once all scores are reviewed."
                  : "Select evidence on at least one KPI before submitting."}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    loading ||
                    submitting ||
                    criteria.length === 0 ||
                    !vendor.ready_for_evaluation ||
                    !hasEvidence
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <DashboardIcon name="check" className="h-4 w-4" />
                  {submitting ? "Saving Evaluation..." : "Submit Evaluation"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function VendorEvaluation() {
  const [vendors, setVendors] = useState([])
  const [criteria, setCriteria] = useState([])
  const [rankings, setRankings] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [drawerError, setDrawerError] = useState("")
  const [success, setSuccess] = useState("")
  const [draftNotice, setDraftNotice] = useState("")
  const [activeVendor, setActiveVendor] = useState(null)
  const [search, setSearch] = useState("")
  const [readinessFilter, setReadinessFilter] = useState("all")
  const [form, setForm] = useState({
    evaluationPeriod: getCurrentMonthValue(),
    assessmentType: "monthly",
    items: {},
  })

  useEffect(() => {
    loadPage()
  }, [])

  const latestByVendorId = useMemo(() => {
    return rankings.reduce((accumulator, item) => {
      if (!accumulator[item.vendor_id]) {
        accumulator[item.vendor_id] = item
      }
      return accumulator
    }, {})
  }, [rankings])

  const filteredVendors = useMemo(() => {
    return vendors.filter((vendor) => {
      const matchesSearch = normalizeText(getVendorName(vendor)).includes(normalizeText(search))
      const matchesFilter =
        readinessFilter === "all" ||
        (readinessFilter === "ready" && vendor.ready_for_evaluation) ||
        (readinessFilter === "incomplete" && !vendor.ready_for_evaluation)
      return matchesSearch && matchesFilter
    })
  }, [vendors, search, readinessFilter])

  useEffect(() => {
    if (!activeVendor?.id) {
      return
    }

    saveDraft(activeVendor.id, form)
  }, [activeVendor, form])

  async function loadPage() {
    setLoading(true)
    setError("")

    try {
      const [vendorData, criteriaData, rankingData] = await Promise.all([
        listVendors(),
        getEvaluationCriteria(),
        getVendorEvaluationRanking().catch(() => []),
      ])

      setVendors(vendorData)
      setCriteria(criteriaData)
      setRankings(rankingData)
      setForm((current) => ({
        ...current,
        items: buildInitialItems(criteriaData, current.items),
      }))
    } catch (nextError) {
      setError(nextError.message)
      setVendors([])
      setCriteria([])
      setRankings([])
    } finally {
      setLoading(false)
    }
  }

  function openEvaluation(vendor) {
    setActiveVendor(vendor)
    setDrawerError("")
    setSuccess("")
    const savedDraft = loadDraft(vendor.id)
    if (savedDraft?.items) {
      setForm({
        evaluationPeriod: savedDraft.evaluationPeriod || getCurrentMonthValue(),
        assessmentType: savedDraft.assessmentType || "monthly",
        items: buildInitialItems(criteria, savedDraft.items),
      })
      setDraftNotice("Draft restored from autosave.")
      return
    }

    setDraftNotice("")
    setForm({
      evaluationPeriod: getCurrentMonthValue(),
      assessmentType: "monthly",
      items: buildInitialItems(criteria),
    })
  }

  function closeEvaluation() {
    if (submitting) {
      return
    }
    setActiveVendor(null)
    setDrawerError("")
    setSuccess("")
    setDraftNotice("")
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function updateItem(criteriaId, field, value) {
    setForm((current) => ({
      ...current,
      items: {
        ...current.items,
        [criteriaId]: {
          ...current.items[criteriaId],
          [field]: value,
        },
      },
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!activeVendor?.ready_for_evaluation) {
      setDrawerError("Vendor is not ready for evaluation.")
      return
    }

    setSubmitting(true)
    setDrawerError("")
    setSuccess("")

    try {
      const payload = {
        evaluation_period: form.evaluationPeriod,
        assessment_type: form.assessmentType,
        items: criteria.map((item) => ({
          criteria_id: item.criteria_id,
          poin: Number(form.items[item.criteria_id]?.poin || 0),
          ada_bukti: Boolean(form.items[item.criteria_id]?.ada_bukti),
          tindak_lanjut: form.items[item.criteria_id]?.tindak_lanjut?.trim() || null,
        })),
      }

      const result = await createVendorEvaluation(activeVendor.id, payload)
      const [vendorData, rankingData] = await Promise.all([
        listVendors(),
        getVendorEvaluationRanking(),
      ])

      setVendors(vendorData)
      setRankings(rankingData)
      setSuccess(`Evaluation saved for ${result.vendor_name} with score ${result.total_score}.`)
      clearDraft(activeVendor.id)
      setDraftNotice("")
      setForm((current) => ({
        ...current,
        items: buildInitialItems(criteria),
      }))
    } catch (nextError) {
      setDrawerError(nextError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-teal-600">
            Vendor Evaluation
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Choose a vendor to evaluate
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
            Procurement submits AHP KPI scoring here, while ML risk prediction is shown separately as a supporting signal after each evaluation is published.
          </p>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <StatStrip vendors={vendors} rankings={rankings} />

        <section className="rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xl font-semibold text-slate-950">Vendor evaluation queue</p>
                <p className="mt-1 text-sm text-slate-500">
                  Latest AHP score and ML prediction are shown separately after a vendor has been evaluated.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex h-11 min-w-[260px] items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4">
                  <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search vendor"
                    className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                  />
                </div>

                <select
                  value={readinessFilter}
                  onChange={(event) => setReadinessFilter(event.target.value)}
                  className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none transition focus:border-teal-500"
                >
                  <option value="all">All readiness</option>
                  <option value="ready">Ready only</option>
                  <option value="incomplete">Incomplete</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Vendor Name</th>
                  <th className="px-6 py-4 font-semibold">Status</th>
                  <th className="px-6 py-4 font-semibold">Latest Score</th>
                  <th className="px-6 py-4 font-semibold">ML Prediction</th>
                  <th className="px-6 py-4 font-semibold">Latest Evaluation</th>
                  <th className="px-6 py-4 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {loading ? (
                  Array.from({ length: 5 }).map((_, index) => (
                    <tr key={index}>
                      <td className="px-6 py-5" colSpan="6">
                        <div className="h-5 animate-pulse rounded bg-slate-100" />
                      </td>
                    </tr>
                  ))
                ) : filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-12">
                      <EmptyState
                        title="No vendors match this view"
                        detail="Adjust the search or readiness filter to show more vendors."
                      />
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((vendor) => {
                    const latest = latestByVendorId[vendor.id] || vendor.latest_evaluation
                    const capability = vendor.capability

                    return (
                      <tr key={vendor.id} className="transition hover:bg-slate-50">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-sm font-semibold text-teal-700">
                              {getVendorName(vendor).slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-950">{getVendorName(vendor)}</p>
                              <p className="mt-1 truncate text-xs text-slate-400">
                                {capability?.service_type || "Service capability not set"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Badge value={vendor.status} />
                            <Badge value={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-semibold text-slate-950">
                            {latest?.ahp_score ?? latest?.total_score ?? "-"}
                          </span>
                          <p className="mt-1 text-xs text-slate-400">
                            {latest?.criteria_version || "No criteria version yet"}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <Badge value={latest?.ml_prediction || latest?.status || "Pending"} type="category" />
                          <p className="mt-1 text-xs text-slate-400">
                            {latest?.ml_probability != null ? `${Math.round(Number(latest.ml_probability) * 100)}% probability` : "Awaiting first prediction"}
                          </p>
                        </td>
                        <td className="px-6 py-4">{formatDate(latest?.created_at)}</td>
                        <td className="px-6 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEvaluation(vendor)}
                            disabled={!vendor.ready_for_evaluation}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                            title={
                              vendor.ready_for_evaluation
                                ? "Evaluate vendor"
                                : "Complete profile, documents, and approval before evaluation"
                            }
                          >
                            <DashboardIcon name="clipboard" className="h-4 w-4" />
                            Evaluate
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <EvaluationDrawer
        vendor={activeVendor}
        criteria={criteria}
        form={form}
        loading={loading}
        submitting={submitting}
        success={success}
        error={drawerError}
        draftNotice={draftNotice}
        onClose={closeEvaluation}
        onSubmit={handleSubmit}
        onFormChange={updateForm}
        onItemChange={updateItem}
      />
    </ProcurementLayout>
  )
}

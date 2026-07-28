import { useCallback, useEffect, useMemo, useState } from "react"

import { ApprovalPagination } from "../../components/admin/ApprovalWorkspace"
import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import {
  createVendorEvaluation,
  getEvaluationCriteria,
  getVendorDashboardSummary,
  getVendorEvaluationRanking,
  listVendorsPage,
} from "../../lib/vendorsApi"

const DRAFT_STORAGE_PREFIX = "vendor-evaluation-draft"

function getCurrentMonthValue() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

function buildItemState(criteria, currentItems = {}) {
  return criteria.reduce((accumulator, item) => {
    const currentItem = currentItems[item.criteria_id]
    let nextItem = {
      score_category: "",
      poin: "",
      tindak_lanjut: "",
    }

    if (currentItem) {
      const rawPoint = Number(currentItem.poin)
      let inferredCategory = currentItem.score_category || ""
      let normalizedPoint = currentItem.poin ?? ""

      if (!inferredCategory && Number.isFinite(rawPoint)) {
        if (rawPoint === 30) {
          inferredCategory = "strong"
          normalizedPoint = 92
        } else if (rawPoint === 20) {
          inferredCategory = "acceptable"
          normalizedPoint = 77
        } else if (rawPoint === 10) {
          inferredCategory = "follow_up"
          normalizedPoint = 55
        } else if (rawPoint >= 85) {
          inferredCategory = "strong"
        } else if (rawPoint >= 70) {
          inferredCategory = "acceptable"
        } else if (rawPoint >= 0) {
          inferredCategory = "follow_up"
        }
      }

      nextItem = {
        score_category: inferredCategory,
        poin: normalizedPoint,
        tindak_lanjut: currentItem.tindak_lanjut || "",
      }
    }

    accumulator[item.criteria_id] = nextItem
    return accumulator
  }, {})
}

function formatDate(value, language) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function normalizeText(value) {
  return String(value || "").toLowerCase()
}

function getVendorName(vendor, t) {
  return vendor?.company_name || vendor?.name || t?.("procurement.evaluation.unnamed_vendor", "Unnamed Vendor") || "Unnamed Vendor"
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

const MONTHLY_CORE_CRITERIA_CODES = ["KPI01", "KPI02", "KPI03", "KPI04", "KPI05"]
const KPI_SOURCE_HINTS = {
  KPI01: "Source hint: route schedule, arrival timestamp, POD timestamp, or service completion record",
  KPI02: "Source hint: route assignment history, fleet/resource readiness, missed job log, or continuity issue record",
  KPI03: "Source hint: handling checklist, shipment condition note, damage report, or service quality review",
  KPI04: "Source hint: SLA recap, POD, delivery note, invoice support, or operational document review",
  KPI05: "Source hint: complaint record, incident log, escalation note, or corrective action follow-up",
}

function getMonthlyCriteria(criteria) {
  return criteria.filter((item) => MONTHLY_CORE_CRITERIA_CODES.includes(item.criteria_code))
}

function defaultGuidance(criteriaName, t) {
  const name = normalizeText(criteriaName)
  if (name.includes("operations response") || name.includes("operational coordination")) {
    return t("procurement.evaluation.guidance_operations", "Strong (85-100) = operations response is fast and coordinated, Acceptable (70-84) = still manageable with minor gaps, Follow-up (0-69) = response or coordination is slow and disruptive.")
  }
  if (name.includes("compliance") || name.includes("document")) {
    return t("procurement.evaluation.guidance_compliance", "Strong (85-100) = transport compliance and records are complete, Acceptable (70-84) = minor gaps exist, Follow-up (0-69) = repeated non-compliance or missing logistics records.")
  }
  return t("procurement.evaluation.guidance_default", "Strong (85-100) = logistics execution is consistently strong, Acceptable (70-84) = service is still acceptable with occasional issues, Follow-up (0-69) = repeated operational issues require action.")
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
  { value: "strong", label: "Strong", helper: "85-100", min: 85, max: 100 },
  { value: "acceptable", label: "Acceptable", helper: "70-84", min: 70, max: 84 },
  { value: "follow_up", label: "Follow-up", helper: "0-69", min: 0, max: 69 },
]

const DOCUMENTATION_BASIS_OPTIONS = [
  { value: "documented_records", label: "Route records", labelKey: "procurement.evaluation.basis_route_records" },
  { value: "vendor_documents", label: "Vendor docs", labelKey: "procurement.evaluation.basis_vendor_docs" },
  { value: "manual_supporting_review", label: "Ops review note", labelKey: "procurement.evaluation.basis_ops_note" },
]

const INCIDENT_OPTIONS = [
  { value: "no", label: "No issue this month", labelKey: "procurement.evaluation.no_issue" },
  { value: "yes", label: "Has issue", labelKey: "procurement.evaluation.has_issue" },
]

const MONTHLY_PAGE_SIZE = 20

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
  const { t } = usePreferences()
  const styles = type === "category" ? CATEGORY_STYLES : STATUS_STYLES
  const translatedValue = type === "category"
    ? t(`category.${String(value || "").toLowerCase()}`, value || "-")
    : t(`status.${String(value || "").toLowerCase()}`, value || "-")

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[value] || "bg-slate-50 text-slate-600 ring-slate-200"}`}>
      {translatedValue}
    </span>
  )
}

function getDocumentationBasisLabel(value, t) {
  const option = DOCUMENTATION_BASIS_OPTIONS.find((item) => item.value === value) || DOCUMENTATION_BASIS_OPTIONS[0]
  return t(option.labelKey, option.label)
}

function SelectField({
  label,
  value,
  onChange,
  options,
  disabled = false,
  helper = "",
}) {
  const { t } = usePreferences()
  return (
    <label className="space-y-2 text-sm font-medium text-slate-700 dark:text-slate-300">
      <span>{label}</span>
      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          disabled={disabled}
          className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-3 pr-11 text-sm font-medium text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20 dark:disabled:bg-slate-900"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.labelKey ? t(option.labelKey, option.label) : option.label}
            </option>
          ))}
        </select>
        <DashboardIcon
          name="chevronRight"
          className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-slate-400"
        />
      </div>
      {helper ? <p className="text-xs text-slate-400">{helper}</p> : null}
    </label>
  )
}

function LatestEvaluationPanel({ evaluation }) {
  const { t } = usePreferences()
  if (!evaluation) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {t("procurement.evaluation.previous_result", "Previous monthly result")}
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          {t("procurement.evaluation.no_result", "No result yet. The first submission will create the baseline score and ML reference.")}
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        {t("procurement.evaluation.previous_result", "Previous monthly result")}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("procurement.evaluation.ahp_score", "AHP Score")}</p>
          <p className="mt-2 text-xl font-semibold text-slate-950">
            {evaluation.ahp_score ?? evaluation.total_score ?? "-"}
          </p>
          <p className="mt-1 text-sm text-slate-500">{t("procurement.evaluation.criteria", "Criteria")} {evaluation.criteria_version || "-"}</p>
          <p className="mt-1 text-xs text-slate-400">{evaluation.scoring_version || "legacy"}</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("procurement.evaluation.ml_prediction", "ML Prediction")}</p>
          <div className="mt-2">
            <Badge value={evaluation.ml_prediction || "Pending"} type="category" />
          </div>
          <p className="mt-2 text-sm text-slate-500">
            {t("procurement.evaluation.probability", "Probability")} {evaluation.ml_probability != null ? `${Math.round(Number(evaluation.ml_probability) * 100)}%` : "-"}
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

function StatStrip({ vendors, rankings, summary }) {
  const { t } = usePreferences()
  const vendorSummary = summary?.vendors || {}
  const evaluationSummary = summary?.evaluations || {}
  const readyCount = vendorSummary.ready_for_evaluation ?? vendors.filter((vendor) => vendor.ready_for_evaluation).length
  const evaluatedCount = evaluationSummary.evaluated_count ?? rankings.length
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const pendingCount = vendorSummary.pending ?? vendors.filter((vendor) => vendor.status === "pending").length

  return (
    <div className="grid gap-4 md:grid-cols-4">
      {[
        [t("procurement.evaluation.ready_vendors", "Ready Logistics Vendors"), readyCount, t("procurement.evaluation.ready_vendors_desc", "Eligible for route and service KPI scoring"), "check"],
        [t("procurement.evaluation.evaluated", "Evaluated"), evaluatedCount, t("procurement.evaluation.evaluated_desc", "Latest logistics review records"), "barChart"],
        [t("procurement.evaluation.average_kpi", "Average Logistics KPI"), averageScore || "-", t("procurement.evaluation.average_kpi_desc", "Across evaluated route partners"), "activity"],
        [t("procurement.evaluation.pending_verification", "Pending Verification"), pendingCount, t("procurement.evaluation.pending_verification_desc", "Waiting for fleet and document approval"), "shield"],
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
  const { t } = usePreferences()
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <DashboardIcon name="info" className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold text-slate-950">{t("procurement.evaluation.scoring_scale", "Scoring scale")}</p>
          <p className="text-sm text-slate-500">{t("procurement.evaluation.scoring_scale_desc", "Pick a category, then enter a score in its allowed range.")}</p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">85-100</p>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              {t("procurement.evaluation.strong", "Strong")}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t("procurement.evaluation.strong_desc", "Meets target. No corrective action needed.")}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">70-84</p>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
              {t("procurement.evaluation.acceptable", "Acceptable")}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t("procurement.evaluation.acceptable_desc", "Acceptable, but still needs monitoring.")}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900">0-69</p>
            <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
              {t("procurement.evaluation.follow_up", "Follow-up")}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t("procurement.evaluation.follow_up_desc", "Needs follow-up note and corrective action.")}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sm leading-6 text-sky-700">
        {t("procurement.evaluation.basis_help", "Use route and delivery records as the default review basis. Add manual notes only for important exceptions.")}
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
  const { t } = usePreferences()
  const activeCriteria = useMemo(() => getMonthlyCriteria(criteria), [criteria])
  const groupedCriteria = useMemo(() => groupCriteria(activeCriteria), [activeCriteria])
  const activeCriteriaVersion = activeCriteria[0]?.criteria_version || vendor?.latest_evaluation?.criteria_version || "-"
  const needsIncidentSummary = form.incidentFlag
  const getItemIssue = (item) => {
    const itemState = form.items[item.criteria_id] || {}
    const preset = SCORE_PRESETS.find((option) => option.value === itemState.score_category)
    const rawValue = itemState.poin
    const scoreValue = Number(itemState.poin)
    if (!preset || rawValue === "" || rawValue == null || !Number.isFinite(scoreValue)) {
      return t("procurement.evaluation.choose_category_score", "Choose category and score.")
    }
    if (scoreValue < preset.min || scoreValue > preset.max) {
      return t("procurement.evaluation.score_range_error", "Score must be {min}-{max} for {category}.", { min: preset.min, max: preset.max, category: t(`procurement.evaluation.${preset.value}`, preset.label) })
    }
    if (itemState.score_category === "follow_up" && !String(itemState.tindak_lanjut || "").trim()) {
      return t("procurement.evaluation.follow_up_required", "Follow-up note is required.")
    }
    return ""
  }
  const invalidItems = activeCriteria
    .map((item) => ({ item, issue: getItemIssue(item) }))
    .filter(({ issue }) => issue)
  const validItemCount = activeCriteria.length - invalidItems.length
  const completionRatio = activeCriteria.length ? Math.round((validItemCount / activeCriteria.length) * 100) : 0
  const submitBlockers = [
    !vendor?.ready_for_evaluation ? t("procurement.evaluation.readiness_incomplete", "Vendor readiness is incomplete.") : "",
    activeCriteria.length === 0 ? t("procurement.evaluation.no_active_kpi", "No active KPI criteria are available.") : "",
    !form.documentationBasis ? t("procurement.evaluation.choose_review_basis", "Choose review basis.") : "",
    needsIncidentSummary && !String(form.incidentSummary || "").trim() ? t("procurement.evaluation.add_incident_summary", "Add incident summary.") : "",
    invalidItems.length ? t("procurement.evaluation.invalid_kpi_items", "{count} KPI item(s) need a valid category, score, or note.", { count: invalidItems.length }) : "",
  ].filter(Boolean)
  const canSubmit = Boolean(
    submitBlockers.length === 0,
  )
  const submitHelperText = canSubmit ? t("procurement.evaluation.ready_submit", "Ready to submit.") : submitBlockers[0]

  if (!vendor) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex h-[min(94vh,980px)] w-full max-w-[1480px] flex-col overflow-hidden rounded-2xl bg-[#f8fafc] shadow-2xl dark:border dark:border-slate-700/70 dark:bg-slate-950">
        <div className="border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-700/70 dark:bg-slate-950 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-600">
                  {t("procurement.evaluation.title", "Vendor evaluation")}
                </p>
                <Badge value={vendor.ready_for_evaluation ? "ready" : "incomplete"} />
              </div>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">{getVendorName(vendor, t)}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("procurement.evaluation.subtitle", "Review the monthly KPI checklist, publish the score, and save the performance support signal.")}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
              aria-label={t("procurement.evaluation.close", "Close evaluation")}
              title={t("common.close", "Close")}
            >
              <DashboardIcon name="x" className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={onSubmit} className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-5 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_300px]">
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
                <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-700">
                  {draftNotice}
                </div>
              ) : null}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <label className="space-y-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    <span>{t("procurement.evaluation.monitoring_period", "Monitoring Period")}</span>
                    <input
                      type="month"
                      value={form.evaluationPeriod}
                      onChange={(event) => onFormChange("evaluationPeriod", event.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
                      disabled={loading || submitting}
                      required
                    />
                  </label>

                  <div className="space-y-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    <span>{t("procurement.evaluation.flow", "Flow")}</span>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100">
                      {t("procurement.evaluation.monthly", "Monthly evaluation")}
                    </div>
                  </div>

                  <SelectField
                    label={t("procurement.evaluation.review_basis", "Review Basis")}
                    value={form.documentationBasis}
                    onChange={(event) => onFormChange("documentationBasis", event.target.value)}
                    options={DOCUMENTATION_BASIS_OPTIONS}
                    disabled={loading || submitting}
                  />

                  <SelectField
                    label={t("procurement.evaluation.incident", "Incident")}
                    value={form.incidentFlag ? "yes" : "no"}
                    onChange={(event) => onFormChange("incidentFlag", event.target.value === "yes")}
                    options={INCIDENT_OPTIONS}
                    disabled={loading || submitting}
                  />
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 px-4 py-3 dark:border dark:border-slate-700/70 dark:bg-slate-950">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {t("procurement.evaluation.criteria_version", "Criteria Version")}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{activeCriteriaVersion}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3 dark:border dark:border-slate-700/70 dark:bg-slate-950">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {t("procurement.evaluation.review_scope", "Review Scope")}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {activeCriteria.length} {t("procurement.evaluation.kpi_items", "KPI items")}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3 dark:border dark:border-slate-700/70 dark:bg-slate-950">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {t("procurement.evaluation.scoring_version", "Scoring Version")}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {t("procurement.evaluation.category_range", "Category range v1")}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3 dark:border dark:border-slate-700/70 dark:bg-slate-950">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {t("procurement.evaluation.draft_sync", "Draft Sync")}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {t("procurement.evaluation.local_autosave", "Local autosave")}
                    </p>
                  </div>
                </div>

                {needsIncidentSummary ? (
                  <label className="mt-4 block space-y-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    <span>{t("procurement.evaluation.incident_summary", "Incident Summary")}</span>
                    <textarea
                      value={form.incidentSummary}
                      onChange={(event) => onFormChange("incidentSummary", event.target.value)}
                      className="min-h-[100px] w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
                      placeholder={t("procurement.evaluation.incident_placeholder", "Summarize the issue, impact, and current handling.")}
                      disabled={submitting}
                      required={needsIncidentSummary}
                    />
                  </label>
                ) : null}

                {vendor.validation_issues?.length ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                    {vendor.validation_issues.join(" ")}
                  </div>
                ) : null}
              </section>

              <LatestEvaluationPanel evaluation={vendor.latest_evaluation} />

              {loading ? (
                <EmptyState title={t("procurement.evaluation.loading_criteria", "Loading criteria")} detail={t("procurement.evaluation.loading_criteria_desc", "Preparing the logistics KPI checklist.")} />
              ) : null}

              {!loading && activeCriteria.length === 0 ? (
                <EmptyState title={t("procurement.evaluation.no_criteria", "No criteria available")} detail={t("procurement.evaluation.no_criteria_desc", "Evaluation criteria have not been configured yet.")} />
              ) : null}

              {!loading &&
                Object.entries(groupedCriteria).map(([groupName, groupItems], groupIndex) => (
                  <details
                    key={groupName}
                    open={groupIndex < 2}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-700/70">
                      <div>
                        <p className="text-base font-semibold text-slate-950 dark:text-white">{groupName}</p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{groupItems.length} {t("procurement.evaluation.kpi_items", "KPI items")}</p>
                      </div>
                      <DashboardIcon name="chevronRight" className="h-5 w-5 text-slate-400" />
                    </summary>

                    <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                      {groupItems.map((item) => {
                        const itemState = form.items[item.criteria_id] || {}
                        const rawScore = itemState.poin
                        const score = Number(itemState.poin)
                        const guidance = item.scoring_guidance || defaultGuidance(item.criteria_name, t)
                        const sourceHint = t(`procurement.evaluation.source_${String(item.criteria_code || "default").toLowerCase()}`, KPI_SOURCE_HINTS[item.criteria_code] || "Source hint: route log, supporting transport document, or operations review note")
                        const selectedPreset = SCORE_PRESETS.find((preset) => preset.value === itemState.score_category)
                        const scoreIsValid =
                          selectedPreset &&
                          rawScore !== "" &&
                          rawScore != null &&
                          Number.isFinite(score) &&
                          score >= selectedPreset.min &&
                          score <= selectedPreset.max

                        return (
                          <article key={item.criteria_id} className="p-5">
                            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-3">
                                  <p className="font-semibold text-slate-950 dark:text-white">{item.criteria_name}</p>
                                  {item.criteria_domain ? (
                                    <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-100">
                                      {item.criteria_domain}
                                    </span>
                                  ) : null}
                                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                    {t("procurement.evaluation.weight", "Weight")} {item.ahp_weight}
                                  </span>
                                  {item.criteria_version ? (
                                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                      {item.criteria_version}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                                  {item.description || t("procurement.evaluation.no_criteria_description", "No criteria description available.")}
                                </p>
                                <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                                  {sourceHint}
                                </p>
                                <div className="mt-3 rounded-2xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-700 dark:border-sky-300/50 dark:bg-slate-950 dark:text-sky-100">
                                  <span className="font-semibold text-sky-900 dark:text-sky-100">{t("procurement.evaluation.score_rule", "Score rule")}: </span>
                                  {guidance}
                                </div>
                              </div>

                              <div className="space-y-3">
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/70 dark:bg-slate-950">
                                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t("procurement.evaluation.category", "Category")}</p>
                                  <div className="mt-2 grid grid-cols-3 gap-2">
                                    {SCORE_PRESETS.map((preset) => (
                                      <button
                                        key={preset.value}
                                        type="button"
                                        onClick={() => {
                                          onItemChange(item.criteria_id, "score_category", preset.value)
                                          if (!Number.isFinite(score) || score < preset.min || score > preset.max) {
                                            onItemChange(item.criteria_id, "poin", "")
                                          }
                                        }}
                                        disabled={submitting}
                                        className={`min-h-[88px] rounded-xl border px-3 py-3 text-center transition ${
                                          itemState.score_category === preset.value
                                            ? "border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70"
                                            : "border-slate-200 bg-white text-slate-700 hover:border-teal-200 hover:bg-teal-50 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10"
                                        }`}
                                      >
                                        <span className="block text-sm font-semibold">{t(`procurement.evaluation.${preset.value}`, preset.label)}</span>
                                        <span className="mt-1 block text-[11px] font-medium opacity-80">{preset.helper}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                                  <div className="space-y-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                      {t("procurement.evaluation.numeric_score", "Numeric Score")}
                                    </p>
                                    <input
                                      type="number"
                                      min={selectedPreset?.min ?? 0}
                                      max={selectedPreset?.max ?? 100}
                                      value={itemState.poin ?? ""}
                                      onChange={(event) => onItemChange(item.criteria_id, "poin", event.target.value)}
                                      className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
                                      disabled={submitting || !selectedPreset}
                                      placeholder={selectedPreset ? `${selectedPreset.min}-${selectedPreset.max}` : t("procurement.evaluation.choose_category_first", "Choose category first")}
                                      required
                                    />
                                    <p className={`text-xs ${scoreIsValid || !selectedPreset ? "text-slate-400" : "text-rose-600"}`}>
                                      {selectedPreset
                                        ? t("procurement.evaluation.allowed_range", "Allowed range: {min}-{max}", { min: selectedPreset.min, max: selectedPreset.max })
                                        : t("procurement.evaluation.choose_category_before_score", "Choose category before entering a score.")}
                                    </p>
                                  </div>

                                  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                      {t("procurement.evaluation.review_basis", "Review Basis")}
                                    </p>
                                    <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                                      {getDocumentationBasisLabel(form.documentationBasis, t)}
                                    </p>
                                  </div>
                                </div>

                                {itemState.score_category === "follow_up" ? (
                                  <div className="space-y-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                                      {t("procurement.evaluation.follow_up_note", "Follow-up Note")}
                                    </p>
                                    <textarea
                                      value={itemState.tindak_lanjut ?? ""}
                                      onChange={(event) => onItemChange(item.criteria_id, "tindak_lanjut", event.target.value)}
                                      className="min-h-[108px] w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
                                      placeholder={t("procurement.evaluation.follow_up_placeholder", "Explain the issue, impact, and action needed.")}
                                      disabled={submitting}
                                      required
                                    />
                                  </div>
                                ) : (
                                  <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-400">
                                    {itemState.score_category === "acceptable"
                                      ? t("procurement.evaluation.optional_minor_note", "Optional note for a minor gap.")
                                      : t("procurement.evaluation.no_note_strong", "No note needed for a strong result.")}
                                  </div>
                                )}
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
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                  {t("procurement.evaluation.vendor_readiness", "Vendor readiness")}
                </p>
                <div className="mt-4 space-y-3">
                  {[
                    [t("procurement.evaluation.profile_fleet_complete", "Profile and fleet setup complete"), vendor.profile_complete],
                    [t("procurement.evaluation.documents_uploaded", "Required logistics documents uploaded"), vendor.required_documents_uploaded],
                    [t("procurement.evaluation.documents_verified", "Transport documents verified"), vendor.documents_approved],
                    [t("procurement.evaluation.route_eval_ready", "Ready for route service evaluation"), vendor.ready_for_evaluation],
                  ].map(([label, done]) => (
                    <div key={label} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3 dark:border dark:border-slate-700/70 dark:bg-slate-950">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
                      <Badge value={done ? "ready" : "incomplete"} />
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {t("procurement.evaluation.review_completion", "Review completion")}
                  </p>
                  <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">{completionRatio}%</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {t("procurement.evaluation.review_completion_desc", "Based on valid scores across all active KPI items.")}
                  </p>
                  {invalidItems.length ? (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                      {invalidItems[0].item.criteria_name}: {invalidItems[0].issue}
                    </div>
                  ) : null}
                </div>
              </section>
            </div>
          </div>

          <div className="sticky bottom-0 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-700/70 dark:bg-slate-950 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {submitHelperText}
              </p>
              <div className="flex flex-wrap gap-3 pr-0 lg:pr-28">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
                >
                  {t("common.cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={loading || submitting || !canSubmit}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-transparent dark:text-teal-100 dark:hover:bg-teal-400/10"
                  title={canSubmit ? t("procurement.evaluation.submit", "Submit evaluation") : submitHelperText}
                >
                  <DashboardIcon name="check" className="h-4 w-4" />
                  {submitting ? t("procurement.evaluation.saving", "Saving Evaluation...") : t("procurement.evaluation.submit", "Submit Evaluation")}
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
  const { t, language } = usePreferences()
  const [allVendors, setAllVendors] = useState([])
  const [criteria, setCriteria] = useState([])
  const [rankings, setRankings] = useState([])
  const [summary, setSummary] = useState(null)
  const [pageData, setPageData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [drawerError, setDrawerError] = useState("")
  const [success, setSuccess] = useState("")
  const [draftNotice, setDraftNotice] = useState("")
  const [activeVendor, setActiveVendor] = useState(null)
  const [search, setSearch] = useState("")
  const [readinessFilter, setReadinessFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [form, setForm] = useState({
    evaluationPeriod: getCurrentMonthValue(),
    documentationBasis: "documented_records",
    incidentFlag: false,
    incidentSummary: "",
    items: {},
  })

  const loadPage = useCallback(async (targetPage = page) => {
    setLoading(true)
    setError("")

    try {
      const [vendorData, criteriaData, rankingData, summaryData] = await Promise.all([
        listVendorsPage({
          page: targetPage,
          pageSize: MONTHLY_PAGE_SIZE,
          search: search.trim() || undefined,
          selectedOnly: true,
          ready:
            readinessFilter === "ready"
              ? true
              : readinessFilter === "incomplete"
              ? false
              : undefined,
        }),
        getEvaluationCriteria(),
        getVendorEvaluationRanking().catch(() => []),
        getVendorDashboardSummary().catch(() => null),
      ])

      setAllVendors(vendorData.items || [])
      setPageData(vendorData)
      setCriteria(criteriaData)
      setRankings(rankingData)
      setSummary(summaryData)
      setForm((current) => ({
        ...current,
        items: buildItemState(criteriaData, current.items),
      }))
    } catch (nextError) {
      setError(nextError.message)
      setAllVendors([])
      setPageData(null)
      setCriteria([])
      setRankings([])
      setSummary(null)
    } finally {
      setLoading(false)
    }
  }, [page, readinessFilter, search])

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadPage(page)
    }, 200)
    return () => clearTimeout(timeoutId)
  }, [loadPage, page])

  useEffect(() => {
    setPage(1)
  }, [search, readinessFilter])

  const latestByVendorId = useMemo(() => {
    return rankings.reduce((accumulator, item) => {
      if (!accumulator[item.vendor_id]) {
        accumulator[item.vendor_id] = item
      }
      return accumulator
    }, {})
  }, [rankings])

  const filteredVendors = allVendors
  const pagedVendors = filteredVendors
  const totalPages = Math.max(1, pageData?.total_pages || 1)

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const evaluationSummary = summary?.evaluations || {}
  const vendorSummary = summary?.vendors || {}
  const readyCount = vendorSummary.ready_for_evaluation ?? allVendors.filter((vendor) => vendor.ready_for_evaluation).length
  const pendingCount = vendorSummary.pending ?? allVendors.filter((vendor) => vendor.status === "pending").length
  const evaluatedCount = evaluationSummary.evaluated_count ?? rankings.length
  const averageScore = evaluationSummary.average_score ?? (
    rankings.length
      ? Number((rankings.reduce((sum, item) => sum + Number(item.total_score || 0), 0) / rankings.length).toFixed(1))
      : 0
  )
  const evaluationBlockers = [
    !readyCount ? t("procurement.evaluation.snapshot_no_ready", "no vendor ready for evaluation") : "",
    pendingCount ? t("procurement.evaluation.snapshot_pending", "{count} vendor(s) pending verification", { count: pendingCount }) : "",
    activeVendor && !activeVendor.ready_for_evaluation ? t("procurement.evaluation.snapshot_active_not_ready", "active vendor is not ready for evaluation") : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : activeVendor ? "evaluation drawer open" : evaluationBlockers[0] || "ready",
    },
    visibleActions: [
      t("procurement.evaluation.search", "Search logistics vendor"),
      t("procurement.evaluation.filter_readiness", "Filter readiness"),
      activeVendor ? t("procurement.evaluation.submit", "Submit evaluation") : "",
      activeVendor ? t("procurement.evaluation.close", "Close evaluation drawer") : "",
    ].filter(Boolean),
    summaryCards: [
      { label: t("procurement.evaluation.ready_vendors", "Ready Logistics Vendors"), value: readyCount },
      { label: t("procurement.evaluation.evaluated", "Evaluated"), value: evaluatedCount },
      { label: t("procurement.evaluation.average_kpi", "Average Logistics KPI"), value: averageScore || "-" },
      { label: t("procurement.evaluation.pending_verification", "Pending Verification"), value: pendingCount },
    ],
    pageData: {
      readyForEvaluation: readyCount,
      averageScore,
      activeVendor: activeVendor?.company_name || activeVendor?.name || "",
      evaluationDrawer: activeVendor ? "open" : "closed",
      filters: { search: search.trim(), readinessFilter },
      readinessBlockers: evaluationBlockers,
      nextRecommendedStep: activeVendor
        ? activeVendor.ready_for_evaluation ? t("procurement.evaluation.next_complete_scores", "Complete KPI scores and submit evaluation") : t("procurement.evaluation.next_resolve_readiness", "Resolve vendor readiness blockers before evaluation")
        : readyCount ? t("procurement.evaluation.next_open_ready", "Open a ready vendor evaluation drawer") : t("procurement.evaluation.next_complete_review", "Complete vendor review and document approval first"),
    },
  })

  useEffect(() => {
    if (!activeVendor?.id) {
      return
    }

    saveDraft(activeVendor.id, form)
  }, [activeVendor, form])

  function openEvaluation(vendor) {
    setActiveVendor(vendor)
    setDrawerError("")
    setSuccess("")
    const savedDraft = loadDraft(vendor.id)
    if (savedDraft?.items) {
      setForm({
        evaluationPeriod: savedDraft.evaluationPeriod || getCurrentMonthValue(),
        documentationBasis: savedDraft.documentationBasis || "documented_records",
        incidentFlag: Boolean(savedDraft.incidentFlag),
        incidentSummary: savedDraft.incidentSummary || "",
        items: buildItemState(criteria, savedDraft.items),
      })
      setDraftNotice(t("procurement.evaluation.draft_restored", "Draft restored from autosave."))
      return
    }

    setDraftNotice("")
    setForm({
      evaluationPeriod: getCurrentMonthValue(),
      documentationBasis: "documented_records",
      incidentFlag: false,
      incidentSummary: "",
      items: buildItemState(criteria),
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
    setForm((current) => {
      if (field === "incidentFlag" && !value) {
        return {
          ...current,
          incidentFlag: false,
          incidentSummary: "",
        }
      }

      return { ...current, [field]: value }
    })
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
      setDrawerError(t("procurement.evaluation.vendor_not_ready", "Vendor is not ready for evaluation."))
      return
    }

    setSubmitting(true)
    setDrawerError("")
    setSuccess("")

    try {
      const activeCriteria = getMonthlyCriteria(criteria)
      const payload = {
        evaluation_period: form.evaluationPeriod,
        assessment_type: "monthly",
        documentation_basis: form.documentationBasis,
        incident_flag: Boolean(form.incidentFlag),
        incident_summary: form.incidentFlag ? form.incidentSummary?.trim() || null : null,
        items: activeCriteria.map((item) => ({
          criteria_id: item.criteria_id,
          score_category: form.items[item.criteria_id]?.score_category,
          poin: Number(form.items[item.criteria_id]?.poin || 0),
          tindak_lanjut: form.items[item.criteria_id]?.tindak_lanjut?.trim() || null,
        })),
      }

      const result = await createVendorEvaluation(activeVendor.id, payload)
      const [vendorData, rankingData, summaryData] = await Promise.all([
        listVendorsPage({
          page,
          pageSize: MONTHLY_PAGE_SIZE,
          search: search.trim() || undefined,
          selectedOnly: true,
          ready:
            readinessFilter === "ready"
              ? true
              : readinessFilter === "incomplete"
              ? false
              : undefined,
        }),
        getVendorEvaluationRanking(),
        getVendorDashboardSummary(),
      ])

      setAllVendors(vendorData.items || [])
      setPageData(vendorData)
      setRankings(rankingData)
      setSummary(summaryData)
      setSuccess(t("procurement.evaluation.saved", "Evaluation saved for {vendor} with score {score}.", { vendor: result.vendor_name, score: result.total_score }))
      clearDraft(activeVendor.id)
      setDraftNotice("")
      setForm((current) => ({
        ...current,
        incidentFlag: false,
        incidentSummary: "",
        items: buildItemState(criteria),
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
                {t("procurement.evaluation.title", "Evaluation")}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                {t("procurement.evaluation.choose_vendor", "Choose a vendor to evaluate")}
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                {t("procurement.evaluation.page_desc", "Evaluate logistics partners using simplified KPI scoring, while the performance category remains a supporting signal after each review is published.")}
          </p>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <StatStrip vendors={allVendors} rankings={rankings} summary={summary} />

        <section className="rounded-lg border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xl font-semibold text-slate-950">{t("procurement.evaluation.queue_title", "Vendor evaluation queue — operational vendors only")}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {t("procurement.evaluation.queue_desc", "Monthly KPI assessment for vendors currently selected or kept as backup. Vendors that are not yet selected do not appear here — visit Ranking & Recommendation to select vendors first.")}
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex h-11 min-w-[260px] items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4">
                  <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t("procurement.evaluation.search", "Search logistics vendor")}
                    className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                  />
                </div>

                <select
                  value={readinessFilter}
                  onChange={(event) => setReadinessFilter(event.target.value)}
                  className="h-11 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none transition focus:border-teal-500"
                >
                  <option value="all">{t("procurement.evaluation.all_readiness", "All readiness")}</option>
                  <option value="ready">{t("procurement.evaluation.ready_only", "Ready only")}</option>
                  <option value="incomplete">{t("procurement.evaluation.need_setup", "Need setup")}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead className="bg-slate-50 text-sm text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">{t("procurement.evaluation.vendor_name", "Vendor Name")}</th>
                  <th className="px-6 py-4 font-semibold">{t("common.status", "Status")}</th>
                  <th className="px-6 py-4 font-semibold">{t("procurement.evaluation.latest_score", "Latest Score")}</th>
                  <th className="px-6 py-4 font-semibold">{t("procurement.evaluation.next_risk", "Next-Period Risk")}</th>
                  <th className="px-6 py-4 font-semibold">{t("procurement.evaluation.latest_evaluation", "Latest Evaluation")}</th>
                  <th className="px-6 py-4 text-right font-semibold">{t("common.action", "Action")}</th>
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
                        title={t("procurement.evaluation.no_match", "No vendors match this view")}
                        detail={t("procurement.evaluation.no_match_desc", "Adjust the search or readiness filter to show more vendors.")}
                      />
                    </td>
                  </tr>
                ) : (
                  pagedVendors.map((vendor) => {
                    const latest = latestByVendorId[vendor.id] || vendor.latest_evaluation
                    const capability = vendor.capability

                    return (
                      <tr key={vendor.id} className="transition hover:bg-slate-50">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-sm font-semibold text-teal-700">
                              {getVendorName(vendor, t).slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-950">{getVendorName(vendor, t)}</p>
                              <p className="mt-1 truncate text-xs text-slate-400">
                                {capability?.service_type || t("procurement.evaluation.capability_not_set", "Logistics service capability not set")}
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
                            {latest?.criteria_version || t("procurement.evaluation.no_criteria_version", "No criteria version yet")}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <Badge value={latest?.ml_prediction || latest?.status || t("common.pending", "Pending")} type="category" />
                          <p className="mt-1 text-xs text-slate-400">
                            {latest?.ml_probability != null ? t("procurement.evaluation.probability_value", "{value}% probability", { value: Math.round(Number(latest.ml_probability) * 100) }) : t("procurement.evaluation.awaiting_prediction", "Awaiting first prediction")}
                          </p>
                        </td>
                        <td className="px-6 py-4">{formatDate(latest?.created_at, language)}</td>
                        <td className="px-6 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEvaluation(vendor)}
                            disabled={!vendor.ready_for_evaluation}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                            title={
                              vendor.ready_for_evaluation
                                ? t("procurement.evaluation.evaluate_vendor", "Evaluate vendor")
                                : t("procurement.evaluation.complete_before_evaluation", "Complete fleet profile, documents, and approval before evaluation")
                            }
                          >
                            <DashboardIcon name="clipboard" className="h-4 w-4" />
                            {t("procurement.evaluation.evaluate", "Evaluate")}
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <ApprovalPagination
            page={page}
            totalPages={totalPages}
            total={pageData?.total || filteredVendors.length}
            pageSize={MONTHLY_PAGE_SIZE}
            loading={loading}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => Math.min(totalPages, current + 1))}
          />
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

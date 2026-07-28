import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import { ApprovalPagination } from "../../components/admin/ApprovalWorkspace"
import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { formatQualificationLabel, formatSelectionLabel } from "../../components/admin/vendorReviewUtils"
import { decideVendorSelection, getVendorDashboardSummary, listVendorsPage } from "../../lib/vendorsApi"

const ACTION_OPTIONS = [
  { value: "preferred", label: "Select Vendor", tone: "emerald", icon: "check" },
  { value: "consider_with_caution", label: "Set as Backup", tone: "amber", icon: "layers" },
  { value: "not_recommended", label: "Not Selected", tone: "rose", icon: "x" },
]

const ACTION_TONE_CLASSES = {
  emerald: {
    active: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-300/70 dark:bg-emerald-400/10 dark:text-emerald-100",
    idle: "border-slate-200 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-emerald-300/40 dark:hover:bg-emerald-400/10",
  },
  amber: {
    active: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-300/70 dark:bg-amber-400/10 dark:text-amber-100",
    idle: "border-slate-200 text-slate-500 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-amber-300/40 dark:hover:bg-amber-400/10",
  },
  rose: {
    active: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-300/70 dark:bg-rose-400/10 dark:text-rose-100",
    idle: "border-slate-200 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-300/40 dark:hover:bg-rose-400/10",
  },
}

const ACTION_CURRENT_LABELS = {
  preferred: "Already selected",
  consider_with_caution: "Already backup",
  not_recommended: "Already not selected",
}

const RISK_FILTERS = [
  { value: "all", label: "All risk levels" },
  { value: "low", label: "Low risk" },
  { value: "medium", label: "Medium risk" },
  { value: "high", label: "High risk" },
]

const RECOMMENDATION_FILTERS = [
  { value: "all", label: "All recommendations" },
  { value: "preferred", label: "Preferred" },
  { value: "consider_with_caution", label: "Caution" },
  { value: "not_recommended", label: "Not recommended" },
  { value: "pending", label: "Belum diputuskan" },
]

function Badge({ value, tone = "slate" }) {
  const tones = {
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
    amber: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
    rose: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
    violet: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-400/10 dark:text-violet-100 dark:ring-violet-300/30",
    slate: "bg-slate-50 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  }
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ${tones[tone] || tones.slate}`}>
      {value || "-"}
    </span>
  )
}

function formatCurrencyRange(min, max, language, t) {
  if (min == null || max == null) return t("procurement.recommendations.price_not_set", "Price not set")
  const locale = language === "id" ? "id-ID" : "en-US"
  return `IDR ${Number(min).toLocaleString(locale)} - ${Number(max).toLocaleString(locale)}`
}

function getSelectionTone(status) {
  if (status === "preferred") return "emerald"
  if (status === "consider_with_caution") return "amber"
  if (status === "not_recommended") return "rose"
  return "slate"
}

function getRiskTone(label) {
  if (label === "low") return "emerald"
  if (label === "medium") return "amber"
  if (label === "high") return "rose"
  return "slate"
}

function getSelectionStatusHint(status, t) {
  if (status === "preferred") return t("procurement.recommendations.hint_preferred", "Operational primary vendor")
  if (status === "consider_with_caution") return t("procurement.recommendations.hint_backup", "Available as backup")
  if (status === "not_recommended") return t("procurement.recommendations.hint_not_selected", "Selection cancelled")
  return t("procurement.recommendations.hint_pending", "Waiting selection decision")
}

function getActionTitle(option, currentStatus, t) {
  if (currentStatus === option.value) return t(`procurement.recommendations.current_${option.value}`, ACTION_CURRENT_LABELS[option.value] || `${option.label} (current)`)
  if (option.value === "preferred") return currentStatus ? t("procurement.recommendations.move_selected", "Move to Selected") : t("procurement.recommendations.select_vendor", option.label)
  if (option.value === "consider_with_caution") return currentStatus === "preferred" ? t("procurement.recommendations.move_backup", "Move to Backup") : t("procurement.recommendations.set_backup", option.label)
  if (option.value === "not_recommended") return currentStatus ? t("procurement.recommendations.cancel_selection", "Cancel Selection") : t("procurement.recommendations.not_selected", option.label)
  return option.label
}

function ConfirmSelectionModal({ open, vendor, action, note, setNote, onClose, onConfirm, loading, error }) {
  const { t } = usePreferences()
  if (!open || !vendor) return null

  const cfg = {
    preferred: {
      title: t("procurement.recommendations.confirm_select_title", "Confirm Vendor Selection"),
      desc: t("procurement.recommendations.confirm_select_desc", "This vendor will enter the active operational pool as the primary vendor."),
      cta: t("procurement.recommendations.confirm_select", "Confirm Select"),
      btn: "bg-emerald-600 hover:bg-emerald-700",
    },
    consider_with_caution: {
      title: t("procurement.recommendations.confirm_backup_title", "Set Vendor as Backup"),
      desc: t("procurement.recommendations.confirm_backup_desc", "This vendor will be available as a backup and activated only when needed."),
      cta: t("procurement.recommendations.confirm_backup", "Confirm Backup"),
      btn: "bg-amber-600 hover:bg-amber-700",
    },
    not_recommended: {
      title: t("procurement.recommendations.confirm_not_selected_title", "Mark as Not Selected"),
      desc: t("procurement.recommendations.confirm_not_selected_desc", "The vendor will be marked as not selected for this selection round."),
      cta: t("procurement.recommendations.confirm_not_selected", "Confirm Not Selected"),
      btn: "bg-rose-600 hover:bg-rose-700",
    },
  }[action] || {}

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 py-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{cfg.title}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{cfg.desc}</p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950/40">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("procurement.recommendations.vendor", "Vendor")}</p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{vendor.company_name || vendor.name}</p>
          <div className="mt-2 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>{t("procurement.recommendations.selection_score", "Selection Score")}: <span className="font-semibold text-slate-700 dark:text-slate-200">{vendor.selection_score ?? "-"}</span></span>
            <span>{t("procurement.recommendations.risk", "Risk")}: <span className="font-semibold text-slate-700 dark:text-slate-200">{t(`risk.${vendor.onboarding_risk_label}`, vendor.onboarding_risk_label || "-")}</span></span>
          </div>
        </div>

        <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-200">
          {t("procurement.recommendations.note_optional", "Note (optional)")}
        </label>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t("procurement.recommendations.note_placeholder", "Note for the audit trail (decision reason, special conditions, etc.)...")}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
        />

        {error ? (
          <div className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100">
            {error}
          </div>
        ) : null}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${cfg.btn}`}
          >
            {loading ? t("common.saving", "Saving...") : cfg.cta}
          </button>
        </div>
      </div>
    </div>
  )
}

function SortHeader({ label, direction, onClick }) {
  const { t } = usePreferences()
  const indicator = direction === "asc" ? "▲" : direction === "desc" ? "▼" : "⇅"
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 text-left font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
      title={t("procurement.recommendations.sort_hint", "Click to sort")}
    >
      {label}
      <span className="text-xs text-slate-400">{indicator}</span>
    </button>
  )
}

export default function VendorRecommendations() {
  const navigate = useNavigate()
  const { t, language } = usePreferences()
  const [vendors, setVendors] = useState([])
  const [summaryData, setSummaryData] = useState(null)
  const [pageData, setPageData] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [selectionBusy, setSelectionBusy] = useState("")
  const [error, setError] = useState("")

  // Toolbar state
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [filterRisk, setFilterRisk] = useState("all")
  const [filterRecommendation, setFilterRecommendation] = useState("all")
  const [sortDirection, setSortDirection] = useState("desc")

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState(null)
  const [confirmError, setConfirmError] = useState("")
  const [confirmNote, setConfirmNote] = useState("")

  // Debounce search input
  useEffect(() => {
    const id = setTimeout(() => setSearch(searchInput.trim()), 350)
    return () => clearTimeout(id)
  }, [searchInput])

  // Reset to first page whenever the search query changes
  useEffect(() => {
    setPage(1)
  }, [search])

  useEffect(() => {
    let active = true

    async function loadResults() {
      try {
        setLoading(true)
        const data = await listVendorsPage({
          page,
          pageSize: 20,
          qualifiedOnly: true,
          search: search || undefined,
        })
        if (!active) return
        setPageData(data)
        setVendors(data.items || [])
        setError("")
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : t("procurement.recommendations.load_failed", "Failed to load vendor selection data."))
        setPageData(null)
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadResults()
    return () => {
      active = false
    }
  }, [page, search, t])

  useEffect(() => {
    let active = true

    async function loadSummary() {
      try {
        const data = await getVendorDashboardSummary()
        if (!active) return
        setSummaryData(data)
      } catch {
        if (!active) return
        setSummaryData(null)
      }
    }

    void loadSummary()
    return () => {
      active = false
    }
  }, [])

  const tableVendors = useMemo(() => {
    let result = vendors.filter((vendor) => (
      vendor.status === "approved" &&
      ["qualified", "qualified_with_note"].includes(vendor.qualification_status)
    ))

    if (filterRisk !== "all") {
      result = result.filter((v) => (v.onboarding_risk_label || "").toLowerCase() === filterRisk)
    }
    if (filterRecommendation !== "all") {
      if (filterRecommendation === "pending") {
        result = result.filter((v) => !v.selection_status)
      } else {
        result = result.filter((v) => v.selection_status === filterRecommendation)
      }
    }

    if (sortDirection) {
      const dir = sortDirection === "desc" ? -1 : 1
      result = [...result].sort((a, b) => dir * ((Number(a.selection_score) || 0) - (Number(b.selection_score) || 0)))
    }

    return result
  }, [vendors, filterRisk, filterRecommendation, sortDirection])

  const selectionSummary = summaryData?.selection || {}
  const qualifiedCount = selectionSummary.qualified_candidates ?? 0
  const selectedCount = selectionSummary.preferred ?? 0
  const cautionCount = selectionSummary.consider_with_caution ?? 0
  const topVendor = selectionSummary.top_candidate
  const hasActiveFilter =
    Boolean(search) ||
    filterRisk !== "all" ||
    filterRecommendation !== "all"

  const selectionBlockers = [
    !qualifiedCount ? t("procurement.recommendations.snapshot_no_qualified", "no qualified vendors ready for recommendation") : "",
    !selectedCount && qualifiedCount ? t("procurement.recommendations.snapshot_none_selected", "qualified vendors exist but no selected vendor yet") : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : selectionBlockers[0] || "ready",
    },
    visibleActions: [
      t("procurement.recommendations.review_detail", "Review vendor detail"),
      t("procurement.recommendations.compare_candidates", "Compare qualified candidates"),
      t("procurement.recommendations.open_review", "Open procurement vendor review"),
    ],
    summaryCards: [
      { label: t("procurement.recommendations.qualified_candidates", "Qualified Candidates"), value: qualifiedCount },
      { label: t("procurement.recommendations.selected_vendors", "Selected Vendors"), value: selectedCount },
      { label: t("procurement.recommendations.backup_vendors", "Backup Vendors"), value: cautionCount },
      { label: t("procurement.recommendations.top_candidate", "Top Candidate"), value: topVendor?.name || "-" },
    ],
    pageData: {
      qualifiedCandidates: qualifiedCount,
      selectedVendors: selectedCount,
      backupVendors: cautionCount,
      topCandidate: topVendor?.name || "",
      readinessBlockers: selectionBlockers,
      nextRecommendedStep: qualifiedCount
        ? t("procurement.recommendations.next_review", "Review candidate details before shortlisting; recommendation is decision support")
        : t("procurement.recommendations.next_qualify", "Complete vendor qualification before using recommendations"),
    },
  })

  function openConfirm(vendor, action) {
    setConfirmAction({ vendor, action })
    setConfirmError("")
    setConfirmNote("")
  }

  function closeConfirm() {
    setConfirmAction(null)
    setConfirmError("")
    setConfirmNote("")
  }

  function toggleSort() {
    setSortDirection((current) => (current === "desc" ? "asc" : current === "asc" ? null : "desc"))
  }

  function resetFilters() {
    setSearchInput("")
    setFilterRisk("all")
    setFilterRecommendation("all")
  }

  async function handleConfirmDecision() {
    if (!confirmAction) return
    const { vendor, action } = confirmAction
    const trimmedNote = confirmNote.trim()
    setSelectionBusy(`${vendor.id}:${action}`)
    setConfirmError("")

    try {
      await decideVendorSelection(vendor.id, {
        selection_status: action,
        reason: trimmedNote || undefined,
      })
      const data = await listVendorsPage({
        page,
        pageSize: 20,
        qualifiedOnly: true,
        search: search || undefined,
      })
      setPageData(data)
      setVendors(data.items || [])
      const nextSummary = await getVendorDashboardSummary({ force: true })
      setSummaryData(nextSummary)
      closeConfirm()
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : t("procurement.recommendations.save_failed", "Failed to save vendor selection decision."))
    } finally {
      setSelectionBusy("")
    }
  }

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">{t("procurement.recommendations.title", "Ranking & Recommendation")}</h1>
          <p className="mt-3 max-w-3xl text-slate-500 dark:text-slate-400">
            {t("procurement.recommendations.subtitle", "Compare vendors that already passed Vendor Review. Use the score, risk, and recommendation output to select the main vendor, set a backup, or mark a qualified vendor as not selected.")}
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-sm text-slate-400">{t("procurement.recommendations.qualified_candidates", "Qualified Candidates")}</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">{qualifiedCount}</p>
          </div>
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-sm text-slate-400">{t("procurement.recommendations.selected_vendors", "Selected Vendors")}</p>
            <p className="mt-2 text-3xl font-semibold text-emerald-700">{selectedCount}</p>
          </div>
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-sm text-slate-400">{t("procurement.recommendations.backup_vendors", "Backup Vendors")}</p>
            <p className="mt-2 text-3xl font-semibold text-amber-700">{cautionCount}</p>
          </div>
          <div className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-sm text-slate-400">{t("procurement.recommendations.top_candidate", "Top Candidate")}</p>
            <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{topVendor?.name || "-"}</p>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100">
            {error}
          </div>
        ) : null}

        <section className="rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex-1">
              <label className="sr-only" htmlFor="vendor-search">{t("procurement.recommendations.search", "Search vendors")}</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                </span>
                <input
                  id="vendor-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t("procurement.recommendations.search_placeholder", "Search vendor name, contact, or email...")}
                  className="w-full rounded-lg border border-slate-300 bg-white px-9 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title={t("procurement.recommendations.clear_search", "Clear search")}
                  >
                    ✕
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={filterRisk}
                onChange={(e) => setFilterRisk(e.target.value)}
                title={t("procurement.recommendations.filter_risk", "Filter by risk level")}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                {RISK_FILTERS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(`procurement.recommendations.risk_${opt.value}`, opt.label)}</option>
                ))}
              </select>

              <select
                value={filterRecommendation}
                onChange={(e) => setFilterRecommendation(e.target.value)}
                title={t("procurement.recommendations.filter_status", "Filter by recommendation status")}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                {RECOMMENDATION_FILTERS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(`vendor.selection_recommendation.${opt.value}`, opt.label)}</option>
                ))}
              </select>

              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  title={t("procurement.recommendations.reset_filters", "Reset all filters")}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10"
                >
                  {t("procurement.recommendations.reset", "Reset")}
                </button>
              ) : null}
            </div>
          </div>

          {hasActiveFilter ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {t("procurement.recommendations.showing", "Showing")} {tableVendors.length} {t("common.of", "of")} {vendors.length} {t("procurement.recommendations.page_count_suffix", "vendors on this page after filters.")}
            </p>
          ) : null}
        </section>

        <section className="overflow-hidden rounded-[32px] border border-slate-200/80 bg-white shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="overflow-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.vendor", "Vendor")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.coverage", "Coverage")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.capability", "Capability")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.commercial_offer", "Commercial Offer")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.qualification", "Qualification")}</th>
                  <th className="px-3 py-3.5 font-semibold">
                    <SortHeader label={t("procurement.recommendations.selection_score", "Selection Score")} direction={sortDirection} onClick={toggleSort} />
                  </th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.risk", "Risk")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.recommendation", "Recommendation")}</th>
                  <th className="px-3 py-3.5 font-semibold">{t("procurement.recommendations.action", "Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-700/70 dark:text-slate-300">
                {loading ? (
                  <tr>
                    <td className="px-3 py-12 text-center text-sm text-slate-500" colSpan={9}>
                      <div className="flex flex-col items-center gap-2">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-teal-500" />
                        {t("procurement.recommendations.loading", "Loading vendor selection data...")}
                      </div>
                    </td>
                  </tr>
                ) : null}
                {!loading && tableVendors.length === 0 ? (
                  <tr>
                    <td className="px-3 py-12 text-center text-sm text-slate-500" colSpan={9}>
                      <div className="mx-auto max-w-md space-y-2">
                        <DashboardIcon name="clipboard" className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="text-base font-semibold text-slate-600 dark:text-slate-300">
                          {hasActiveFilter ? t("procurement.recommendations.no_filter_match", "No vendors match these filters") : t("procurement.recommendations.no_qualified", "No qualified vendors are available for selection")}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {hasActiveFilter
                            ? t("procurement.recommendations.no_filter_match_desc", "Change the search or filters, or select Reset to view all vendors.")
                            : t("procurement.recommendations.no_qualified_desc", "Complete Vendor Review first so vendors can pass qualification.")}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : null}
                {tableVendors.map((item) => {
                  const isSelected = item.selection_status === "preferred"
                  const isBackup = item.selection_status === "consider_with_caution"
                  const rowHighlight = isSelected
                    ? "bg-emerald-50/75 shadow-[inset_4px_0_0_#10b981] dark:bg-emerald-400/10 dark:shadow-[inset_4px_0_0_rgba(52,211,153,0.75)]"
                    : isBackup
                    ? "bg-amber-50/75 shadow-[inset_4px_0_0_#f59e0b] dark:bg-amber-400/10 dark:shadow-[inset_4px_0_0_rgba(251,191,36,0.75)]"
                    : ""
                  const selectionHint = getSelectionStatusHint(item.selection_status, t)
                  return (
                    <tr key={item.id} className={rowHighlight}>
                      <td className="px-3 py-3.5">
                        <div className="flex items-start gap-2">
                          {isSelected ? <span title={t("procurement.recommendations.selected", "Selected")} className="mt-0.5 text-emerald-500">●</span> : null}
                          {isBackup ? <span title={t("procurement.recommendations.backup", "Backup")} className="mt-0.5 text-amber-500">●</span> : null}
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">{item.company_name || item.name}</p>
                            <p className="text-xs text-slate-400">{item.email || "-"}</p>
                            {item.selection_status ? (
                              <p className={`mt-1 text-xs font-semibold ${isSelected ? "text-emerald-700 dark:text-emerald-200" : isBackup ? "text-amber-700 dark:text-amber-200" : "text-rose-700 dark:text-rose-200"}`}>
                                {selectionHint}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 max-w-[140px]">
                        <p className="line-clamp-2 text-sm">{item.service_coverage || "-"}</p>
                      </td>
                      <td className="px-3 py-3.5 max-w-[140px]">
                        <p className="truncate">{item.capability?.vehicle_type || "-"}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{item.capability?.service_type || "-"}</p>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <p className="font-semibold text-slate-900 dark:text-white">{formatCurrencyRange(item.price_range_min, item.price_range_max, language, t)}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{item.pricing_model || "-"}</p>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <Badge value={t(`vendor.qualification.${item.qualification_status || "pending"}`, formatQualificationLabel(item.qualification_status))} tone={item.qualification_status === "qualified" ? "emerald" : "amber"} />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap font-semibold text-slate-900 dark:text-white">{item.selection_score ?? "-"}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <Badge
                          value={
                            item.onboarding_risk_probability != null
                              ? `${Math.round(Number(item.onboarding_risk_probability) * 100)}% ${t(`risk.${item.onboarding_risk_label}`, item.onboarding_risk_label || "")}`.trim()
                              : "-"
                          }
                          tone={getRiskTone(item.onboarding_risk_label)}
                        />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="space-y-1">
                          <Badge value={t(`vendor.selection_recommendation.${item.selection_status || "pending"}`, formatSelectionLabel(item.selection_status))} tone={getSelectionTone(item.selection_status)} />
                          <p className="text-xs font-medium text-slate-400 dark:text-slate-500">{selectionHint}</p>
                        </div>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-1">
                          {ACTION_OPTIONS.map((option) => {
                            const isCurrent = item.selection_status === option.value
                            const toneCls = ACTION_TONE_CLASSES[option.tone] || ACTION_TONE_CLASSES.emerald
                            const actionTitle = getActionTitle(option, item.selection_status, t)
                            return (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() => {
                                  if (!isCurrent) openConfirm(item, option.value)
                                }}
                                disabled={Boolean(selectionBusy)}
                                aria-label={actionTitle}
                                aria-pressed={isCurrent}
                                title={actionTitle}
                                className={`group relative inline-flex h-8 w-8 items-center justify-center rounded-md border transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${isCurrent ? `${toneCls.active} cursor-default ring-2 ring-inset ring-current/15` : toneCls.idle}`}
                              >
                                <DashboardIcon name={option.icon} className="h-3.5 w-3.5" />
                                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 dark:bg-slate-700">
                                  {actionTitle}
                                </span>
                              </button>
                            )
                          })}
                          <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                          <button
                            type="button"
                            onClick={() => navigate(`/procurement/vendors/${item.id}`)}
                            aria-label={t("procurement.recommendations.open_review", "Open Vendor Review")}
                            title={t("procurement.recommendations.open_review", "Open Vendor Review")}
                            className="group relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-teal-200 text-teal-700 transition-all duration-150 hover:bg-teal-50 dark:border-teal-300/70 dark:text-teal-100 dark:hover:bg-teal-400/10"
                          >
                            <DashboardIcon name="clipboard" className="h-3.5 w-3.5" />
                            <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 dark:bg-slate-700">
                              {t("procurement.recommendations.open_review", "Open Vendor Review")}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <ApprovalPagination
            page={pageData?.page || page}
            totalPages={pageData?.total_pages || 0}
            total={pageData?.total || 0}
            pageSize={pageData?.page_size || 20}
            loading={loading}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => Math.min(pageData?.total_pages || current, current + 1))}
          />
        </section>
      </div>

      <ConfirmSelectionModal
        open={Boolean(confirmAction)}
        vendor={confirmAction?.vendor}
        action={confirmAction?.action}
        note={confirmNote}
        setNote={setConfirmNote}
        onClose={closeConfirm}
        onConfirm={handleConfirmDecision}
        loading={Boolean(selectionBusy)}
        error={confirmError}
      />
    </ProcurementLayout>
  )
}

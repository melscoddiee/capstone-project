import { useMemo, useState } from "react"

import DashboardIcon from "../../components/layout/DashboardIcon"

const CATEGORY_STYLES = {
  Good: {
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200",
    panel: "border-emerald-100 bg-emerald-50 dark:border-emerald-400/20 dark:bg-emerald-400/10",
    text: "text-emerald-700 dark:text-emerald-200",
    accent: "emerald",
  },
  Average: {
    badge: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200",
    panel: "border-amber-100 bg-amber-50 dark:border-amber-400/20 dark:bg-amber-400/10",
    text: "text-amber-700 dark:text-amber-200",
    accent: "amber",
  },
  Poor: {
    badge: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200",
    panel: "border-rose-100 bg-rose-50 dark:border-rose-400/20 dark:bg-rose-400/10",
    text: "text-rose-700 dark:text-rose-200",
    accent: "rose",
  },
}

const EMPTY_RESULT = {
  evaluation_status: "Under Review",
  performance_category: null,
  ml_prediction_category: null,
  insight: "Procurement has not published a performance summary yet.",
  recommendation: "Keep your profile and documents updated while procurement completes the review.",
  decision_note: "Your route execution, operational response, and transport compliance readiness are currently being evaluated.",
  evaluation_period: null,
  assessment_type: null,
  updated_at: null,
  items: [],
}

function formatAssessmentType(value) {
  if (!value) return "Monthly review"
  if (value === "monthly") return "Monthly review"
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

function formatUpdatedAt(value) {
  if (!value) return "Belum ada evaluasi"
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatEvaluationPeriod(value) {
  if (!value) return "Belum tersedia"
  const [year, month] = String(value).split("-")
  if (year && month) {
    const date = new Date(Number(year), Number(month) - 1, 1)
    return date.toLocaleDateString("id-ID", { month: "long", year: "numeric" })
  }
  return value
}

function formatItemStatus(item) {
  if (item.feedback_status) return item.feedback_status
  if (item.score_category === "strong") return "Aman"
  if (item.score_category === "acceptable") return "Pantau"
  if (item.score_category === "follow_up") return "Perlu Tindakan"
  return "Direview"
}

function getItemTone(item) {
  if (item.score_category === "follow_up") {
    return "border-rose-200/80 bg-rose-50/90 text-rose-700 ring-rose-200 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200 dark:ring-rose-400/30"
  }
  if (item.score_category === "acceptable") {
    return "border-amber-200/80 bg-amber-50/90 text-amber-700 ring-amber-200 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-400/30"
  }
  if (item.score_category === "strong") {
    return "border-emerald-200/80 bg-emerald-50/90 text-emerald-700 ring-emerald-200 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/30"
  }
  return "border-slate-200 bg-slate-50 text-slate-600 ring-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
}

function getCategoryLabel(category) {
  if (category === "Good") return "Kuat"
  if (category === "Average") return "Stabil"
  if (category === "Poor") return "Perlu Tindakan"
  return "Dalam Review"
}

function getCategoryNarrative(category) {
  if (category === "Good") {
    return "Eksekusi rute dan reliabilitas layanan Anda dinilai kuat pada periode review ini."
  }
  if (category === "Poor") {
    return "Ada beberapa area operasional yang perlu ditindaklanjuti sebelum performa dianggap stabil."
  }
  if (category === "Average") {
    return "Kinerja operasional berada di level aman, tetapi procurement masih memantau beberapa area penting."
  }
  return "Procurement belum menerbitkan ringkasan performa resmi untuk periode ini."
}

function getTrendSummary(current, previous) {
  const currentScore = Number(current?.total_score || 0)
  const previousScore = Number(previous?.total_score || 0)
  if (!previous) {
    return {
      label: "Bulan awal",
      detail: "Ini adalah periode evaluasi pertama yang tersedia untuk vendor ini.",
      direction: "neutral",
    }
  }
  const diff = Math.round((currentScore - previousScore) * 10) / 10
  if (diff > 0.4) {
    return {
      label: `Naik ${diff} poin`,
      detail: `Lebih baik dibanding ${formatEvaluationPeriod(previous.evaluation_period)}.`,
      direction: "up",
    }
  }
  if (diff < -0.4) {
    return {
      label: `Turun ${Math.abs(diff)} poin`,
      detail: `Perlu perhatian dibanding ${formatEvaluationPeriod(previous.evaluation_period)}.`,
      direction: "down",
    }
  }
  return {
    label: "Relatif stabil",
    detail: `Tidak banyak berubah dari ${formatEvaluationPeriod(previous.evaluation_period)}.`,
    direction: "neutral",
  }
}

function buildFriendlyKpiSummaries(result, category, historyEntry) {
  if (result?.items?.length) {
    return result.items.map((item) => ({
      title: item.criteria_domain || item.criteria_name || "Evaluation area",
      subtitle: item.criteria_domain ? item.criteria_name : "",
      status: formatItemStatus(item),
      detail: item.follow_up_note || item.feedback_note || "This area was reviewed by procurement.",
      tone: getItemTone(item),
      hasFollowUp: Boolean(item.follow_up_note),
      indicator: item.score_category === "follow_up" ? "rose" : item.score_category === "acceptable" ? "amber" : "emerald",
    }))
  }

  const note = historyEntry?.decision_note || result?.decision_note
  const recommendation = historyEntry?.recommendation || result?.recommendation

  if (!category) {
    return [
      {
        title: "Delivery Execution",
        status: "Dalam Review",
        detail: "Konsistensi pengiriman sedang dinilai oleh procurement.",
        tone: getItemTone({}),
        indicator: "slate",
      },
      {
        title: "Shipping Document",
        status: "Menunggu",
        detail: "Dokumen operasional akan ditampilkan setelah review bulanan dipublikasikan.",
        tone: getItemTone({}),
        indicator: "slate",
      },
      {
        title: "Coordination Response",
        status: "Menunggu",
        detail: "Respons koordinasi vendor belum memiliki catatan publik.",
        tone: getItemTone({}),
        indicator: "slate",
      },
    ]
  }

  return [
    {
      title: "Delivery Execution",
      status: category === "Good" ? "Aman" : category === "Poor" ? "Perlu Tindakan" : "Pantau",
      detail:
        category === "Good"
          ? "Eksekusi pengiriman dinilai konsisten dan sesuai ekspektasi operasional."
          : category === "Poor"
            ? "Perlu perbaikan pada kestabilan pengiriman dan kedisiplinan eksekusi."
            : "Area ini masih aman, namun procurement akan terus memantau performanya.",
      tone: category === "Good" ? getItemTone({ score_category: "strong" }) : category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
      indicator: category === "Good" ? "emerald" : category === "Poor" ? "rose" : "amber",
    },
    {
      title: "Shipping Document",
      status: category === "Poor" ? "Perlu Tindakan" : "Direview",
      detail: note || "Dokumen pendukung tetap menjadi bagian dari review procurement bulanan.",
      tone: category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
      indicator: category === "Poor" ? "rose" : "amber",
    },
    {
      title: "Procurement Recommendation",
      status: getCategoryLabel(category),
      detail: recommendation || "Ikuti arahan procurement untuk menjaga performa tetap stabil.",
      tone: category === "Good" ? getItemTone({ score_category: "strong" }) : category === "Poor" ? getItemTone({ score_category: "follow_up" }) : getItemTone({ score_category: "acceptable" }),
      indicator: category === "Good" ? "emerald" : category === "Poor" ? "rose" : "amber",
    },
  ]
}

export function PerformanceCategoryBadge({ category }) {
  const styles = CATEGORY_STYLES[category] || {
    badge: "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  }

  if (!category) {
    return (
      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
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

function MetricCard({ label, value, helper, icon, tone = "slate" }) {
  const iconToneClass = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200",
    amber: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200",
    rose: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200",
    slate: "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  }[tone] || "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"

  return (
    <div className={`vendor-performance-overview-card tone-${tone} rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="vendor-performance-overview-label text-sm font-semibold uppercase text-slate-400">{label}</p>
          <p className="vendor-performance-overview-value mt-3 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
        </div>
        <span className={`vendor-performance-overview-icon tone-${tone} inline-flex h-10 w-10 items-center justify-center rounded-xl border ${iconToneClass}`}>
          <DashboardIcon name={icon} className="h-5 w-5" />
        </span>
      </div>
      <p className="vendor-performance-overview-helper mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{helper}</p>
    </div>
  )
}

export default function VendorPerformanceSummary({
  result,
  history = [],
  loading = false,
}) {
  const safeResult = result || EMPTY_RESULT
  const normalizedHistory = useMemo(() => {
    const items = Array.isArray(history) ? [...history] : []
    if (safeResult.evaluation_period && !items.some((item) => item.evaluation_period === safeResult.evaluation_period)) {
      items.unshift({
        evaluation_period: safeResult.evaluation_period,
        assessment_type: safeResult.assessment_type,
        status: safeResult.performance_category || safeResult.ml_prediction_category,
        recommendation: safeResult.recommendation,
        decision_note: safeResult.decision_note,
        created_at: safeResult.updated_at,
        total_score: null,
      })
    }
    return items.sort((a, b) => {
      const left = a?.evaluation_period || ""
      const right = b?.evaluation_period || ""
      return right.localeCompare(left)
    })
  }, [history, safeResult])

  const defaultSelectedPeriod = safeResult.evaluation_period || normalizedHistory[0]?.evaluation_period || ""
  const [selectedPeriod, setSelectedPeriod] = useState(defaultSelectedPeriod)
  const effectiveSelectedPeriod = selectedPeriod || defaultSelectedPeriod

  const selectedIndex = normalizedHistory.findIndex((item) => item.evaluation_period === effectiveSelectedPeriod)
  const selectedHistoryEntry = selectedIndex >= 0 ? normalizedHistory[selectedIndex] : null
  const previousHistoryEntry = selectedIndex >= 0 ? normalizedHistory[selectedIndex + 1] : null
  const showingLatestDetails =
    !effectiveSelectedPeriod ||
    effectiveSelectedPeriod === safeResult.evaluation_period ||
    !selectedHistoryEntry

  const selectedCategory =
    selectedHistoryEntry?.status ||
    safeResult.performance_category ||
    safeResult.ml_prediction_category ||
    null

  const styles = CATEGORY_STYLES[selectedCategory] || {
    panel: "border-slate-100 bg-slate-50 dark:border-slate-700 dark:bg-slate-900",
    text: "text-slate-700 dark:text-slate-300",
    accent: "slate",
  }

  const qualification = selectedCategory === "Poor"
    ? {
        title: "Perlu Perbaikan",
        description: "Procurement melihat beberapa area yang perlu ditindaklanjuti sebelum performa dinilai stabil.",
        icon: "alert",
      }
    : selectedCategory
      ? {
          title: "Lulus Kualifikasi",
          description: "Perusahaan Anda memenuhi standar kelayakan pengadaan dan aktif menerima pesanan operasional.",
          icon: "shield",
        }
      : {
          title: "Dalam Review",
          description: "Procurement masih meninjau data kinerja dan kelengkapan operasional Anda.",
          icon: "clock",
        }

  const trend = getTrendSummary(selectedHistoryEntry, previousHistoryEntry)
  const kpiSummaries = buildFriendlyKpiSummaries(
    showingLatestDetails ? safeResult : null,
    selectedCategory,
    selectedHistoryEntry
  )
  const visibleInsight = showingLatestDetails ? safeResult.insight : getCategoryNarrative(selectedCategory)
  const visibleRecommendation = selectedHistoryEntry?.recommendation || safeResult.recommendation
  const visibleDecisionNote = selectedHistoryEntry?.decision_note || safeResult.decision_note
  const visibleUpdatedAt = selectedHistoryEntry?.created_at || safeResult.updated_at
  const visibleAssessmentType = selectedHistoryEntry?.assessment_type || safeResult.assessment_type
  const visiblePeriod = effectiveSelectedPeriod || safeResult.evaluation_period
  const availableMonths = normalizedHistory.length
  const reviewStatusValue = visiblePeriod
    ? `Dipublikasikan ${formatEvaluationPeriod(visiblePeriod)}`
    : "Menunggu evaluasi"

  if (loading) {
    return (
      <section className="vendor-performance-loading rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
        Memuat rapor performa...
      </section>
    )
  }

  return (
    <section className="vendor-performance-summary space-y-5">
      <div className="vendor-performance-desktop-heading flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase text-slate-400">
            Vendor Performance
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white">
            Monthly performance report
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Procurement publishes a monthly vendor-facing report, while daily operational scoring stays internal.
          </p>
        </div>

        <span className="inline-flex w-fit rounded-full border border-sky-100 bg-sky-50 px-4 py-2 text-xs font-semibold uppercase text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200">
          {safeResult.evaluation_status || "Under Review"}
        </span>
      </div>

      <div className="vendor-performance-qualification-card rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
        <div>
          <p>Status Kualifikasi Vendor</p>
          <h2>{qualification.title}</h2>
          <span>{qualification.description}</span>
        </div>
        <DashboardIcon name={qualification.icon} className="h-6 w-6" />
      </div>

      <div className="vendor-performance-period-row">
        <h2>Rapor Kinerja Bulanan</h2>
        <label className="vendor-performance-period-select inline-flex min-h-[2.75rem] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
          <DashboardIcon name="calendar" className="h-4 w-4" />
          <select
            value={effectiveSelectedPeriod}
            onChange={(event) => setSelectedPeriod(event.target.value)}
            aria-label="Pilih periode rapor"
            className="bg-transparent outline-none"
          >
            {availableMonths ? (
              normalizedHistory.map((item) => (
                <option key={item.evaluation_period} value={item.evaluation_period}>
                  {formatEvaluationPeriod(item.evaluation_period)}
                </option>
              ))
            ) : (
              <option value="">
                {formatEvaluationPeriod(safeResult.evaluation_period)}
              </option>
            )}
          </select>
        </label>
      </div>

      <div className="vendor-performance-overview-grid mt-6 grid gap-4 lg:grid-cols-3">
        <MetricCard
          label="Kategori Bulan Ini"
          value={getCategoryLabel(selectedCategory)}
          helper={selectedCategory ? "Kategori publik dari review procurement bulan terpilih." : "Kategori akan tampil setelah evaluasi bulanan dipublikasikan."}
          icon="shield"
          tone={styles.accent}
        />
        <MetricCard
          label="Perubahan Tren"
          value={trend.label}
          helper={trend.detail}
          icon={trend.direction === "down" ? "alert" : trend.direction === "up" ? "activity" : "barChart"}
          tone={trend.direction === "down" ? "rose" : trend.direction === "up" ? "emerald" : "slate"}
        />
        <MetricCard
          label="Status Review"
          value={reviewStatusValue}
          helper={visibleUpdatedAt ? `Review terakhir tercatat ${formatUpdatedAt(visibleUpdatedAt)}.` : `${formatAssessmentType(visibleAssessmentType)} akan muncul setelah review procurement selesai.`}
          icon="calendar"
          tone={selectedCategory ? styles.accent : "slate"}
        />
      </div>

      <div className="vendor-performance-month-card rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
        <div className="vendor-performance-month-card-head flex items-center justify-between gap-3">
          <div className={`vendor-performance-month-pill inline-flex items-center rounded-xl border px-4 py-2 text-xs font-extrabold uppercase tracking-[0.18em] ${styles.text}`}>
            Kategori: {getCategoryLabel(selectedCategory)}
          </div>
          <PerformanceCategoryBadge category={selectedCategory} />
        </div>
        <p className="vendor-performance-month-message mt-4 text-xl font-semibold leading-10 text-slate-900 dark:text-white">
          {visibleInsight}
        </p>
        <p className={`vendor-performance-month-recommendation mt-4 text-base font-semibold leading-8 ${styles.text}`}>
          Rekomendasi: {visibleRecommendation}
        </p>
      </div>

      <div className="vendor-performance-kpi-section">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-slate-400">
              Detail Bulan Terpilih
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Area yang dipantau procurement pada rapor {formatEvaluationPeriod(visiblePeriod)}.
            </p>
          </div>
          <p className="text-xs font-semibold uppercase text-slate-400">
            {kpiSummaries.length} area ringkasan
          </p>
        </div>
        <div className="vendor-performance-kpi-list grid gap-4 lg:grid-cols-3">
          {kpiSummaries.map((item) => (
            <div key={`${item.title}-${item.subtitle || item.status}`} className="vendor-performance-kpi-card rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <div className="vendor-performance-kpi-head flex items-start gap-3">
                <span className={`vendor-performance-kpi-indicator tone-${item.indicator || "slate"} mt-1 inline-flex h-3 w-3 shrink-0 rounded-full bg-current`} />
                <div>
                  <p className="vendor-performance-kpi-title text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                  {item.subtitle ? (
                    <p className="vendor-performance-kpi-subtitle mt-1 text-xs font-medium text-slate-400">{item.subtitle}</p>
                  ) : null}
                </div>
              </div>
              <p className={`vendor-performance-kpi-status mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ring-1 ${item.tone}`}>
                {item.status}
              </p>
              <p className="vendor-performance-kpi-detail mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{item.detail}</p>
              {item.hasFollowUp ? (
                <p className="vendor-performance-kpi-followup mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200">
                  Follow-up note from procurement
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="vendor-performance-notes mt-5 grid gap-4 lg:grid-cols-2">
        <div className="vendor-performance-note-card rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Review cadence
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">
            Procurement menilai performa vendor per bulan. Data harian dan detail scoring internal tidak ditampilkan di portal vendor ini.
          </p>
        </div>

        <div className="vendor-performance-note-card rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <p className="text-sm font-semibold uppercase text-slate-400">
            Riwayat tersedia
          </p>
          <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-400">
            {availableMonths
              ? `${availableMonths} periode bulanan tersedia untuk dilihat kembali melalui pemilih bulan di atas.`
              : "Riwayat bulanan akan muncul setelah review pertama dipublikasikan."}
          </p>
        </div>
      </div>

      <div className="vendor-performance-decision-note mt-5 rounded-lg border border-sky-100 bg-sky-50 p-5 text-sm leading-6 text-sky-700 dark:border-sky-300/70 dark:bg-transparent dark:text-sky-100">
        {visibleDecisionNote}
      </div>
    </section>
  )
}

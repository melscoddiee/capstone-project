import DashboardIcon from "../layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"

export function ApprovalPageHeader({ eyebrow, title, description, action = null }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_18px_48px_rgba(0,0,0,0.22)] sm:p-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-600 dark:text-teal-300">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600 dark:text-slate-400">
              {description}
            </p>
          ) : null}
        </div>

        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </section>
  )
}

export function ApprovalMetricCard({ label, value, helper, icon, tone = "teal" }) {
  const tones = {
    teal: "bg-teal-100 text-teal-700 ring-1 ring-teal-300/60 dark:bg-teal-400/10 dark:text-teal-100 dark:ring-teal-300/30",
    amber: "bg-amber-100 text-amber-700 ring-1 ring-amber-300/60 dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-300/30",
    emerald: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300/60 dark:bg-emerald-400/10 dark:text-emerald-100 dark:ring-emerald-300/30",
    rose: "bg-rose-100 text-rose-700 ring-1 ring-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-300/30",
    violet: "bg-violet-100 text-violet-700 ring-1 ring-violet-300/60 dark:bg-violet-400/10 dark:text-violet-100 dark:ring-violet-300/30",
    sky: "bg-sky-100 text-sky-700 ring-1 ring-sky-300/60 dark:bg-sky-400/10 dark:text-sky-100 dark:ring-sky-300/30",
    slate: "bg-slate-100 text-slate-700 ring-1 ring-slate-300/60 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800",
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_14px_38px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_14px_38px_rgba(0,0,0,0.22)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-slate-900 dark:text-slate-50">{value}</p>
        </div>
        {icon ? (
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone] || tones.teal}`}>
            <DashboardIcon name={icon} className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      {helper ? <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{helper}</p> : null}
    </div>
  )
}

export function ApprovalFiltersCard({ children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_14px_38px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_14px_38px_rgba(0,0,0,0.2)] ${className}`}>
      {children}
    </section>
  )
}

export function ApprovalTableCard({ children, className = "" }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_14px_38px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[0_14px_38px_rgba(0,0,0,0.2)] ${className}`}>
      {children}
    </section>
  )
}

export function ApprovalPagination({
  page = 1,
  totalPages = 0,
  total = 0,
  pageSize = 20,
  loading = false,
  onPrevious,
  onNext,
}) {
  const { t } = usePreferences()
  if (!totalPages) {
    return null
  }

  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {t("approval.showing_range", "Showing {start}-{end} of {total} records", { start, end, total })}
      </p>
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
          {t("approval.page_count", "Page {page} / {total}", { page, total: totalPages })}
        </span>
        <button
          type="button"
          onClick={onPrevious}
          disabled={loading || page <= 1}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-900"
        >
          {t("common.previous", "Previous")}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={loading || page >= totalPages}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-100"
        >
          {t("common.next", "Next")}
        </button>
      </div>
    </div>
  )
}

export function ApprovalErrorBanner({ message }) {
  if (!message) {
    return null
  }

  return (
    <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100">
      {message}
    </div>
  )
}

export function ApprovalLoadingState({ message = "Loading...", detail = null }) {
  const { t } = usePreferences()
  const resolvedMessage = message === "Loading..." ? t("common.loading", message) : message
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-teal-600 dark:border-slate-700 dark:border-t-teal-300" />
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{resolvedMessage}</p>
      {detail ? <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">{detail}</p> : null}
    </div>
  )
}

export function ApprovalTableLoadingRow({ colSpan = 1, message = "Loading..." }) {
  const { t } = usePreferences()
  const resolvedMessage = message === "Loading..." ? t("common.loading", message) : message
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10">
        <div className="flex items-center justify-center gap-3 text-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-teal-600 dark:border-slate-700 dark:border-t-teal-300" />
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{resolvedMessage}</span>
        </div>
      </td>
    </tr>
  )
}

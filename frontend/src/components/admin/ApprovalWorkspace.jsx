import DashboardIcon from "../layout/DashboardIcon"

export function ApprovalPageHeader({ eyebrow, title, description, action = null }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-[0_18px_48px_rgba(0,0,0,0.22)] sm:p-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-300">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-400">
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
    teal: "bg-teal-400/10 text-teal-100 ring-1 ring-teal-300/30",
    amber: "bg-amber-400/10 text-amber-100 ring-1 ring-amber-300/30",
    emerald: "bg-emerald-400/10 text-emerald-100 ring-1 ring-emerald-300/30",
    rose: "bg-rose-400/10 text-rose-100 ring-1 ring-rose-300/30",
    violet: "bg-violet-400/10 text-violet-100 ring-1 ring-violet-300/30",
    sky: "bg-sky-400/10 text-sky-100 ring-1 ring-sky-300/30",
    slate: "bg-slate-900 text-slate-300 ring-1 ring-slate-800",
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-[0_14px_38px_rgba(0,0,0,0.22)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-slate-50">{value}</p>
        </div>
        {icon ? (
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone] || tones.teal}`}>
            <DashboardIcon name={icon} className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      {helper ? <p className="mt-3 text-sm leading-6 text-slate-400">{helper}</p> : null}
    </div>
  )
}

export function ApprovalFiltersCard({ children, className = "" }) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-[0_14px_38px_rgba(0,0,0,0.2)] ${className}`}>
      {children}
    </section>
  )
}

export function ApprovalTableCard({ children, className = "" }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-[0_14px_38px_rgba(0,0,0,0.2)] ${className}`}>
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
  if (!totalPages) {
    return null
  }

  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-col gap-3 border-t border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-400">
        Showing <span className="font-semibold text-slate-200">{start}</span>-
        <span className="font-semibold text-slate-200">{end}</span> of{" "}
        <span className="font-semibold text-slate-200">{total}</span> vendors
      </p>
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-slate-400">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={onPrevious}
          disabled={loading || page <= 1}
          className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={loading || page >= totalPages}
          className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-teal-300 hover:bg-teal-300/10 hover:text-teal-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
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
    <div className="rounded-xl border border-rose-300/60 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
      {message}
    </div>
  )
}

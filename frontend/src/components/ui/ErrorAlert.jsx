import { usePreferences } from "../../hooks/usePreferences"

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
      <path
        d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function ErrorAlert({
  message,
  onRefresh,
  onClose,
  refreshLabel,
  className = "",
}) {
  const { t } = usePreferences()

  if (!message) return null

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-400/70 dark:border-l-4 dark:bg-slate-950 dark:text-rose-100 md:flex-row md:items-center md:justify-between ${className}`}
    >
      <p className="min-w-0 flex-1">{message}</p>
      <div className="flex shrink-0 items-center gap-2 self-end md:self-auto">
        {onRefresh ? (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-400/40 dark:bg-white/5 dark:text-rose-100 dark:hover:bg-rose-400/10"
          >
            {refreshLabel || t("common.retry_load", "Retry Load")}
          </button>
        ) : null}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-500 transition hover:bg-rose-100 dark:border-rose-400/40 dark:bg-white/5 dark:text-rose-100 dark:hover:bg-rose-400/10"
            aria-label={t("common.close_alert", "Close alert")}
          >
            <CloseIcon />
          </button>
        ) : null}
      </div>
    </div>
  )
}

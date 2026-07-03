import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import {
  cancelMyUnavailability,
  getMyUnavailability,
  reportMyUnavailability,
} from "../../lib/driverApi"
import { usePreferences } from "../../hooks/usePreferences"

const REASON_TYPES = [
  { value: "sick", labelKey: "driver.leave_reason_sick", fallback: "Sakit" },
  { value: "accident", labelKey: "driver.leave_reason_accident", fallback: "Kecelakaan" },
  { value: "personal", labelKey: "driver.leave_reason_personal", fallback: "Urusan pribadi/keluarga" },
  { value: "other", labelKey: "driver.leave_reason_other", fallback: "Lainnya" },
]

export default function DriverUnavailabilitySection() {
  const { t } = usePreferences()
  const today = new Date().toISOString().slice(0, 10)

  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [date, setDate] = useState(today)
  const [reasonType, setReasonType] = useState("sick")
  const [note, setNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  async function load() {
    setLoading(true)
    try {
      setRows(await getMyUnavailability())
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) load()
  }, [open])

  function handleOpen() {
    setError("")
    setMessage("")
    setOpen(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!date) return
    setSubmitting(true)
    setError("")
    setMessage("")
    try {
      const result = await reportMyUnavailability({
        unavailable_date: date,
        reason_type: reasonType,
        reason_note: note || null,
      })
      const released = result?.released_routes || []
      setMessage(
        released.length
          ? t(
              "driver.leave_submitted_released",
              "Leave recorded. {count} route(s) were released for reassignment: {codes}."
            )
              .replace("{count}", released.length)
              .replace("{codes}", released.map((r) => r.route_code).join(", "))
          : t("driver.leave_submitted", "Leave recorded. Admin will see your unavailability.")
      )
      setNote("")
      await load()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || t("driver.leave_error", "Failed to record leave"))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCancel(id) {
    setError("")
    setMessage("")
    try {
      await cancelMyUnavailability(id)
      await load()
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || t("driver.leave_cancel_error", "Failed to cancel leave"))
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        className="flex w-full items-center justify-between rounded-2xl bg-rose-600 px-5 py-4 text-left text-white shadow-sm transition hover:bg-rose-700"
      >
        <span className="flex items-center gap-3">
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white" aria-hidden="true">
            <path d="M8 2v3M16 2v3M3 9h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-base font-semibold text-white">
            {t("driver.leave_title", "Report Unavailability")}
          </span>
        </span>
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white/80" aria-hidden="true">
          <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-slate-50 dark:bg-slate-950">
      <div
        className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 pb-4 dark:border-slate-800 dark:bg-slate-950"
        style={{ paddingTop: "max(env(safe-area-inset-top), 1rem)" }}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t("common.back", "Back")}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          {t("driver.leave_title", "Report Unavailability")}
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
          {t(
            "driver.leave_help",
            "If you cannot work on a date (sick, accident, personal), report it here. Any route already scheduled that day is released so admin can reassign it."
          )}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t("driver.leave_date", "Unavailable date")}
            </label>
            <input
              type="date"
              value={date}
              min={today}
              onChange={(event) => setDate(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t("driver.leave_reason", "Reason")}
            </label>
            <select
              value={reasonType}
              onChange={(event) => setReasonType(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {REASON_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey, option.fallback)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {t("driver.leave_note", "Note (optional)")}
            </label>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{message}</p> : null}

          <button
            type="submit"
            disabled={submitting || !date}
            className="w-full rounded-2xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting ? t("driver.leave_submitting", "Submitting…") : t("driver.leave_submit", "Report Unavailability")}
          </button>
        </form>

        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t("driver.leave_upcoming", "Your upcoming leave")}
          </p>
          {loading ? (
            <p className="mt-2 text-sm text-slate-500">{t("common.loading", "Loading…")}</p>
          ) : rows.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {t("driver.leave_empty", "No leave recorded.")}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-950"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{row.unavailable_date}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t(`driver.leave_reason_${row.reason_type}`, row.reason_type)}
                      {row.reason_note ? ` — ${row.reason_note}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCancel(row.id)}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    {t("driver.leave_cancel", "Cancel")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

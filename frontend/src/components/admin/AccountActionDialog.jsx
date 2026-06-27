import { createPortal } from "react-dom"

import DashboardIcon from "../layout/DashboardIcon"
import Button from "../ui/Button"

const DEFAULT_COPY = {
  send_back: {
    eyebrow: "Revision required",
    title: "Reason for send back",
    description: "Tell the user clearly what must be revised before the account can be submitted again.",
    accentClassName: "text-amber-600",
    buttonClassName: "border border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:!bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70 dark:hover:!bg-amber-400/10",
    submitLabel: "Send message",
  },
  hold: {
    eyebrow: "Approval hold",
    title: "Reason for hold",
    description: "Explain why the account is being paused so the user understands the current review condition.",
    accentClassName: "text-violet-600",
    buttonClassName: "border border-violet-300 bg-violet-50 text-violet-700 ring-1 ring-violet-200 hover:!bg-violet-100 dark:bg-transparent dark:text-violet-100 dark:ring-violet-300/70 dark:hover:!bg-violet-400/10",
    submitLabel: "Save hold reason",
  },
  reject: {
    eyebrow: "Reject account",
    title: "Reason for reject",
    description: "Give a clear rejection message so the user knows why this request cannot be approved.",
    accentClassName: "text-rose-600",
    buttonClassName: "border border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:!bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:!bg-rose-400/10",
    submitLabel: "Save rejection",
  },
}

export default function AccountActionDialog({
  open,
  mode,
  value,
  onChange,
  onClose,
  onSubmit,
  loading = false,
  error = "",
  placeholder = "Write the reason for this action",
  copy = DEFAULT_COPY,
  labels = {},
}) {
  if (!open || !mode) {
    return null
  }

  const content = copy[mode] || copy.hold
  const submitLabel = labels.submitLabel || content.submitLabel
  const fieldLabel = labels.fieldLabel || "Message"
  const cancelLabel = labels.cancelLabel || "Cancel"
  const closeLabel = labels.closeLabel || "Close action dialog"

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-[0_28px_80px_rgba(0,0,0,0.38)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`text-sm font-semibold uppercase tracking-wide ${content.accentClassName}`}>
              {content.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{content.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{content.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700/80 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
            aria-label={closeLabel}
          >
            <DashboardIcon name="x" className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="account-action-reason">
            {fieldLabel}
          </label>
          <textarea
            id="account-action-reason"
            rows={4}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="mt-2 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-300 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-teal-400/20"
            placeholder={placeholder}
          />
          {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
          >
            {cancelLabel}
          </button>
          <Button className={`px-4 py-3 text-sm ${content.buttonClassName}`} onClick={onSubmit} loading={loading}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}

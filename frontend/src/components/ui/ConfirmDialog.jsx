import Button from "./Button"

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
  loading = false,
  tone = "teal",
  children = null,
  confirmDisabled = false,
}) {
  if (!open) return null

  const confirmClassName =
    tone === "slate"
      ? "bg-slate-800 text-white hover:!bg-slate-900"
      : "bg-teal-600 text-white hover:!bg-teal-700"

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/35 px-4 py-8 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[30px] bg-white p-6 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border dark:border-white/10 dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {title ? (
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h2>
            ) : null}
            <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">{message}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </div>

        {children ? <div className="mt-5">{children}</div> : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[18px] border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
          >
            {cancelLabel}
          </button>
          <div className="sm:w-44">
            <Button onClick={onConfirm} loading={loading} disabled={confirmDisabled} className={confirmClassName}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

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
      className="fixed inset-0 z-[2000] flex items-start justify-center overflow-y-auto bg-slate-900/35 px-4 pb-[calc(env(safe-area-inset-bottom)_+_6.25rem)] pt-[calc(env(safe-area-inset-top)_+_5rem)] backdrop-blur-[2px] sm:items-center sm:py-8"
      onClick={onClose}
    >
      <div
        className="max-h-[calc(100dvh_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom)_-_11.25rem)] w-full max-w-[21rem] overflow-y-auto rounded-[24px] bg-white p-5 shadow-[0_28px_80px_rgba(15,23,42,0.22)] dark:border dark:border-white/10 dark:bg-slate-950 sm:max-h-[calc(100vh_-_4rem)] sm:max-w-lg sm:rounded-[30px] sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {title ? (
              <h2 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white sm:text-xl">{title}</h2>
            ) : null}
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300 sm:leading-7">{message}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-slate-200 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white sm:h-10 sm:w-10"
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </div>

        {children ? <div className="mt-5">{children}</div> : null}

        <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:flex sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[16px] border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8 sm:rounded-[18px] sm:px-5 sm:py-3"
          >
            {cancelLabel}
          </button>
          <div className="sm:w-44 [&>button]:py-2.5 sm:[&>button]:py-3">
            <Button onClick={onConfirm} loading={loading} disabled={confirmDisabled} className={confirmClassName}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

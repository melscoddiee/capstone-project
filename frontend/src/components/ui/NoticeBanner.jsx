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

const toneMap = {
  error: {
    wrapper: "border-rose-200 bg-rose-50 text-rose-700",
    button: "border-rose-200 text-rose-500 hover:bg-white",
  },
  success: {
    wrapper: "border-emerald-200 bg-emerald-50 text-emerald-700",
    button: "border-emerald-200 text-emerald-500 hover:bg-white",
  },
  info: {
    wrapper: "border-sky-200 bg-sky-50 text-sky-700",
    button: "border-sky-200 text-sky-500 hover:bg-white",
  },
}

export default function NoticeBanner({
  message,
  tone = "info",
  onClose,
  className = "",
}) {
  if (!message) return null

  const palette = toneMap[tone] || toneMap.info

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${palette.wrapper} ${className}`}
    >
      <p className="min-w-0 flex-1 leading-6">{message}</p>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border bg-white/70 transition ${palette.button}`}
          aria-label="Close notification"
        >
          <CloseIcon />
        </button>
      ) : null}
    </div>
  )
}

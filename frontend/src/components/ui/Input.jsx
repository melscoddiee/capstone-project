import { useState } from "react"

function EyeOpenIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M10 4.75c4.75 0 8.07 4.13 8.2 4.31a1.5 1.5 0 0 1 0 1.88c-.13.18-3.45 4.31-8.2 4.31S1.93 11.12 1.8 10.94a1.5 1.5 0 0 1 0-1.88C1.93 8.88 5.25 4.75 10 4.75Zm0 1.5c-3.59 0-6.34 2.92-6.87 3.75.53.83 3.28 3.75 6.87 3.75s6.34-2.92 6.87-3.75c-.53-.83-3.28-3.75-6.87-3.75Zm0 1.25a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function EyeClosedIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3.28 2.22a.75.75 0 1 0-1.06 1.06l13.5 13.5a.75.75 0 0 0 1.06-1.06l-2.1-2.1c2.12-1.16 3.39-2.74 3.52-2.93a1.5 1.5 0 0 0 0-1.88c-.13-.18-3.45-4.31-8.2-4.31-1.7 0-3.2.53-4.48 1.26L3.28 2.22Zm3.33 4.39A6.48 6.48 0 0 1 10 6.25c3.59 0 6.34 2.92 6.87 3.75-.37.58-1.8 2.17-3.87 3.06l-1.45-1.45a2.5 2.5 0 0 0-3.16-3.16L6.61 6.61Zm2.91 2.91 1.96 1.96a1 1 0 0 1-1.96-1.96ZM10 15.25c-4.75 0-8.07-4.13-8.2-4.31a1.5 1.5 0 0 1 0-1.88c.1-.15 1.94-2.42 4.79-3.65l1.26 1.26c-2.1.86-3.59 2.38-4.12 3.22.53.83 3.28 3.75 6.87 3.75.96 0 1.85-.21 2.65-.54l1.17 1.17A8.95 8.95 0 0 1 10 15.25Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function Input({
  placeholder,
  type = "text",
  onChange,
  value,
  className = "",
  containerClassName = "",
  error = "",
  hint = "",
  canTogglePassword = false,
  leadingIcon = null,
  toggleButtonClassName = "",
  toggleLabels = {
    show: "Show password",
    hide: "Hide password",
  },
  ...props
}) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const hasPasswordToggle = canTogglePassword && type === "password"
  const effectiveType = hasPasswordToggle && isPasswordVisible ? "text" : type

  return (
    <div className={`w-full ${containerClassName}`}>
      <div className="relative">
        {leadingIcon ? (
          // pointer-events-none so clicking the icon still focuses the field.
          <span className="pointer-events-none absolute inset-y-0 left-3 inline-flex items-center text-slate-400 dark:text-slate-500">
            {leadingIcon}
          </span>
        ) : null}

        <input
          type={effectiveType}
          placeholder={placeholder}
          onChange={onChange}
          value={value}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-xl border bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 ${
            hasPasswordToggle ? "pr-14" : ""
          } ${leadingIcon ? "pl-11" : ""} ${className} ${
            error
              ? "border-rose-500 focus:border-rose-500 focus:ring-rose-200 dark:focus:ring-rose-500/20"
              : "border-teal-500 focus:border-teal-500 focus:ring-teal-400 dark:focus:ring-teal-400/20"
          }`}
          {...props}
        />

        {hasPasswordToggle ? (
          <button
            type="button"
            onClick={() => setIsPasswordVisible((current) => !current)}
            className={`absolute inset-y-0 right-3 inline-flex items-center justify-center text-teal-700/70 transition hover:text-teal-700 dark:text-teal-200/70 dark:hover:text-teal-100 ${toggleButtonClassName}`}
            aria-label={isPasswordVisible ? toggleLabels.hide : toggleLabels.show}
          >
            {isPasswordVisible ? <EyeOpenIcon />:<EyeClosedIcon />}
          </button>
        ) : null}
      </div>

      {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
      {!error && hint ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  )
}

import { useState } from "react"
import { FONT_SCALE_OPTIONS, LANGUAGE_OPTIONS } from "../../lib/uiPreferences"
import { usePreferences } from "../../hooks/usePreferences"

export default function PreferencesDock() {
  const [open, setOpen] = useState(false)
  const { fontScale, language, setFontScale, setLanguage, t } = usePreferences()
  const currentLanguageLabel = language.toUpperCase()

  return (
    <div
      className="fixed z-[60]"
      style={{
        top: "max(0.75rem, env(safe-area-inset-top))",
        right: "max(0.75rem, env(safe-area-inset-right))",
      }}
    >
      {open && (
        <>
          <button
            type="button"
            aria-label={t("settings.close", "Close Settings")}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-slate-950/20 backdrop-blur-[2px]"
          />

          <div className="fixed left-4 right-4 top-[4.75rem] max-h-[78vh] overflow-y-auto rounded-[28px] border border-slate-200 bg-white/98 p-5 shadow-[0_20px_50px_rgba(15,23,42,0.16)] backdrop-blur sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[22rem] sm:max-w-[calc(100vw-2rem)] sm:max-h-none">
            <div className="mx-auto mb-4 h-1.5 w-14 rounded-full bg-slate-200 sm:hidden" />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 sm:text-sm">
                  {t("settings.open", "Display Settings")}
                </p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900 sm:text-2xl">
                  {t("settings.title", "Reading Preferences")}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {t(
                    "settings.description",
                    "Adjust text size and interface language."
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("settings.close", "Close Settings")}
                className="flex h-9 w-9 items-center justify-center self-start rounded-full border border-slate-200 text-base font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t("settings.language", "Language")}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {LANGUAGE_OPTIONS.map((option) => {
                    const active = language === option.value

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setLanguage(option.value)}
                        className={`rounded-2xl border px-3 py-3 text-sm font-semibold transition sm:px-4 ${
                          active
                            ? "border-teal-600 bg-teal-600 text-white shadow-lg shadow-teal-100"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {t(option.labelKey, option.fallback)}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t("settings.font_size", "Font Size")}
                </p>
                <div className="mt-3 grid gap-2">
                  {FONT_SCALE_OPTIONS.map((option) => {
                    const active = fontScale === option.value

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFontScale(option.value)}
                        className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                          active
                            ? "border-teal-600 bg-teal-50 text-teal-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className="font-semibold">
                          {t(option.labelKey, option.fallback)}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            active
                              ? "bg-teal-600 text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          Aa
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-label={t("settings.open", "Display Settings")}
        className="relative z-[61] flex items-center gap-2 rounded-full bg-teal-600 px-3 py-3 text-white shadow-[0_16px_40px_rgba(13,148,136,0.32)] transition hover:bg-teal-700"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/18">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 7h10" />
            <path d="M4 12h16" />
            <path d="M4 17h7" />
            <circle cx="18" cy="7" r="2" fill="currentColor" stroke="none" />
            <circle cx="8" cy="17" r="2" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span className="rounded-full bg-white/18 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">
          {currentLanguageLabel}
        </span>
      </button>
    </div>
  )
}

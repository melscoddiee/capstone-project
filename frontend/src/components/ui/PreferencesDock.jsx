import { useState } from "react"
import { FONT_SCALE_OPTIONS, LANGUAGE_OPTIONS } from "../../lib/uiPreferences"
import { usePreferences } from "../../hooks/usePreferences"
import DashboardIcon from "../layout/DashboardIcon"

const LANGUAGE_META = {
  en: { flag: "EN", accent: "bg-sky-100 text-sky-700" },
  id: { flag: "ID", accent: "bg-rose-100 text-rose-700" },
}

const FONT_META = {
  standard: { short: "A", hint: "Std" },
  comfortable: { short: "A+", hint: "Comf" },
  large: { short: "A++", hint: "Large" },
}

export default function PreferencesDock() {
  const [open, setOpen] = useState(false)
  const { fontScale, language, setFontScale, setLanguage, t } = usePreferences()
  const currentLanguageMeta = LANGUAGE_META[language] || LANGUAGE_META.en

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
            className="fixed inset-0 bg-slate-950/12 backdrop-blur-[1px]"
          />

          <div className="fixed right-3 top-[4.4rem] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[24px] border border-slate-200 bg-white/98 p-4 shadow-[0_20px_50px_rgba(15,23,42,0.16)] backdrop-blur sm:absolute sm:right-0 sm:top-full sm:mt-2">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700">
                  {t("settings.open", "Display Settings")}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {t("settings.title", "Reading Preferences")}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("settings.close", "Close Settings")}
                className="flex h-8 w-8 items-center justify-center self-start rounded-full border border-slate-200 text-base font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
              >
                ×
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t("settings.language", "Language")}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {LANGUAGE_OPTIONS.map((option) => {
                    const active = language === option.value
                    const meta = LANGUAGE_META[option.value] || LANGUAGE_META.en

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setLanguage(option.value)}
                        className={`flex items-center justify-between rounded-2xl border px-3 py-3 text-sm font-semibold transition ${
                          active
                            ? "border-teal-600 bg-teal-600 text-white shadow-lg shadow-teal-100"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className="text-sm font-semibold">{t(option.labelKey, option.fallback)}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
                            active ? "bg-white/18 text-white" : meta.accent
                          }`}
                        >
                          {meta.flag}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {t("settings.font_size", "Font Size")}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {FONT_SCALE_OPTIONS.map((option) => {
                    const active = fontScale === option.value
                    const meta = FONT_META[option.value] || FONT_META.comfortable

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFontScale(option.value)}
                        className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border px-3 py-3 text-center transition ${
                          active
                            ? "border-teal-600 bg-teal-50 text-teal-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            active ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {meta.short}
                        </span>
                        <span className="mt-2 text-[11px] font-semibold">
                          {meta.hint}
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
        className="relative z-[61] flex items-center gap-2 text-white transition hover:opacity-90"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-600 shadow-[0_12px_28px_rgba(13,148,136,0.24)]">
          <DashboardIcon name="filter" className="h-4 w-4" />
        </span>
        <span className="rounded-full bg-teal-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] shadow-[0_12px_28px_rgba(13,148,136,0.2)]">
          {currentLanguageMeta.flag}
        </span>
      </button>
    </div>
  )
}

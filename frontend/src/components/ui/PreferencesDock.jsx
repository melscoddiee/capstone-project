import { FONT_SCALE_OPTIONS } from "../../lib/uiPreferences"
import { usePreferences } from "../../hooks/usePreferences"

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M20 14.6A7.7 7.7 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6Z"
        fill="currentColor"
      />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M12 4.8a1 1 0 0 1-1-1V2a1 1 0 1 1 2 0v1.8a1 1 0 0 1-1 1Zm0 18.2a1 1 0 0 1-1-1v-1.8a1 1 0 1 1 2 0V22a1 1 0 0 1-1 1Zm9-10h-1.8a1 1 0 1 1 0-2H21a1 1 0 1 1 0 2ZM4.8 13H3a1 1 0 1 1 0-2h1.8a1 1 0 1 1 0 2Zm12.7-5.5a1 1 0 0 1-.7-1.7l1.3-1.3a1 1 0 1 1 1.4 1.4l-1.3 1.3a1 1 0 0 1-.7.3ZM5.2 19.8a1 1 0 0 1-.7-1.7l1.3-1.3a1 1 0 1 1 1.4 1.4l-1.3 1.3a1 1 0 0 1-.7.3Zm13.6 0a1 1 0 0 1-.7-.3l-1.3-1.3a1 1 0 1 1 1.4-1.4l1.3 1.3a1 1 0 0 1-.7 1.7ZM6.5 7.5a1 1 0 0 1-.7-.3L4.5 5.9a1 1 0 0 1 1.4-1.4l1.3 1.3a1 1 0 0 1-.7 1.7ZM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function PreferencesDock() {
  const { fontScale, language, theme, setFontScale, setLanguage, setTheme, t } = usePreferences()
  const currentFontIndex = Math.max(
    0,
    FONT_SCALE_OPTIONS.findIndex((option) => option.value === fontScale)
  )
  const nextFont = FONT_SCALE_OPTIONS[(currentFontIndex + 1) % FONT_SCALE_OPTIONS.length]
  const isDark = theme === "dark"
  const nextLanguage = language === "en" ? "id" : "en"

  const baseButton =
    "flex h-11 items-center justify-center rounded-full border border-white/70 bg-white/92 font-bold text-teal-700 shadow-[0_14px_30px_rgba(13,148,136,0.16)] backdrop-blur transition hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(13,148,136,0.22)] focus:outline-none focus:ring-4 focus:ring-teal-200/70 dark:border-white/10 dark:bg-slate-900/86 dark:text-teal-200 dark:focus:ring-teal-400/20"

  return (
    <div
      className="fixed z-[60] flex items-center gap-2"
      style={{
        top: "max(0.75rem, env(safe-area-inset-top))",
        right: "max(0.75rem, env(safe-area-inset-right))",
      }}
    >
      <button
        type="button"
        onClick={() => setFontScale(nextFont.value)}
        aria-label={t("settings.font_size", "Font Size")}
        title={t("settings.font_size", "Font Size")}
        className={`${baseButton} w-11 text-sm`}
      >
        Aa
      </button>

      <button
        type="button"
        onClick={() => setTheme(isDark ? "light" : "dark")}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        title={isDark ? "Light mode" : "Dark mode"}
        className={`${baseButton} w-11`}
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>

      <button
        type="button"
        onClick={() => setLanguage(nextLanguage)}
        aria-label={t("settings.language", "Language")}
        title={t("settings.language", "Language")}
        className="flex h-11 min-w-14 items-center justify-center rounded-full bg-teal-600 px-4 text-sm font-extrabold uppercase tracking-[0.12em] text-white shadow-[0_14px_30px_rgba(13,148,136,0.2)] transition hover:-translate-y-0.5 hover:bg-teal-500 hover:shadow-[0_18px_36px_rgba(13,148,136,0.28)] focus:outline-none focus:ring-4 focus:ring-teal-200/70 dark:bg-teal-500 dark:focus:ring-teal-400/20"
      >
        {language === "en" ? "EN" : "ID"}
      </button>
    </div>
  )
}

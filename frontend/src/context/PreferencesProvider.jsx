import { useEffect, useMemo, useState } from "react"
import { PreferencesContext } from "./preferences-context"
import {
  DEFAULT_FONT_SCALE,
  DEFAULT_LANGUAGE,
  DEFAULT_THEME,
  FONT_SCALE_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  translate,
} from "../lib/uiPreferences"

function readStoredValue(storageKey, fallbackValue) {
  if (typeof window === "undefined") {
    return fallbackValue
  }

  return window.localStorage.getItem(storageKey) || fallbackValue
}

export default function PreferencesProvider({ children }) {
  const [language, setLanguage] = useState(() =>
    readStoredValue(LANGUAGE_STORAGE_KEY, DEFAULT_LANGUAGE)
  )
  const [fontScale, setFontScale] = useState(() =>
    readStoredValue(FONT_SCALE_STORAGE_KEY, DEFAULT_FONT_SCALE)
  )
  const [theme, setTheme] = useState(() =>
    readStoredValue(THEME_STORAGE_KEY, DEFAULT_THEME)
  )

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, fontScale)
    document.documentElement.dataset.fontScale = fontScale
  }, [fontScale])

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    const nextTheme = theme === "dark" ? "dark" : "light"
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
    document.documentElement.dataset.theme = nextTheme
    document.documentElement.classList.toggle("dark", nextTheme === "dark")
  }, [theme])

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      fontScale,
      setFontScale,
      theme,
      setTheme,
      t: (key, fallback, variables) =>
        translate(language, key, fallback, variables),
    }),
    [fontScale, language, theme]
  )

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  )
}

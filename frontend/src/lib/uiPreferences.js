import { LOCALE_MESSAGES } from "../locales"

export const LANGUAGE_STORAGE_KEY = "ui-language"
export const FONT_SCALE_STORAGE_KEY = "ui-font-scale"

export const DEFAULT_LANGUAGE = "en"
export const DEFAULT_FONT_SCALE = "comfortable"

export const FONT_SCALE_OPTIONS = [
  { value: "standard", labelKey: "settings.font_standard", fallback: "Standard" },
  { value: "comfortable", labelKey: "settings.font_comfortable", fallback: "Comfortable" },
  { value: "large", labelKey: "settings.font_large", fallback: "Large" },
]

export const LANGUAGE_OPTIONS = [
  { value: "en", labelKey: "settings.language_en", fallback: "English" },
  { value: "id", labelKey: "settings.language_id", fallback: "Indonesia" },
]

export const UI_MESSAGES = LOCALE_MESSAGES

export function translate(language, key, fallback, variables = {}) {
  const source = UI_MESSAGES[language] || UI_MESSAGES.en
  const template = source[key] || fallback || key

  return Object.entries(variables).reduce((text, [name, value]) => {
    return text.replaceAll(`{${name}}`, String(value))
  }, template)
}

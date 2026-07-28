import axios from "axios"
import { supabase } from "./supabase"
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  UI_MESSAGES,
  translate,
} from "./uiPreferences"

function resolveApiBaseUrl() {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

  if (typeof window !== "undefined") {
    if (configuredBaseUrl) {
      if (/^https?:\/\/(localhost|127\.0\.0\.1):8000(?:\/)?$/i.test(configuredBaseUrl)) {
        return `${window.location.origin}/api`
      }

      return configuredBaseUrl
    }

    return `${window.location.origin}/api`
  }

  return configuredBaseUrl || "http://localhost:8000"
}

const API_BASE_URL = resolveApiBaseUrl()
const RETRYABLE_METHODS = new Set(["get"])
const MAX_RETRY_ATTEMPTS = 2
let activeAccessToken = null
let sessionLookupPromise = null
let sessionRefreshPromise = null

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function getActiveLanguage() {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE
  return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) || DEFAULT_LANGUAGE
}

function fallbackCodeForStatus(status) {
  if (status === 401) return "api.unauthorized"
  if (status === 403) return "api.forbidden"
  if (status === 404) return "api.not_found"
  if (status === 409) return "api.conflict"
  if (status === 422) return "api.validation_failed"
  if (status === 429) return "api.too_many_requests"
  if (typeof status === "number" && status >= 500) return "api.server_error"
  return "api.request_failed"
}

export function localizeApiError(payload, status, language = getActiveLanguage()) {
  const requestedCode = typeof payload?.error_code === "string" ? payload.error_code : ""
  const code = UI_MESSAGES[language]?.[requestedCode] || UI_MESSAGES.en?.[requestedCode]
    ? requestedCode
    : fallbackCodeForStatus(status)
  const fallback = language === "en" && typeof payload?.detail === "string"
    ? payload.detail
    : "Request failed."
  return {
    code,
    message: translate(language, code, fallback, payload?.error_params || {}),
    detail: payload?.detail,
  }
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
})

function applyAuthorization(config, token) {
  if (!token) return config

  config.headers = config.headers || {}
  config.headers.Authorization = `Bearer ${token}`
  config.__accessToken = token
  return config
}

async function getSessionAccessToken() {
  if (activeAccessToken) return activeAccessToken
  if (sessionLookupPromise) return sessionLookupPromise

  sessionLookupPromise = (async () => {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error

    activeAccessToken = data.session?.access_token || null
    return activeAccessToken
  })()

  try {
    return await sessionLookupPromise
  } finally {
    sessionLookupPromise = null
  }
}

async function refreshSessionAccessToken() {
  if (sessionRefreshPromise) return sessionRefreshPromise

  sessionRefreshPromise = (async () => {
    const { data, error } = await supabase.auth.refreshSession()
    if (error) throw error

    activeAccessToken = data.session?.access_token || null
    if (activeAccessToken) {
      api.defaults.headers.common.Authorization = `Bearer ${activeAccessToken}`
    } else {
      delete api.defaults.headers.common.Authorization
    }
    return activeAccessToken
  })()

  try {
    return await sessionRefreshPromise
  } finally {
    sessionRefreshPromise = null
  }
}

export function setApiAccessToken(token) {
  activeAccessToken = token || null

  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`
    return
  }

  delete api.defaults.headers.common.Authorization
}

api.interceptors.request.use(async (config) => {
  try {
    const token = activeAccessToken || await getSessionAccessToken()
    return applyAuthorization(config, token)
  } catch {
    return config
  }
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {}
    const method = (config.method || "").toLowerCase()
    const status = error.response?.status

    if (status === 401 && !config.__authRetry) {
      config.__authRetry = true

      try {
        if (activeAccessToken && config.__accessToken && activeAccessToken !== config.__accessToken) {
          return api.request(applyAuthorization(config, activeAccessToken))
        }

        const refreshedToken = await refreshSessionAccessToken()
        if (refreshedToken) {
          return api.request(applyAuthorization(config, refreshedToken))
        }
      } catch {
        // The localized 401 below remains the final user-facing error when
        // Supabase cannot refresh the session.
      }
    }

    const shouldRetry =
      RETRYABLE_METHODS.has(method) &&
      (
        error.message === "Network Error" ||
        error.code === "ECONNABORTED" ||
        (typeof status === "number" && status >= 500)
      )

    if (shouldRetry) {
      const retryCount = config.__retryCount || 0
      if (retryCount < MAX_RETRY_ATTEMPTS) {
        config.__retryCount = retryCount + 1
        await delay(250 * config.__retryCount)
        return api.request(config)
      }
    }

    if (error.response) {
      const localized = localizeApiError(error.response.data, status)
      const localizedError = new Error(localized.message)
      localizedError.code = localized.code
      localizedError.detail = localized.detail
      localizedError.status = status
      localizedError.response = error.response
      return Promise.reject(localizedError)
    }

    if (error.code === "ECONNABORTED") {
      return Promise.reject(
        new Error(translate(getActiveLanguage(), "api.timeout", "Request timeout. Check backend connection and try again."))
      )
    }

    if (error.message === "Network Error") {
      return Promise.reject(
        new Error(translate(getActiveLanguage(), "api.network_error", "Cannot reach backend API. Check the backend connection and try again."))
      )
    }

    return Promise.reject(error)
  }
)

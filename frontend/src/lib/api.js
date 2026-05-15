import axios from "axios"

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

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function formatValidationDetail(detail) {
  if (Array.isArray(detail)) {
    return detail
      .map((entry) => {
        const path = Array.isArray(entry?.loc) ? entry.loc.slice(1).join(".") : ""
        const label = path ? `${path}: ` : ""
        return `${label}${entry?.msg || "Invalid value"}`
      })
      .join(" | ")
  }

  if (typeof detail === "string") {
    return detail
  }

  return ""
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
})

export function setApiAccessToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`
    return
  }

  delete api.defaults.headers.common.Authorization
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {}
    const method = (config.method || "").toLowerCase()
    const status = error.response?.status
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

    if (error.response?.data?.detail) {
      return Promise.reject(
        new Error(formatValidationDetail(error.response.data.detail) || "Request failed.")
      )
    }

    if (error.code === "ECONNABORTED") {
      return Promise.reject(
        new Error("Request timeout. Check backend connection and try again.")
      )
    }

    if (error.message === "Network Error") {
      return Promise.reject(
        new Error("Cannot reach backend API. Check VITE_API_BASE_URL and backend server.")
      )
    }

    return Promise.reject(error)
  }
)

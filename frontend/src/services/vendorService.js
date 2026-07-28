import axios from "axios"
import { localizeApiError } from "../lib/api"
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, translate } from "../lib/uiPreferences"

function activeLanguage() {
  return typeof window === "undefined"
    ? DEFAULT_LANGUAGE
    : window.localStorage.getItem(LANGUAGE_STORAGE_KEY) || DEFAULT_LANGUAGE
}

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

const vendorApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
})

vendorApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const localized = localizeApiError(error.response.data, error.response.status)
      const localizedError = new Error(localized.message)
      localizedError.code = localized.code
      localizedError.detail = localized.detail
      localizedError.status = error.response.status
      return Promise.reject(localizedError)
    }

    if (error.code === "ECONNABORTED") {
      return Promise.reject(
        new Error(translate(activeLanguage(), "api.timeout", "Request timeout. Check backend connection and try again."))
      )
    }

    if (error.message === "Network Error") {
      return Promise.reject(
        new Error(translate(activeLanguage(), "api.network_error", "Cannot reach backend API. Check the connection and try again."))
      )
    }

    return Promise.reject(error)
  }
)

function getAuthHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
  }
}

export async function registerVendor(data) {
  const response = await vendorApi.post("/vendor/register", data)
  return response.data
}

export async function loginVendor(data) {
  const response = await vendorApi.post("/vendor/login", data)
  return response.data
}

export async function getProfile(token) {
  const response = await vendorApi.get("/vendor/me", {
    headers: getAuthHeaders(token),
  })
  return response.data
}

export async function createCompany(token, data) {
  const response = await vendorApi.post("/vendor/company", data, {
    headers: getAuthHeaders(token),
  })
  return response.data
}

export async function getCompany(token) {
  const response = await vendorApi.get("/vendor/company", {
    headers: getAuthHeaders(token),
  })
  return response.data
}

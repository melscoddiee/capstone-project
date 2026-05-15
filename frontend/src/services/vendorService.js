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
const VENDOR_TOKEN_KEY = "vendor_token"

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
    if (error.response?.data?.detail) {
      return Promise.reject(new Error(error.response.data.detail))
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

function getAuthHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
  }
}

export function saveVendorToken(token) {
  localStorage.setItem(VENDOR_TOKEN_KEY, token)
}

export function getVendorToken() {
  return localStorage.getItem(VENDOR_TOKEN_KEY)
}

export function clearVendorToken() {
  localStorage.removeItem(VENDOR_TOKEN_KEY)
}

export async function registerVendor(data) {
  const response = await vendorApi.post("/vendor/register", data)
  return response.data
}

export async function loginVendor(data) {
  const response = await vendorApi.post("/vendor/login", data)

  if (response.data?.access_token) {
    saveVendorToken(response.data.access_token)
  }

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

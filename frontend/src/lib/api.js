import axios from "axios"

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
const RETRYABLE_METHODS = new Set(["get"])
const MAX_RETRY_ATTEMPTS = 2

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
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

import { api } from "./api"

const DRIVER_DASHBOARD_CACHE_TTL_MS = 45_000
const driverDashboardCache = new Map()
const driverDashboardRequests = new Map()

function getDashboardCacheKey(serviceDate) {
  return serviceDate || "__default__"
}

function storeDriverDashboardCache(serviceDate, data) {
  if (!data) return

  const cached = {
    data,
    expiresAt: Date.now() + DRIVER_DASHBOARD_CACHE_TTL_MS,
  }
  driverDashboardCache.set(getDashboardCacheKey(serviceDate), cached)

  if (data.selected_service_date) {
    driverDashboardCache.set(getDashboardCacheKey(data.selected_service_date), cached)
  }
}

export function getCachedDriverDashboard(serviceDate, options = {}) {
  const cached = driverDashboardCache.get(getDashboardCacheKey(serviceDate))
  if (!cached) {
    return null
  }

  if (!options.allowExpired && cached.expiresAt <= Date.now()) {
    return null
  }

  return cached.data
}

export function invalidateDriverDashboardCache(serviceDate) {
  if (serviceDate) {
    driverDashboardCache.delete(getDashboardCacheKey(serviceDate))
  }
  driverDashboardCache.delete(getDashboardCacheKey(""))
}

export async function getDriverDashboard(serviceDate, options = {}) {
  const cacheKey = getDashboardCacheKey(serviceDate)
  const cached = options.force ? null : getCachedDriverDashboard(serviceDate)
  if (cached) {
    return cached
  }

  if (!options.force && driverDashboardRequests.has(cacheKey)) {
    return driverDashboardRequests.get(cacheKey)
  }

  const request = api.get("/driver/me/dashboard", {
    params: serviceDate ? { service_date: serviceDate } : {},
  }).then((response) => {
    const data = response.data.data || null
    storeDriverDashboardCache(serviceDate, data)
    return data
  }).finally(() => {
    driverDashboardRequests.delete(cacheKey)
  })

  driverDashboardRequests.set(cacheKey, request)
  return request
}

export async function refreshDriverDashboard(serviceDate) {
  invalidateDriverDashboardCache(serviceDate)
  const response = await api.get("/driver/me/dashboard", {
    params: serviceDate ? { service_date: serviceDate } : {},
  })
  const data = response.data.data || null
  storeDriverDashboardCache(serviceDate, data)
  return data
}

export async function updateDriverProfile(payload) {
  const response = await api.put("/driver/me/profile", payload)
  return response.data.data || null
}

export async function getMyCompetency() {
  const response = await api.get("/driver/me/competency")
  return response.data.data || null
}

export async function saveMySimOcr(payload) {
  const response = await api.post("/driver/me/sim-ocr", payload)
  return response.data.data || null
}

export async function startAssignedRoute(routeId) {
  const response = await api.post(`/driver/me/routes/${routeId}/start`)
  return response.data.data || null
}

export async function rejectAssignedRoute(routeId, payload) {
  const response = await api.post(`/driver/me/routes/${routeId}/reject`, payload)
  return response.data.data || null
}

export async function interruptAssignedRoute(routeId, payload) {
  const response = await api.post(`/driver/me/routes/${routeId}/interrupt`, payload)
  return response.data.data || null
}

export async function closeAssignedRoute(routeId) {
  const response = await api.post(`/driver/me/routes/${routeId}/close`)
  return response.data.data || null
}

export async function completeAssignedStop(routeId, stopId, payload = {}) {
  const response = await api.post(`/driver/me/routes/${routeId}/stops/${stopId}/complete`, payload)
  return response.data.data || null
}

export async function pushDriverLocation(routeId, payload) {
  const response = await api.post(`/driver/me/routes/${routeId}/location`, payload)
  return response.data.data || null
}

export async function getMyUnavailability() {
  const response = await api.get("/driver/me/unavailability")
  return response.data.data || []
}

export async function reportMyUnavailability(payload) {
  const response = await api.post("/driver/me/unavailability", payload)
  return response.data.data || null
}

export async function cancelMyUnavailability(unavailabilityId) {
  const response = await api.delete(`/driver/me/unavailability/${unavailabilityId}`)
  return response.data.data || null
}

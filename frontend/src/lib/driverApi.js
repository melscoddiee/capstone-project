import { api } from "./api"

export async function getDriverDashboard(serviceDate) {
  const response = await api.get("/driver/me/dashboard", {
    params: serviceDate ? { service_date: serviceDate } : {},
  })
  return response.data.data || null
}

export async function updateDriverProfile(payload) {
  const response = await api.put("/driver/me/profile", payload)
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

export async function completeAssignedStop(routeId, stopId, payload = {}) {
  const response = await api.post(`/driver/me/routes/${routeId}/stops/${stopId}/complete`, payload)
  return response.data.data || null
}

export async function pushDriverLocation(routeId, payload) {
  const response = await api.post(`/driver/me/routes/${routeId}/location`, payload)
  return response.data.data || null
}

import { api } from "./api"

export async function getDriverDashboard() {
  const response = await api.get("/driver/me/dashboard")
  return response.data.data || null
}

export async function startAssignedRoute(routeId) {
  const response = await api.post(`/driver/me/routes/${routeId}/start`)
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

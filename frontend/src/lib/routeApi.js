import { api } from "./api"

const LONG_RUNNING_TIMEOUT_MS = 180000

export async function getOptimizationStatus() {
  const response = await api.get("/route/optimization/status")
  return response.data.data || null
}

export async function createOptimizationRun(payload) {
  const response = await api.post("/route/optimization/run", payload)
  return response.data.data || null
}

export async function getOptimizationRun(runId) {
  const response = await api.get(`/route/optimization/runs/${runId}`)
  return response.data.data || null
}

export async function getOptimizationRunByServiceDate(serviceDate) {
  const response = await api.get(`/route/optimization/runs/by-date/${serviceDate}`)
  return response.data.data || null
}

export async function generateClusters(runId) {
  const response = await api.post(
    `/route/optimization/runs/${runId}/clusters/generate`,
    {},
    { timeout: LONG_RUNNING_TIMEOUT_MS }
  )
  return response.data.data || null
}

export async function runRouteOptimization(runId) {
  const response = await api.post(
    `/route/optimization/runs/${runId}/optimize`,
    {},
    { timeout: LONG_RUNNING_TIMEOUT_MS }
  )
  return response.data.data || null
}

export async function adjustCluster(clusterId, payload) {
  const response = await api.post(`/route/clusters/${clusterId}/adjust`, payload)
  return response.data.data || null
}

export async function getRouteDetail(routeId) {
  const response = await api.get(`/route/routes/${routeId}`)
  return response.data.data || null
}

export async function assignRouteDriver(routeId, driverId) {
  const response = await api.post(`/route/routes/${routeId}/assign-driver`, {
    driver_id: driverId,
  })
  return response.data.data || null
}

export async function getRouteDriverRecommendations(routeId) {
  const response = await api.get(`/route/routes/${routeId}/driver-recommendations`)
  return response.data.data || null
}

export async function getRouteMonitoring(serviceDate) {
  const response = await api.get("/route/monitoring", {
    params: serviceDate ? { service_date: serviceDate } : {},
  })
  return response.data.data || null
}

export async function getRouteHistory(serviceDate) {
  const response = await api.get("/route/history", {
    params: serviceDate ? { service_date: serviceDate } : {},
  })
  return response.data.data || null
}

export async function getRouteIssues(serviceDate) {
  const response = await api.get("/route/issues", {
    params: serviceDate ? { service_date: serviceDate } : {},
  })
  return response.data.data || null
}

import { api } from "./api"
import { createSignedDocumentUrl } from "./storage"

const LONG_RUNNING_TIMEOUT_MS = 180000

async function resolveEvidenceUrl(reference) {
  if (!reference) return ""

  const normalizedReference = String(reference)
  if (/^https?:\/\//i.test(normalizedReference)) {
    return normalizedReference
  }

  try {
    return await createSignedDocumentUrl(normalizedReference)
  } catch {
    return normalizedReference
  }
}

async function hydrateRouteMonitoringEvidence(payload) {
  if (!payload?.routes?.length) {
    return payload
  }

  const routes = await Promise.all(
    payload.routes.map(async (route) => ({
      ...route,
      latest_stop_proof_photo_url: route.latest_stop_proof_photo_url
        ? await resolveEvidenceUrl(route.latest_stop_proof_photo_url)
        : route.latest_stop_proof_photo_url,
      latest_issue_photo_urls: route.latest_issue_photo_urls?.length
        ? await Promise.all(route.latest_issue_photo_urls.map(resolveEvidenceUrl))
        : route.latest_issue_photo_urls,
    }))
  )

  return { ...payload, routes }
}

async function hydrateRouteIssueEvidence(payload) {
  if (!payload?.issues?.length) {
    return payload
  }

  const issues = await Promise.all(
    payload.issues.map(async (issue) => ({
      ...issue,
      evidence_photo_urls: issue.evidence_photo_urls?.length
        ? await Promise.all(issue.evidence_photo_urls.map(resolveEvidenceUrl))
        : issue.evidence_photo_urls,
    }))
  )

  return { ...payload, issues }
}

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

export async function assignRouteDriver(routeId, driverId, overrideReason = null) {
  const response = await api.post(`/route/routes/${routeId}/assign-driver`, {
    driver_id: driverId,
    override_reason: overrideReason,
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
  return hydrateRouteMonitoringEvidence(response.data.data || null)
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

export async function getRouteIssueEvidenceUrl(fileReference) {
  const response = await api.post("/route/issues/evidence-url", {
    file_reference: fileReference,
  })
  return response.data.data?.signed_url || ""
}

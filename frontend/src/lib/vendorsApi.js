import { api } from "./api"
import { uploadVendorDocumentToStorage } from "./storage"

const VENDOR_CACHE_TTL_MS = 30_000
const vendorCache = new Map()

function getCachedValue(key) {
  const cached = vendorCache.get(key)
  if (!cached || Date.now() - cached.createdAt > VENDOR_CACHE_TTL_MS) {
    vendorCache.delete(key)
    return null
  }
  return cached.value
}

function setCachedValue(key, value) {
  vendorCache.set(key, {
    createdAt: Date.now(),
    value,
  })
  return value
}

export function clearVendorApiCache() {
  vendorCache.clear()
}

export async function createVendorProfile(payload) {
  const response = await api.post("/vendors", payload)
  clearVendorApiCache()
  return response.data
}

export async function getMyVendorProfile() {
  const response = await api.get("/vendors/me")
  return response.data
}

export async function updateMyVendorProfile(payload) {
  const response = await api.patch("/vendors/me", payload)
  clearVendorApiCache()
  return response.data
}

export async function submitMyVendorProfileForReview() {
  const response = await api.post("/vendors/me/submit-for-review")
  clearVendorApiCache()
  return response.data
}

export async function listVendorsPage(params = {}) {
  const response = await api.get("/vendors", {
    params: {
      status: params.status,
      q: params.search,
      ready: params.ready,
      qualified_only: params.qualifiedOnly ? true : undefined,
      selected_only: params.selectedOnly ? true : undefined,
      review_queue: params.reviewQueue ? true : undefined,
      page: params.page,
      page_size: params.pageSize,
    },
  })
  return (
    response.data || {
      items: [],
      total: 0,
      page: params.page || 1,
      page_size: params.pageSize || 20,
      total_pages: 0,
      has_next: false,
      has_previous: false,
    }
  )
}

export async function listVendors(params = {}) {
  return listAllVendors(params)
}

export async function listAllVendors(params = {}) {
  const pageSize = Math.min(params.pageSize || 100, 100)
  let page = params.page || 1
  let hasNext = true
  const items = []

  while (hasNext) {
    const response = await api.get("/vendors", {
      params: {
        status: params.status,
        q: params.search,
        ready: params.ready,
        review_queue: params.reviewQueue ? true : undefined,
        page,
        page_size: pageSize,
      },
    })

    const payload = response.data || {}
    items.push(...(payload.items || []))
    hasNext = Boolean(payload.has_next)
    page += 1

    if (params.maxItems && items.length >= params.maxItems) {
      return items.slice(0, params.maxItems)
    }
  }

  return items
}

export async function getVendorDetail(vendorId) {
  const response = await api.get(`/vendors/${vendorId}`)
  return response.data
}

export async function uploadVendorDocumentRecord(vendorId, payload) {
  const response = await api.post(`/vendors/${vendorId}/documents`, payload)
  clearVendorApiCache()
  return response.data
}

export async function getVendorDocuments(vendorId) {
  const response = await api.get(`/vendors/${vendorId}/documents`)
  return response.data || []
}

export async function approveVendorDocument(vendorId, documentId) {
  const response = await api.patch(`/vendors/${vendorId}/documents/${documentId}/approve`)
  clearVendorApiCache()
  return response.data
}

export async function verifyVendorDocument(vendorId, documentId) {
  return approveVendorDocument(vendorId, documentId)
}

export async function rejectVendorDocument(vendorId, documentId, reason) {
  const response = await api.patch(`/vendors/${vendorId}/documents/${documentId}/reject`, {
    reason,
    action: "reject",
  })
  clearVendorApiCache()
  return response.data
}

export async function requestVendorDocumentRevision(vendorId, documentType, payload) {
  const response = await api.patch(
    `/vendors/${vendorId}/documents/${encodeURIComponent(documentType)}/request-revision`,
    payload
  )
  clearVendorApiCache()
  return response.data
}

export async function approveVendor(vendorId) {
  const response = await api.patch(`/vendors/${vendorId}/approve`)
  clearVendorApiCache()
  return response.data
}

export async function rejectVendor(vendorId) {
  const response = await api.patch(`/vendors/${vendorId}/reject`)
  clearVendorApiCache()
  return response.data
}

export async function reviewVendor(vendorId, payload) {
  const response = await api.patch(`/vendors/${vendorId}/decision`, payload)
  clearVendorApiCache()
  return response.data
}

export async function decideVendorSelection(vendorId, payload) {
  const response = await api.patch(`/vendors/${vendorId}/selection`, payload)
  clearVendorApiCache()
  return response.data
}

export async function getEvaluationCriteria() {
  const response = await api.get("/vendors/evaluation-criteria")
  return response.data || []
}

export async function createVendorEvaluation(vendorId, payload) {
  const response = await api.post(`/vendors/${vendorId}/evaluations`, payload)
  clearVendorApiCache()
  return response.data
}

export async function getVendorEvaluationRanking({ force = false } = {}) {
  const cacheKey = "vendor:evaluation-ranking"
  if (!force) {
    const cached = getCachedValue(cacheKey)
    if (cached) {
      return cached
    }
  }

  const response = await api.get("/vendors/evaluations/ranking")
  return setCachedValue(cacheKey, response.data || [])
}

export async function getVendorDashboardSummary({ force = false } = {}) {
  const cacheKey = "vendor:dashboard-summary"
  if (!force) {
    const cached = getCachedValue(cacheKey)
    if (cached) {
      return cached
    }
  }

  const response = await api.get("/vendors/dashboard-summary")
  return setCachedValue(cacheKey, response.data || {})
}

export async function getMyEvaluationResult() {
  const response = await api.get("/vendors/me/evaluation-result")
  return response.data
}

export async function uploadVendorDocumentFile(file, vendorId, documentType) {
  const result = await uploadVendorDocumentToStorage(file, vendorId, documentType)
  return result.storageReference || result.filePath
}

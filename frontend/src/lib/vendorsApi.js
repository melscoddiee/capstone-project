import { api } from "./api"
import { uploadVendorDocumentToStorage } from "./storage"


export async function createVendorProfile(payload) {
  const response = await api.post("/vendors", payload)
  return response.data
}

export async function getMyVendorProfile() {
  const response = await api.get("/vendors/me")
  return response.data
}

export async function updateMyVendorProfile(payload) {
  const response = await api.patch("/vendors/me", payload)
  return response.data
}

export async function listVendorsPage(params = {}) {
  const response = await api.get("/vendors", {
    params: {
      status: params.status,
      q: params.search,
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
  return response.data
}

export async function getVendorDocuments(vendorId) {
  const response = await api.get(`/vendors/${vendorId}/documents`)
  return response.data || []
}

export async function approveVendorDocument(vendorId, documentId) {
  const response = await api.patch(`/vendors/${vendorId}/documents/${documentId}/approve`)
  return response.data
}

export async function verifyVendorDocument(vendorId, documentId) {
  return approveVendorDocument(vendorId, documentId)
}

export async function rejectVendorDocument(vendorId, documentId) {
  const response = await api.patch(`/vendors/${vendorId}/documents/${documentId}/reject`)
  return response.data
}

export async function approveVendor(vendorId) {
  const response = await api.patch(`/vendors/${vendorId}/approve`)
  return response.data
}

export async function rejectVendor(vendorId) {
  const response = await api.patch(`/vendors/${vendorId}/reject`)
  return response.data
}

export async function reviewVendor(vendorId, payload) {
  const response = await api.patch(`/vendors/${vendorId}/decision`, payload)
  return response.data
}

export async function getEvaluationCriteria() {
  const response = await api.get("/vendors/evaluation-criteria")
  return response.data || []
}

export async function createVendorEvaluation(vendorId, payload) {
  const response = await api.post(`/vendors/${vendorId}/evaluations`, payload)
  return response.data
}

export async function getVendorEvaluationRanking() {
  const response = await api.get("/vendors/evaluations/ranking")
  return response.data || []
}

export async function getMyEvaluationResult() {
  const response = await api.get("/vendors/me/evaluation-result")
  return response.data
}

export async function uploadVendorDocumentFile(file, vendorId, documentType) {
  const result = await uploadVendorDocumentToStorage(file, vendorId, documentType)
  return result.publicUrl
}

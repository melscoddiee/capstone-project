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

export async function listVendors(status) {
  const response = await api.get("/vendors", {
    params: status ? { status } : {},
  })
  return response.data || []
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

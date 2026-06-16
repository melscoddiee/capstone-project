import { api } from "./api"
import { uploadVendorDocumentToStorage } from "./storage"


export async function submitVendorPerformance(payload) {
  const response = await api.post("/vendor/performance", payload)
  return response.data.data || response.data
}

export async function getVendorFeedback() {
  const response = await api.get("/vendor/feedback")
  return response.data
}

export async function saveVendorDocumentLink(payload) {
  const response = await api.post("/vendor/documents/link", payload)
  return response.data.data || response.data
}

export async function uploadVendorDocument(file, documentType) {
  const result = await uploadVendorDocumentToStorage(file, "legacy-portal", documentType)
  return result.storageReference || result.filePath
}

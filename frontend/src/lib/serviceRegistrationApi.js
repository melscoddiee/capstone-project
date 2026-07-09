import { api } from "./api"

export async function submitServiceApplication(payload) {
  const response = await api.post("/service-applications", payload)
  return response.data
}

export async function submitCustomerServiceApplication(payload) {
  const response = await api.post("/service-applications/customer", payload)
  return response.data
}

export async function getCustomerServiceOverview() {
  const response = await api.get("/service-applications/customer/me")
  return response.data
}

export async function createCustomerServicePayment() {
  const response = await api.post("/service-applications/customer/me/payment")
  return response.data
}

export async function verifyCustomerServicePayment() {
  const response = await api.post("/service-applications/customer/me/payment/verify")
  return response.data
}

export async function getAdminServiceApplications() {
  const response = await api.get("/service-applications/admin")
  return response.data.data || []
}

export async function getAdminServiceApplicationDetail(applicationId) {
  const response = await api.get(`/service-applications/admin/${applicationId}`)
  return response.data.data || null
}

export async function approveAdminServiceApplication(applicationId, note = "") {
  const response = await api.post(`/service-applications/admin/${applicationId}/approve`, { note })
  return response.data.data || null
}

export async function rejectAdminServiceApplication(applicationId, note = "") {
  const response = await api.post(`/service-applications/admin/${applicationId}/reject`, { note })
  return response.data.data || null
}

export async function confirmAdminServiceApplicationManualPayment(applicationId, note = "") {
  const response = await api.post(`/service-applications/admin/${applicationId}/confirm-manual-payment`, { note })
  return response.data.data || null
}

export async function retryAdminServiceApplicationMayarInvoice(applicationId) {
  const response = await api.post(`/service-applications/admin/${applicationId}/retry-mayar-invoice`)
  return response.data.data || null
}

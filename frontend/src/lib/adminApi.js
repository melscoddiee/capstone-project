import { api } from "./api"

export async function getAccountsByRole(role) {
  const response = await api.get(`/admin/accounts/${role}`)
  return response.data.data || []
}

export async function approveAccount(userId, role) {
  const response = await api.put(`/admin/approve/${userId}`, { role })
  return response.data.user || response.data.data || response.data
}

export async function applyAccountAction(userId, payload) {
  const response = await api.put(`/admin/accounts/${userId}/action`, payload)
  return response.data.user || response.data.data || response.data
}

export async function getAccountDetail(userId) {
  const response = await api.get(`/admin/accounts/${userId}/detail`)
  return response.data.data || null
}

export async function updateAccountDetail(userId, payload) {
  const response = await api.put(`/admin/accounts/${userId}`, payload)
  return response.data.data || null
}

export async function getDriverCompetency(userId) {
  const response = await api.get(`/admin/accounts/${userId}/competency`)
  return response.data.data || null
}

export async function saveAdminSimOcr(userId, payload) {
  const response = await api.post(`/admin/accounts/${userId}/sim-ocr`, payload)
  return response.data.data || null
}

export async function reviewDriverSim(userId, payload) {
  const response = await api.put(`/admin/accounts/${userId}/sim-verification`, payload)
  return response.data.data || null
}

export async function scheduleDriverCompetencyTest(userId, payload) {
  const response = await api.post(`/admin/accounts/${userId}/competency-tests`, payload)
  return response.data.data || null
}

export async function saveDriverCompetencyResult(testId, payload) {
  const response = await api.put(`/admin/competency-tests/${testId}`, payload)
  return response.data.data || null
}

export async function getDriverCompetencyMonitoring() {
  const response = await api.get("/admin/driver-competency/monitoring")
  return response.data.data || []
}

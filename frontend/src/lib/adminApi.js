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

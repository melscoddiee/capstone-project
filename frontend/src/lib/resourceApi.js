import { api } from "./api"

function unwrap(response) {
  return response.data.data || []
}

export async function getDepots() {
  const response = await api.get("/resources/depots")
  return unwrap(response)
}

export async function createDepot(payload) {
  const response = await api.post("/resources/depots", payload)
  return response.data.data || null
}

export async function updateDepot(id, payload) {
  const response = await api.put(`/resources/depots/${id}`, payload)
  return response.data.data || null
}

export async function toggleDepotActive(row) {
  const response = await api.put(`/resources/depots/${row.id}/toggle-active`)
  return response.data.data || null
}

export async function getVehicles() {
  const response = await api.get("/resources/vehicles")
  return unwrap(response)
}

export async function createVehicle(payload) {
  const response = await api.post("/resources/vehicles", payload)
  return response.data.data || null
}

export async function updateVehicle(id, payload) {
  const response = await api.put(`/resources/vehicles/${id}`, payload)
  return response.data.data || null
}

export async function toggleVehicleActive(row) {
  const response = await api.put(`/resources/vehicles/${row.id}/toggle-active`)
  return response.data.data || null
}

export async function getDrivers(availabilityDate) {
  const response = await api.get("/resources/drivers", {
    params: availabilityDate ? { availability_date: availabilityDate } : {},
  })
  return unwrap(response)
}

export async function updateDriver(id, payload) {
  const response = await api.put(`/resources/drivers/${id}`, payload)
  return response.data.data || null
}

export async function toggleDriverStatus(row) {
  const response = await api.put(`/resources/drivers/${row.id}/toggle-active`)
  return response.data.data || null
}

export async function getPickupNodes() {
  const response = await api.get("/resources/pickup-nodes")
  return unwrap(response)
}

export async function createPickupNode(payload) {
  const response = await api.post("/resources/pickup-nodes", payload)
  return response.data.data || null
}

export async function updatePickupNode(id, payload) {
  const response = await api.put(`/resources/pickup-nodes/${id}`, payload)
  return response.data.data || null
}

export async function togglePickupNodeActive(row) {
  const response = await api.put(`/resources/pickup-nodes/${row.id}/toggle-active`)
  return response.data.data || null
}

export async function getPickupSchedules() {
  const response = await api.get("/resources/pickup-schedules")
  return unwrap(response)
}

export async function createPickupSchedule(payload) {
  const response = await api.post("/resources/pickup-schedules", payload)
  return response.data.data || null
}

export async function updatePickupSchedule(id, payload) {
  const response = await api.put(`/resources/pickup-schedules/${id}`, payload)
  return response.data.data || null
}

export async function togglePickupScheduleActive(row) {
  const response = await api.put(`/resources/pickup-schedules/${row.id}/toggle-active`)
  return response.data.data || null
}

export async function getPickupNodeOptions() {
  const response = await api.get("/resources/options/pickup-nodes")
  return unwrap(response)
}

export async function getVehicleOptions() {
  const response = await api.get("/resources/options/vehicles")
  return unwrap(response)
}

export async function getDepotOptions() {
  const response = await api.get("/resources/options/depots")
  return unwrap(response)
}

export async function getVendorProviderOptions() {
  const response = await api.get("/resources/options/vendor-providers")
  return unwrap(response)
}

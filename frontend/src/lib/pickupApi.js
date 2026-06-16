import { api } from "./api"

const PICKUP_ACTION_TIMEOUT_MS = 30000

export async function getPickupJobs() {
  const response = await api.get("/pickup/jobs")
  return response.data.data || []
}

export async function getPickupJobDetail(jobCode) {
  const response = await api.get(`/pickup/jobs/${jobCode}`)
  return response.data.data || null
}

export async function sendPickupJobsToOptimization(jobCodes, reason = null) {
  const response = await api.post(
    "/pickup/jobs/send-to-optimization",
    {
      job_codes: jobCodes,
      reason,
    },
    { timeout: PICKUP_ACTION_TIMEOUT_MS }
  )

  return response.data.data || response.data
}

export async function resetPickupBatch(serviceDate, reason = null) {
  const response = await api.post(
    "/pickup/jobs/reset-batch",
    {
      service_date: serviceDate,
      reason,
    },
    { timeout: PICKUP_ACTION_TIMEOUT_MS }
  )

  return response.data.data || response.data
}

export async function validatePickupBatch(serviceDate, reason = null) {
  const response = await api.post(
    "/pickup/jobs/validate-batch",
    {
      service_date: serviceDate,
      reason,
    },
    { timeout: PICKUP_ACTION_TIMEOUT_MS }
  )

  return response.data.data || response.data
}

export async function generatePickupBatch(serviceDate, reason = null) {
  const response = await api.post(
    "/pickup/jobs/generate-batch",
    {
      service_date: serviceDate,
      reason,
    },
    { timeout: PICKUP_ACTION_TIMEOUT_MS }
  )

  return response.data.data || response.data
}

export async function regeneratePickupBatch(serviceDate, { dryRun = true, reason = null } = {}) {
  const response = await api.post(
    "/pickup/jobs/regenerate-batch",
    {
      service_date: serviceDate,
      dry_run: dryRun,
      reason,
    },
    { timeout: PICKUP_ACTION_TIMEOUT_MS }
  )

  return response.data.data || response.data
}

import { api } from "./api"

export async function getVendorAccountsForProcurement() {
  const response = await api.get("/procurement/vendors")
  return response.data.data || []
}

export async function runVendorEvaluation() {
  const response = await api.post("/procurement/vendor-evaluation/run")
  return response.data.data || []
}

export async function getVendorEvaluationResults() {
  const response = await api.get("/procurement/vendor-evaluation")
  return response.data.data || []
}

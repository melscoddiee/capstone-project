import { api } from "./api"

export async function getVendorAccountsForProcurement() {
  const response = await api.get("/procurement/vendors")
  return response.data.data || []
}

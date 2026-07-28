function appendWhatsappMessage(url, message) {
  const supportUrl = String(url || "").trim()
  if (!supportUrl) return `https://wa.me/?text=${encodeURIComponent(message)}`

  if (!/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(supportUrl)) {
    return supportUrl
  }

  const separator = supportUrl.includes("?") ? "&" : "?"
  return `${supportUrl}${separator}text=${encodeURIComponent(message)}`
}

export function buildCustomerSupportUrl({ application, customerName }) {
  const message = [
    "Halo Admin, saya membutuhkan bantuan terkait layanan pengangkutan sampah.",
    "",
    `Nama: ${customerName || application?.customer_name || "-"}`,
    `Kode aplikasi: ${application?.application_code || "-"}`,
  ].join("\n")

  return appendWhatsappMessage(import.meta.env.VITE_CUSTOMER_SUPPORT_URL, message)
}

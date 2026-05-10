export const REQUIRED_VENDOR_DOCUMENTS = ["SIUP", "NPWP", "CERTIFICATION", "PROJECT_HISTORY"]

export function normalizeVendorDocumentStatus(status) {
  return status || "missing"
}

function isDocumentVerified(document) {
  return ["verified", "approved"].includes(document?.status)
}

export function formatVendorDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function getVendorName(vendor) {
  return vendor?.company_name || vendor?.name || "Unnamed Vendor"
}

export function getVendorDocumentSummary(vendor) {
  const documentsByType = (vendor.documents || []).reduce((accumulator, document) => {
    accumulator[document.document_type] = document
    return accumulator
  }, {})

  const verifiedRequiredCount = REQUIRED_VENDOR_DOCUMENTS.filter((type) =>
    isDocumentVerified(documentsByType[type])
  ).length
  const uploadedRequiredCount = REQUIRED_VENDOR_DOCUMENTS.filter((type) => documentsByType[type]).length

  return {
    documentsByType,
    verifiedRequiredCount,
    uploadedRequiredCount,
  }
}

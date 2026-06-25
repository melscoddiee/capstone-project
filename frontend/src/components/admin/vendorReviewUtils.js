import {
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentLabel,
} from "../../lib/vendorDocuments"

export { REQUIRED_VENDOR_DOCUMENTS, getVendorDocumentLabel }

export function normalizeVendorDocumentStatus(status) {
  return status || "missing"
}

function isDocumentVerified(document) {
  return ["verified", "approved"].includes(document?.status)
}

export function formatVendorDate(value, language = "id") {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function getVendorName(vendor, fallback = "Unnamed Vendor") {
  return vendor?.company_name || vendor?.name || fallback
}

export function getVendorDocumentSummary(vendor) {
  if (
    typeof vendor?.uploaded_required_count === "number" &&
    typeof vendor?.verified_required_count === "number"
  ) {
    return {
      documentsByType: {},
      verifiedRequiredCount: vendor.verified_required_count,
      uploadedRequiredCount: vendor.uploaded_required_count,
    }
  }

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

export function getVendorApprovalReadiness(vendor) {
  const { verifiedRequiredCount, uploadedRequiredCount } = getVendorDocumentSummary(vendor)
  const hasAllRequiredUploaded = uploadedRequiredCount === REQUIRED_VENDOR_DOCUMENTS.length
  const hasAllRequiredVerified = verifiedRequiredCount === REQUIRED_VENDOR_DOCUMENTS.length
  const profileReady = Boolean(vendor?.profile_complete)

  return {
    profileReady,
    hasAllRequiredUploaded,
    hasAllRequiredVerified,
    isReadyForApproval: profileReady && hasAllRequiredUploaded && hasAllRequiredVerified,
    uploadedRequiredCount,
    verifiedRequiredCount,
  }
}

export function formatQualificationLabel(status) {
  const labels = {
    qualified: "Qualified",
    qualified_with_note: "Qualified with note",
    not_qualified: "Not qualified",
  }

  return labels[status] || "Not qualified"
}

export function formatSelectionLabel(status) {
  const labels = {
    preferred: "Selected",
    consider_with_caution: "Backup",
    not_recommended: "Not selected",
  }

  return labels[status] || "-"
}

export function formatVendorStatusLabel(status, t = null) {
  const normalized = normalizeVendorDocumentStatus(status)
  const fallback = String(normalized).replace(/_/g, " ")
  return t ? t(`vendor.status.${normalized}`, fallback) : fallback
}

export function formatVendorRiskLabel(value, t = null) {
  const normalized = String(value || "").trim().toLowerCase().replace(/_risk$/, "")
  const fallback = normalized ? normalized.replace(/_/g, " ") : "-"
  return t && normalized ? t(`vendor.risk.${normalized}`, fallback) : fallback
}

export function formatVendorSelectionRecommendation(value, t = null) {
  const normalized = String(value || "").trim().toLowerCase().replace(/\s+/g, "_")

  if (!normalized) {
    return ""
  }

  const fallback = String(value).trim()
  return t ? t(`vendor.selection_recommendation.${normalized}`, fallback) : fallback
}

function localizeValidationDocuments(value, t) {
  return REQUIRED_VENDOR_DOCUMENTS.reduce((text, documentType) => {
    const sourceLabel = getVendorDocumentLabel(documentType)
    const targetLabel = getVendorDocumentLabel(documentType, t)
    return text.replaceAll(sourceLabel, targetLabel)
  }, value)
}

export function formatVendorValidationIssue(issue, t = null) {
  const text = String(issue || "").trim()

  if (!text || !t) {
    return text
  }

  if (text === "Complete the qualification profile, commercial offer, service coverage, and logistics capability data.") {
    return t("vendor.validation.complete_profile", text)
  }

  if (text === "Required qualification documents are still pending admin verification." || text === "Required qualification documents are still pending procurement verification.") {
    return t("vendor.validation.documents_pending", text)
  }

  if (text === "Vendor qualification approval is still pending admin verification." || text === "Vendor qualification decision is still pending procurement review.") {
    return t("vendor.validation.approval_pending", text)
  }

  if (text.startsWith("Upload required documents:")) {
    const documents = localizeValidationDocuments(
      text.replace("Upload required documents:", "").replace(/\.$/, "").trim(),
      t
    )
    return t("vendor.validation.upload_required_documents", "Upload required documents: {documents}.", {
      documents,
    })
  }

  if (text.startsWith("Resolve rejected documents:")) {
    const documents = localizeValidationDocuments(
      text.replace("Resolve rejected documents:", "").replace(/\.$/, "").trim(),
      t
    )
    return t("vendor.validation.resolve_rejected_documents", "Resolve rejected documents: {documents}.", {
      documents,
    })
  }

  return text
}

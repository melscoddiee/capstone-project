export const VENDOR_DOCUMENT_REQUIREMENT = {
  REQUIRED: "required",
  CONDITIONAL: "conditional",
  OPTIONAL: "optional",
}

export const VENDOR_DOCUMENT_DEFINITIONS = [
  {
    type: "NIB_OSS",
    label: "Business License (NIB/OSS)",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.REQUIRED,
    description: "Primary business registration or OSS license for the logistics vendor.",
  },
  {
    type: "NPWP",
    label: "Tax ID (NPWP)",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.REQUIRED,
    description: "Company tax identification used for administrative review and billing readiness.",
  },
  {
    type: "COMPANY_PROFILE",
    label: "Company Profile",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.REQUIRED,
    description: "Business overview, contact details, and core service profile of the vendor.",
  },
  {
    type: "LOGISTICS_CAPABILITY",
    label: "Logistics Capability",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.REQUIRED,
    description: "Fleet, service coverage, and operational capability evidence for logistics work.",
  },
  {
    type: "OPERATIONAL_TRANSPORT_DOCS",
    label: "Operational Transport Docs",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.CONDITIONAL,
    description: "Upload if the vendor runs its own fleet, such as vehicle permits, KIR, STNK, or similar transport records.",
  },
  {
    type: "IZIN_ANGKUT_SAMPAH_DLH",
    label: "Waste Hauling Permit (DLH)",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.CONDITIONAL,
    description: "Mandatory for waste-management vendors (RWM). Issued by Dinas Lingkungan Hidup per UU 18/2008.",
  },
  {
    type: "SERTIFIKASI_PENGELOLAAN_LIMBAH",
    label: "Waste Management Certification",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.CONDITIONAL,
    description: "Required when handling B3 hazardous waste or industrial residue.",
  },
  {
    type: "PROJECT_REFERENCE",
    label: "Project Reference",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.OPTIONAL,
    description: "Past client list, work references, or sample delivery portfolio.",
  },
  {
    type: "CERTIFICATION",
    label: "Certification",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.OPTIONAL,
    description: "Any quality, safety, or compliance certification that strengthens vendor credibility.",
  },
  {
    type: "SUPPORTING",
    label: "Supporting Document",
    requirement: VENDOR_DOCUMENT_REQUIREMENT.OPTIONAL,
    description: "Additional files requested during review.",
  },
]

export const REQUIRED_VENDOR_DOCUMENTS = VENDOR_DOCUMENT_DEFINITIONS.filter(
  (item) => item.requirement === VENDOR_DOCUMENT_REQUIREMENT.REQUIRED
).map((item) => item.type)

export const CONDITIONAL_VENDOR_DOCUMENTS = VENDOR_DOCUMENT_DEFINITIONS.filter(
  (item) => item.requirement === VENDOR_DOCUMENT_REQUIREMENT.CONDITIONAL
).map((item) => item.type)

export const OPTIONAL_VENDOR_DOCUMENTS = VENDOR_DOCUMENT_DEFINITIONS.filter(
  (item) => item.requirement === VENDOR_DOCUMENT_REQUIREMENT.OPTIONAL
).map((item) => item.type)

export const ALL_VENDOR_DOCUMENTS = VENDOR_DOCUMENT_DEFINITIONS.map((item) => item.type)

export function getVendorDocumentDefinition(documentType) {
  return (
    VENDOR_DOCUMENT_DEFINITIONS.find((item) => item.type === documentType) || {
      type: documentType,
      label: String(documentType || "").replace(/_/g, " ").trim() || "Unknown document",
      requirement: VENDOR_DOCUMENT_REQUIREMENT.OPTIONAL,
      description: "Additional vendor document.",
    }
  )
}

export function getVendorDocumentLabel(documentType) {
  return getVendorDocumentDefinition(documentType).label
}

export function getVendorDocumentRequirementLabel(documentType) {
  const requirement = getVendorDocumentDefinition(documentType).requirement

  if (requirement === VENDOR_DOCUMENT_REQUIREMENT.REQUIRED) {
    return "Required"
  }
  if (requirement === VENDOR_DOCUMENT_REQUIREMENT.CONDITIONAL) {
    return "Conditional"
  }
  return "Optional"
}

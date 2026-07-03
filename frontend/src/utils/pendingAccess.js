import {
  APPROVAL_STATUS,
  canAccessEcoBaliRouteModule,
  getEffectiveRole,
} from "./authFlow"

export function getPendingDocumentDefinitions(role) {
  if (role === "driver") {
    // Vehicle documents (STNK) and vehicle photo belong to the fleet vehicle
    // (managed by operations), not the driver. The driver only provides personal
    // identity documents (KTP = ID card, SIM = driving licence) + profile photo.
    return [
      { key: "ktpFile", column: "ktp_url", label: "KTP", required: true, folder: "ktp", kind: "document" },
      { key: "simFile", column: "sim_url", label: "SIM", required: true, folder: "sim", kind: "document" },
      {
        key: "photoFile",
        column: "photo_url",
        label: "Photo",
        required: true,
        folder: "profile-photo",
        kind: "image",
      },
    ]
  }

  if (role === "vendor") {
    return [
      { key: "licenseFile", column: "license_url", label: "Business License", required: true, folder: "vendor" },
      { key: "envFile", column: "env_url", label: "Environmental Permit", required: true, folder: "vendor" },
      { key: "safetyFile", column: "safety_url", label: "Safety Certification", required: true, folder: "vendor" },
    ]
  }

  if (role === "procurement_staff") {
    return [
      {
        key: "employeeCardFile",
        column: "employee_card_url",
        label: "Employee ID / Assignment Letter",
        required: true,
        folder: "procurement",
      },
    ]
  }

  return []
}

export function getPendingRequiredFields(role) {
  if (role === "driver") {
    // Vehicle fields (plate/type/fuel/capacity/efficiency) are no longer
    // collected from the driver — they live on the fleet vehicle record.
    return [
      "full_name",
      "username",
      "phone",
      "date_of_birth",
      "address_province",
      "address_city_regency",
      "address_district",
      "address_detail",
      "emergency_contact_name",
      "emergency_contact_phone",
    ]
  }

  if (role === "vendor" || role === "procurement_staff") {
    return ["full_name", "username", "phone"]
  }

  return []
}

export function isProfileValueFilled(value) {
  return String(value || "").trim().length > 0
}

export function getPendingProgress(profile) {
  const role = getEffectiveRole(profile)
  const requiredFields = getPendingRequiredFields(role)
  const documents = getPendingDocumentDefinitions(role)
  const completedFieldCount = requiredFields.filter((field) => isProfileValueFilled(profile?.[field])).length
  const requiredDocuments = documents.filter((document) => document.required)
  const completedDocumentCount = requiredDocuments.filter((document) => isProfileValueFilled(profile?.[document.column])).length
  const profileComplete = completedFieldCount === requiredFields.length
  const documentsComplete = completedDocumentCount === requiredDocuments.length
  const siteBlocked = role === "driver" && !canAccessEcoBaliRouteModule(profile)
  const status = profile?.status || APPROVAL_STATUS.DRAFT

  return {
    role,
    status,
    siteBlocked,
    requiredFields,
    documents,
    completedFieldCount,
    completedDocumentCount,
    totalFieldCount: requiredFields.length,
    totalDocumentCount: requiredDocuments.length,
    profileComplete,
    documentsComplete,
  }
}

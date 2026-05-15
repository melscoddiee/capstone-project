import {
  APPROVAL_STATUS,
  canAccessEcoBaliRouteModule,
  getEffectiveRole,
} from "./authFlow"

export function getPendingDocumentDefinitions(role) {
  if (role === "driver") {
    return [
      { key: "ktpFile", column: "ktp_url", label: "KTP", required: true, folder: "ktp", kind: "document" },
      { key: "simFile", column: "sim_url", label: "SIM", required: true, folder: "sim", kind: "document" },
      { key: "stnkFile", column: "stnk_url", label: "STNK", required: true, folder: "stnk", kind: "document" },
      {
        key: "vehiclePhotoFile",
        column: "vehicle_photo_url",
        label: "Vehicle Photo",
        required: true,
        folder: "vehicle-photo",
        kind: "image",
      },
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
      "vehicle_name",
      "plate",
      "vehicle_type",
      "fuel_type",
      "capacity_bag",
      "fuel_efficiency_kmpl",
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

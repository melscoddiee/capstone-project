export const APPROVAL_STATUS = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  APPROVED: "approved",
}

export function getEffectiveRole(profile) {
  return profile?.role || profile?.requested_role || null
}

export function getRoleLabel(role) {
  const labels = {
    admin: "Admin",
    driver: "Driver",
    vendor: "Vendor",
    procurement: "Procurement Staff",
  }

  return labels[role] || "User"
}

export function getApprovedRoute(profile) {
  if (!profile) return "/login"

  if (profile.role === "admin") return "/admin"
  if (profile.role === "driver") return "/driver/dashboard"
  if (profile.role === "vendor") return "/vendor/dashboard"
  if (profile.role === "procurement") return "/procurement/dashboard"

  return "/login"
}

export function getPendingRoute(profile) {
  if (!profile) return "/login"

  if (profile.role === "admin") return "/admin"

  if (getEffectiveRole(profile) === "vendor" && profile.status !== APPROVAL_STATUS.APPROVED) {
    return "/vendor/setup"
  }

  if (profile.status === APPROVAL_STATUS.DRAFT) return "/onboarding"
  if (profile.status === APPROVAL_STATUS.SUBMITTED) return "/waiting-approval"
  if (profile.status === APPROVAL_STATUS.APPROVED) return getApprovedRoute(profile)

  return "/waiting-approval"
}

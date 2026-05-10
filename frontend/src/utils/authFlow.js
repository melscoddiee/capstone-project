export const APPROVAL_STATUS = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  APPROVED: "approved",
}

const ROLE_ALIASES = {
  admin: "super_admin",
  procurement: "procurement_staff",
}

export function normalizeRole(role) {
  if (!role) return null
  return ROLE_ALIASES[role] || role
}

export function getEffectiveRole(profile) {
  return normalizeRole(profile?.role || profile?.requested_role || null)
}

export function getAssignedRole(profile) {
  return normalizeRole(profile?.role || null)
}

export function getRoleLabel(role) {
  const normalizedRole = normalizeRole(role)
  const labels = {
    super_admin: "Super Admin",
    admin_operational: "Admin Operational",
    driver: "Driver",
    vendor: "Vendor",
    procurement_staff: "Procurement Staff",
  }

  return labels[normalizedRole] || "User"
}

export function hasAnyRole(profile, roles = []) {
  const assignedRole = getAssignedRole(profile)
  return assignedRole ? roles.includes(assignedRole) : false
}

export function getApprovedRoute(profile) {
  if (!profile) return "/login"

  const role = getAssignedRole(profile)

  if (role === "super_admin") return "/admin"
  if (role === "admin_operational") return "/admin/dashboard"
  if (role === "driver") return "/driver/dashboard"
  if (role === "vendor") return "/vendor/dashboard"
  if (role === "procurement_staff") return "/procurement/dashboard"

  return "/login"
}

export function getPendingRoute(profile) {
  if (!profile) return "/login"

  const assignedRole = getAssignedRole(profile)

  if (assignedRole === "super_admin" || assignedRole === "admin_operational") {
    return getApprovedRoute(profile)
  }

  if (getEffectiveRole(profile) === "vendor" && profile.status !== APPROVAL_STATUS.APPROVED) {
    return "/vendor/setup"
  }

  if (profile.status === APPROVAL_STATUS.DRAFT) return "/onboarding"
  if (profile.status === APPROVAL_STATUS.SUBMITTED) return "/waiting-approval"
  if (profile.status === APPROVAL_STATUS.APPROVED) return getApprovedRoute(profile)

  return "/waiting-approval"
}

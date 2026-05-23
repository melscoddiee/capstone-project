import { Navigate } from "react-router-dom"
import PageLoader from "../components/ui/PageLoader"
import {
  APPROVAL_STATUS,
  getApprovedRoute,
  getAssignedRole,
  getPendingRoute,
} from "../utils/authFlow"
import { usePreferences } from "../hooks/usePreferences"

export default function ProtectedRoute({
  user,
  loading,
  allowedRole,
  allowedRoles,
  requireApproved = true,
  children,
}) {
  const { t } = usePreferences()

  if (loading) {
    return <PageLoader message={t("loader.checking_access", "Checking access...")} />
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  const assignedRole = getAssignedRole(user)

  if (
    requireApproved &&
    !["super_admin", "admin_operational"].includes(assignedRole || "") &&
    user.status !== APPROVAL_STATUS.APPROVED
  ) {
    return <Navigate to={getPendingRoute(user)} />
  }

  const acceptedRoles = allowedRoles || (allowedRole ? [allowedRole] : [])

  if (acceptedRoles.length > 0 && !acceptedRoles.includes(assignedRole)) {
    return <Navigate to={getApprovedRoute(user)} />
  }

  return children
}

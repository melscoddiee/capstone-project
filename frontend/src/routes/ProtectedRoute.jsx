import { Navigate } from "react-router-dom"
import PageLoader from "../components/ui/PageLoader"
import {
  APPROVAL_STATUS,
  getApprovedRoute,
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

  if (requireApproved && user.role !== "admin" && user.status !== APPROVAL_STATUS.APPROVED) {
    return <Navigate to={getPendingRoute(user)} />
  }

  const acceptedRoles = allowedRoles || (allowedRole ? [allowedRole] : [])

  if (acceptedRoles.length > 0 && !acceptedRoles.includes(user.role)) {
    return <Navigate to={getApprovedRoute(user)} />
  }

  return children
}

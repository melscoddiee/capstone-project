import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import AdminLayout from "../../../components/layout/AdminLayout"
import { useAuth } from "../../../context/AuthContext"
import { getEffectiveRole } from "../../../utils/authFlow"
import { usePreferences } from "../../../hooks/usePreferences"

export default function DriverAccount() {
  const { user } = useAuth()
  const currentRole = getEffectiveRole(user)
  const { t } = usePreferences()

  return (
    <AccountApprovalPage
      title={t("account.driver_requests", "Driver Approval Requests")}
      requestedRole="driver"
      roleLabel={t("role.driver", "Driver")}
      LayoutComponent={currentRole === "admin_operational" ? AdminLayout : undefined}
      documents={[
        {
          label: "SIM",
          column: "sim_url",
          folder: "sim",
        },
      ]}
    />
  )
}

import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import { usePreferences } from "../../../hooks/usePreferences"

export default function OperationalAdminAccount() {
  const { t } = usePreferences()
  return (
    <AccountApprovalPage
      title={t("account.operational_requests", "Operational Admin Approval Requests")}
      requestedRole="admin_operational"
      roleLabel={t("role.admin_operational", "Admin Operational")}
      documents={[]}
    />
  )
}

import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import { usePreferences } from "../../../hooks/usePreferences"

export default function AdminAccount() {
  const { t } = usePreferences()
  return (
    <AccountApprovalPage
      title={t("account.super_admin_management", "Super Admin Account Management")}
      requestedRole="super_admin"
      roleLabel={t("role.super_admin", "Super Admin")}
      mode="admin"
      documents={[]}
    />
  )
}

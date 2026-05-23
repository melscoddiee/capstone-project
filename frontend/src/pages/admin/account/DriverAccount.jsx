import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import AdminLayout from "../../../components/layout/AdminLayout"
import { useAuth } from "../../../context/AuthContext"
import { getEffectiveRole } from "../../../utils/authFlow"

export default function DriverAccount() {
  const { user } = useAuth()
  const currentRole = getEffectiveRole(user)

  return (
    <AccountApprovalPage
      title="Driver Approval Requests"
      requestedRole="driver"
      roleLabel="Driver"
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

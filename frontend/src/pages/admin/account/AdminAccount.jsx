import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function AdminAccount() {
  return (
    <AccountApprovalPage
      title="Super Admin Account Management"
      requestedRole="super_admin"
      roleLabel="Super Admin"
      mode="admin"
      documents={[]}
    />
  )
}

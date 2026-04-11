import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function AdminAccount() {
  return (
    <AccountApprovalPage
      title="Admin Account Management"
      requestedRole="admin"
      roleLabel="Admin"
      mode="admin"
      documents={[]}
    />
  )
}

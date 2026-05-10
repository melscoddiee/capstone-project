import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function OperationalAdminAccount() {
  return (
    <AccountApprovalPage
      title="Operational Admin Approval Requests"
      requestedRole="admin_operational"
      roleLabel="Admin Operational"
      documents={[]}
    />
  )
}

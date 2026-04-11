import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function DriverAccount() {
  return (
    <AccountApprovalPage
      title="Driver Approval Requests"
      requestedRole="driver"
      roleLabel="Driver"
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

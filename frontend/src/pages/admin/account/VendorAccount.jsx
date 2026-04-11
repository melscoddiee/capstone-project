import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function VendorAccount() {
  return (
    <AccountApprovalPage
      title="Vendor Approval Requests"
      requestedRole="vendor"
      roleLabel="Vendor"
      documents={[
        {
          label: "License",
          column: "license_url",
          folder: "vendor",
        },
        {
          label: "Env Permit",
          column: "env_url",
          folder: "vendor",
        },
        {
          label: "Safety Cert",
          column: "safety_url",
          folder: "vendor",
        },
      ]}
    />
  )
}

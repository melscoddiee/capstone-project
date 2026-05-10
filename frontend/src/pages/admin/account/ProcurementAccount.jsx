import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"

export default function ProcurementAccount() {
  return (
    <AccountApprovalPage
      title="Procurement Staff Approval Requests"
      requestedRole="procurement_staff"
      roleLabel="Procurement Staff"
      documents={[
        {
          label: "Employee ID",
          column: "employee_card_url",
          folder: "procurement",
        },
      ]}
    />
  )
}

import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import { usePreferences } from "../../../hooks/usePreferences"

export default function ProcurementAccount() {
  const { t } = usePreferences()
  return (
    <AccountApprovalPage
      title={t("account.procurement_requests", "Procurement Staff Approval Requests")}
      requestedRole="procurement_staff"
      roleLabel={t("role.procurement_staff", "Procurement Staff")}
      documents={[
        {
          label: t("account.employee_id", "Employee ID"),
          column: "employee_card_url",
          folder: "procurement",
        },
      ]}
    />
  )
}

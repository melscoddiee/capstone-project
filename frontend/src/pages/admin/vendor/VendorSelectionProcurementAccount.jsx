import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import VendorSelectionLayout from "../../../components/layout/VendorSelectionLayout"

export default function VendorSelectionProcurementAccount() {
  return (
    <AccountApprovalPage
      title="Procurement Staff Approval Requests"
      requestedRole="procurement_staff"
      roleLabel="Procurement Staff"
      LayoutComponent={VendorSelectionLayout}
      detailBasePath="/admin/vendor/account"
    />
  )
}

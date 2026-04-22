import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import VendorSelectionLayout from "../../../components/layout/VendorSelectionLayout"

export default function VendorSelectionVendorAccount() {
  return (
    <AccountApprovalPage
      title="Vendor Approval Requests"
      requestedRole="vendor"
      roleLabel="Vendor"
      LayoutComponent={VendorSelectionLayout}
      detailBasePath="/admin/vendor/account"
    />
  )
}

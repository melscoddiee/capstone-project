import AccountApprovalPage from "../../../components/admin/AccountApprovalPage"
import VendorSelectionLayout from "../../../components/layout/VendorSelectionLayout"
import { usePreferences } from "../../../hooks/usePreferences"

export default function VendorSelectionVendorAccount() {
  const { t } = usePreferences()
  return (
    <AccountApprovalPage
      title={t("account.vendor_approval_requests", "Vendor Approval Requests")}
      requestedRole="vendor"
      roleLabel={t("role.vendor", "Vendor")}
      LayoutComponent={VendorSelectionLayout}
      detailBasePath="/admin/vendor/account"
    />
  )
}

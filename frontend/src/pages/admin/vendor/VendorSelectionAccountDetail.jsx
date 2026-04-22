import AccountDetail from "../account/AccountDetail"
import VendorSelectionLayout from "../../../components/layout/VendorSelectionLayout"

export default function VendorSelectionAccountDetail() {
  return (
    <AccountDetail
      LayoutComponent={VendorSelectionLayout}
      backPathBase="/admin/vendor/account"
    />
  )
}

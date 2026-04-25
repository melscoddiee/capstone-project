import { useCallback } from "react"
import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  getDrivers,
  getVehicleOptions,
  toggleDriverStatus,
  updateDriver,
} from "../../lib/resourceApi"

export default function DriverManagementPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"

  const driverStatusOptions = [
    { value: "active", label: t("status.active", "Active") },
    { value: "inactive", label: t("status.inactive", "Inactive") },
  ]

  const loadContext = useCallback(async () => ({
    vehicleOptions: await getVehicleOptions(),
  }), [])

  return (
    <ResourceDataPage
      title={t("resource.driver_title", "Driver Management")}
      description={t(
        "resource.driver_desc",
        "Operational driver master data used for route assignment, confirmation, and route monitoring. New drivers should ideally still come from the account approval flow."
      )}
      fetcher={getDrivers}
      loadContext={loadContext}
      canCreate={false}
      updateAction={updateDriver}
      toggleActiveAction={toggleDriverStatus}
      activeResolver={(row) => row.status === "active"}
      formDescription={t(
        "resource.driver_form_desc",
        "Operational driver details can be updated here, but account creation is still safer through the approval flow."
      )}
      searchPlaceholder={t("resource.driver_search", "Search driver code, name, phone, profile ID, or vehicle")}
      stats={[
        { label: t("pickup.total_jobs", "Total Jobs"), getValue: (rows) => rows.length },
        { label: t("status.active", "Active"), getValue: (rows) => rows.filter((item) => item.status === "active").length },
        { label: t("status.inactive", "Inactive"), getValue: (rows) => rows.filter((item) => item.status !== "active").length },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Driver Code", accessor: "driver_code" },
        { label: "Profile ID", accessor: "profile_id", muted: true },
        { label: t("common.full_name", "Full Name"), accessor: "full_name" },
        { label: t("common.phone_number", "Phone Number"), accessor: "phone" },
        { label: "Default Vehicle ID", accessor: "default_vehicle_id", muted: true },
        { label: "Default Vehicle", accessor: "default_vehicle_code" },
        { label: t("route_opt.status", "Status"), accessor: "status", type: "status" },
        {
          label: t("pickup.column_created", "Created"),
          accessor: (row) => (row.created_at ? new Date(row.created_at).toLocaleString(locale) : "-"),
        },
        {
          label: "Updated At",
          accessor: (row) => (row.updated_at ? new Date(row.updated_at).toLocaleString(locale) : "-"),
        },
      ]}
      formFields={[
        { name: "driver_code", label: "Driver Code", required: true, placeholder: "DRV-01" },
        { name: "profile_id", label: "Profile ID", placeholder: "UUID profile" },
        { name: "full_name", label: t("common.full_name", "Full Name"), required: true, placeholder: "Driver Wayan" },
        { name: "phone", label: t("common.phone_number", "Phone Number"), placeholder: "08123456789" },
        { name: "default_vehicle_id", label: "Default Vehicle", type: "select", optionsKey: "vehicleOptions" },
        { name: "status", label: t("route_opt.status", "Status"), type: "select", required: true, options: driverStatusOptions, defaultValue: "active" },
      ]}
    />
  )
}

import ResourceDataPage from "../../components/admin/ResourceDataPage"
import {
  getDrivers,
  getVehicleOptions,
  toggleDriverStatus,
  updateDriver,
} from "../../lib/resourceApi"

const driverStatusOptions = [
  { value: "active", label: "active" },
  { value: "inactive", label: "inactive" },
]

export default function DriverManagementPage() {
  return (
    <ResourceDataPage
      title="Driver Management"
      description="Operational driver master data used for route assignment, confirmation, and route monitoring. New drivers should ideally still come from the account approval flow."
      fetcher={getDrivers}
      loadContext={async () => ({
        vehicleOptions: await getVehicleOptions(),
      })}
      canCreate={false}
      updateAction={updateDriver}
      toggleActiveAction={toggleDriverStatus}
      activeResolver={(row) => row.status === "active"}
      formDescription="Operational driver details can be updated here, but account creation is still safer through the approval flow."
      searchPlaceholder="Search driver code, name, phone, profile ID, or vehicle"
      stats={[
        { label: "Total Drivers", getValue: (rows) => rows.length },
        { label: "Active", getValue: (rows) => rows.filter((item) => item.status === "active").length },
        { label: "Inactive", getValue: (rows) => rows.filter((item) => item.status !== "active").length },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Driver Code", accessor: "driver_code" },
        { label: "Profile ID", accessor: "profile_id", muted: true },
        { label: "Full Name", accessor: "full_name" },
        { label: "Phone", accessor: "phone" },
        { label: "Default Vehicle ID", accessor: "default_vehicle_id", muted: true },
        { label: "Default Vehicle", accessor: "default_vehicle_code" },
        { label: "Status", accessor: "status", type: "status" },
        {
          label: "Created At",
          accessor: (row) => (row.created_at ? new Date(row.created_at).toLocaleString("id-ID") : "-"),
        },
        {
          label: "Updated At",
          accessor: (row) => (row.updated_at ? new Date(row.updated_at).toLocaleString("id-ID") : "-"),
        },
      ]}
      formFields={[
        { name: "driver_code", label: "Driver Code", required: true, placeholder: "DRV-01" },
        { name: "profile_id", label: "Profile ID", placeholder: "UUID profile" },
        { name: "full_name", label: "Full Name", required: true, placeholder: "Driver Wayan" },
        { name: "phone", label: "Phone", placeholder: "08123456789" },
        { name: "default_vehicle_id", label: "Default Vehicle", type: "select", optionsKey: "vehicleOptions" },
        { name: "status", label: "Status", type: "select", required: true, options: driverStatusOptions, defaultValue: "active" },
      ]}
    />
  )
}

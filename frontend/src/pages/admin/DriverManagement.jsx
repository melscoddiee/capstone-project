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
  const { t } = usePreferences()

  const driverStatusOptions = [
    { value: "active", label: t("status.active", "Active") },
    { value: "inactive", label: t("status.inactive", "Inactive") },
  ]

  const availabilityMeta = {
    available: {
      label: t("resource.availability_available", "Tersedia"),
      className: "bg-emerald-100 text-emerald-700",
    },
    busy: {
      label: t("resource.availability_busy", "Bertugas"),
      className: "bg-amber-100 text-amber-700",
    },
    full: {
      label: t("resource.availability_full", "Penuh"),
      className: "bg-red-100 text-red-700",
    },
    unavailable: {
      label: t("resource.availability_unavailable", "Cuti"),
      className: "bg-purple-100 text-purple-700",
    },
  }

  const renderAvailability = (row) => {
    const meta = availabilityMeta[row.availability] || availabilityMeta.available
    return (
      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${meta.className}`}>
        {meta.label}
      </span>
    )
  }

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
      searchPlaceholder={t("resource.driver_search", "Search driver ID, name, phone, or vehicle")}
      stats={[
        { label: t("resource.total_active", "Total aktif"), getValue: (rows) => rows.filter((item) => item.status === "active").length },
        { label: t("resource.available_now", "Tersedia sekarang"), getValue: (rows) => rows.filter((item) => item.status === "active" && item.availability === "available").length },
        { label: t("resource.on_duty", "Sedang bertugas"), getValue: (rows) => rows.filter((item) => item.status === "active" && item.availability && item.availability !== "available").length },
      ]}
      columns={[
        { label: "Driver ID", accessor: "driver_code" },
        { label: t("common.full_name", "Full Name"), accessor: "full_name" },
        { label: t("common.phone_number", "Phone Number"), accessor: "phone" },
        { label: t("route_opt.status", "Status"), accessor: "status", type: "status" },
        { label: t("resource.availability", "Ketersediaan"), accessor: renderAvailability },
        { label: t("resource.active_routes", "Rute aktif"), accessor: (row) => row.active_route_count ?? 0 },
        { label: t("resource.routes_today", "Hari ini"), accessor: (row) => row.today_route_count ?? 0 },
      ]}
      formFields={[
        { name: "driver_code", label: "Driver ID", readOnly: true, placeholder: "DRV-ECO-001" },
        { name: "id", label: "Internal Driver Record ID", readOnly: true },
        { name: "profile_id", label: "Internal Account / Profile ID", readOnly: true },
        { name: "full_name", label: t("common.full_name", "Full Name"), required: true, placeholder: "Driver Wayan" },
        { name: "phone", label: t("common.phone_number", "Phone Number"), placeholder: "08123456789" },
        { name: "default_vehicle_id", label: "Default Vehicle", type: "select", optionsKey: "vehicleOptions" },
        { name: "status", label: t("route_opt.status", "Status"), type: "select", required: true, options: driverStatusOptions, defaultValue: "active" },
      ]}
    />
  )
}

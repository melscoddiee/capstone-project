import { useCallback } from "react"
import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  createVehicle,
  getDepotOptions,
  getVendorProviderOptions,
  getVehicles,
  toggleVehicleActive,
  updateVehicle,
} from "../../lib/resourceApi"

export default function VehicleManagementPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"

  const vehicleStatusOptions = [
    { value: "available", label: t("status.available", "Available") },
    { value: "in_use", label: t("status.in_use", "In Use") },
    { value: "maintenance", label: t("status.maintenance", "Maintenance") },
    { value: "inactive", label: t("status.inactive", "Inactive") },
  ]

  const vehicleTypeOptions = [
    { value: "pickup", label: t("resource.vehicle_type_pickup") },
    { value: "motor", label: t("resource.vehicle_type_motor") },
    { value: "truck", label: t("resource.vehicle_type_truck") },
    { value: "van", label: t("resource.vehicle_type_van") },
  ]

  const simClassOptions = [
    "SIM A",
    "SIM A UMUM",
    "SIM B1",
    "SIM B1 UMUM",
    "SIM B2",
    "SIM B2 UMUM",
    "SIM C",
  ].map((value) => ({ value, label: value }))

  const loadContext = useCallback(async () => ({
    depotOptions: await getDepotOptions(),
    vendorProviderOptions: await getVendorProviderOptions(),
  }), [])

  return (
    <ResourceDataPage
      title={t("resource.vehicle_title", "Vehicle Management")}
      description={t(
        "resource.vehicle_desc",
        "Vehicle master data including capacity, vehicle status, and home depot used as the main reference for route optimization."
      )}
      fetcher={getVehicles}
      loadContext={loadContext}
      createAction={createVehicle}
      updateAction={updateVehicle}
      toggleActiveAction={toggleVehicleActive}
      createLabel={t("resource.vehicle_add", "Add Vehicle")}
      formDescription={t(
        "resource.vehicle_form_desc",
        "Vehicles are stored as operational fleet master data. If a vehicle is no longer used, setting it inactive is safer than deleting it."
      )}
      searchLabel={t("resource.vehicle_search", "Search vehicle code, plate number, depot, type, or status")}
      filters={[
        {
          name: "vehicle_type",
          label: t("resource.vehicle_type"),
          options: vehicleTypeOptions,
        },
        {
          name: "status",
          label: t("route_opt.status", "Status"),
          options: vehicleStatusOptions,
        },
        {
          name: "active",
          label: t("status.active", "Active"),
          options: [
            { value: "true", label: t("status.active", "Active") },
            { value: "false", label: t("status.inactive", "Inactive") },
          ],
        },
      ]}
      stats={[
        { label: t("pickup.total_jobs", "Total Jobs"), getValue: (rows) => rows.length },
        { label: t("status.available", "Available"), getValue: (rows) => rows.filter((item) => item.status === "available").length },
        { label: t("status.active", "Active"), getValue: (rows) => rows.filter((item) => item.active).length },
        {
          label: "Avg Capacity",
          getValue: (rows) =>
            rows.length
              ? Math.round(rows.reduce((sum, item) => sum + (item.capacity_bag || 0), 0) / rows.length)
              : 0,
        },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Vehicle Code", accessor: "vehicle_code" },
        { label: "Legacy ID", accessor: "legacy_vehicle_id", muted: true },
        { label: "Type", accessor: "vehicle_type" },
        { label: "Required SIM", accessor: "required_sim_class" },
        { label: "Capacity Bag", accessor: (row) => row.capacity_bag ?? "-" },
        { label: "Plate Number", accessor: "plate_number" },
        { label: "Depot ID", accessor: "depot_id", muted: true },
        { label: "Depot", accessor: "depot_name" },
        { label: "Vendor Provider", accessor: "vendor_provider_name" },
        { label: t("route_opt.status", "Status"), accessor: "status", type: "status" },
        { label: "Fuel Type", accessor: "fuel_type" },
        { label: "Fuel Efficiency", accessor: (row) => row.fuel_efficiency_kmpl ?? "-" },
        { label: t("status.active", "Active"), accessor: "active", type: "status" },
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
        { name: "vehicle_code", label: "Vehicle Code", required: true, placeholder: "TRK-01" },
        { name: "legacy_vehicle_id", label: "Legacy Vehicle ID", placeholder: "1" },
        { name: "vehicle_type", label: t("resource.vehicle_type"), type: "select", required: true, options: vehicleTypeOptions },
        {
          name: "required_sim_class",
          label: "Required SIM",
          type: "select",
          required: true,
          options: simClassOptions,
          defaultValue: "SIM A",
          helpText: "Minimum SIM class used by competency checks and route assignment.",
        },
        { name: "capacity_bag", label: "Capacity Bag", type: "number", required: true, placeholder: "190" },
        { name: "plate_number", label: "Plate Number", placeholder: "B-1000" },
        { name: "depot_id", label: "Depot", type: "select", required: true, optionsKey: "depotOptions" },
        {
          name: "vendor_id",
          label: "Vendor Provider",
          type: "select",
          optionsKey: "vendorProviderOptions",
          helpText: "Optional bridge from procurement vendor selection to operational fleet.",
        },
        { name: "status", label: t("route_opt.status", "Status"), type: "select", required: true, options: vehicleStatusOptions, defaultValue: "available" },
        { name: "fuel_type", label: "Fuel Type", placeholder: "diesel" },
        { name: "fuel_efficiency_kmpl", label: "Fuel Efficiency KM/L", type: "number", placeholder: "8" },
        { name: "active", label: t("status.active", "Active"), type: "checkbox", defaultValue: true, checkboxLabel: t("status.active", "Active") },
      ]}
    />
  )
}

import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  createPickupNode,
  getPickupNodes,
  togglePickupNodeActive,
  updatePickupNode,
} from "../../lib/resourceApi"

const containerSizeOptions = [
  { value: "S", label: "S" },
  { value: "M", label: "M" },
  { value: "L", label: "L" },
]

const serviceTypes = ["anorganic", "organic", "mixed"]

export default function PickupNodesPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"
  const serviceTypeOptions = serviceTypes.map((value) => ({
    value,
    label: t(`resource.service_type_${value}`),
  }))

  return (
    <ResourceDataPage
      title={t("resource.node_title", "Pickup Nodes")}
      description={t(
        "resource.node_desc",
        "Pickup location master data used as the main reference for pickup jobs, clustering, and route optimization."
      )}
      fetcher={getPickupNodes}
      createAction={createPickupNode}
      updateAction={updatePickupNode}
      toggleActiveAction={togglePickupNodeActive}
      createLabel={t("resource.node_add", "Add Pickup Node")}
      formDescription={t(
        "resource.node_form_desc",
        "You can manage the full pickup node master data here. For nodes that should no longer be used, setting them inactive is safer than removing them."
      )}
      loadingMessage={t(
        "resource.node_loading",
        "Loading pickup nodes from the backend. Please wait while we prepare the latest master data."
      )}
      searchLabel={t("resource.node_search", "Search node code, node name, address, area, latitude, longitude, or service type")}
      filters={[
        {
          name: "service_type",
          label: t("resource.service_type"),
          options: serviceTypeOptions,
        },
        {
          name: "container_size_type",
          label: t("resource.container_size"),
          options: containerSizeOptions,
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
        { label: "Active Nodes", getValue: (rows) => rows.filter((item) => item.active).length },
        {
          label: "Service Areas",
          getValue: (rows) => new Set(rows.map((item) => item.service_area).filter(Boolean)).size,
        },
        {
          label: "Avg Capacity Eq.",
          getValue: (rows) =>
            rows.length
              ? Math.round(
                  rows.reduce((sum, item) => sum + (item.capacity_equivalent_m || 0), 0) / rows.length
                )
              : 0,
        },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Node Code", accessor: "node_code" },
        { label: "Legacy ID", accessor: "legacy_node_id", muted: true },
        { label: "Node Name", accessor: "node_name" },
        { label: "Address", accessor: "address" },
        { label: "Village", accessor: "village" },
        { label: "District", accessor: "district" },
        { label: "City/Regency", accessor: "city_regency" },
        { label: "Service Area", accessor: "service_area" },
        { label: "Latitude", accessor: "latitude" },
        { label: "Longitude", accessor: "longitude" },
        { label: "Container Count", accessor: (row) => row.container_count ?? "-" },
        { label: t("resource.container_size"), accessor: "container_size_type" },
        { label: "Capacity Eq. M", accessor: (row) => row.capacity_equivalent_m ?? "-" },
        { label: t("resource.service_type"), accessor: "service_type" },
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
        { name: "node_code", label: "Node Code", required: true, placeholder: "ND-001" },
        { name: "legacy_node_id", label: "Legacy Node ID", placeholder: "1" },
        { name: "node_name", label: "Node Name", required: true, placeholder: "Pickup Node ND-001" },
        {
          name: "address",
          label: "Address",
          type: "textarea",
          required: true,
          fullWidth: true,
          placeholder: "Jl. Raya Padonan No.312, Tibubeneng, Kuta Utara, Badung, Bali",
        },
        { name: "village", label: "Village", placeholder: "Tibubeneng" },
        { name: "district", label: "District", placeholder: "Kuta Utara" },
        { name: "city_regency", label: "City / Regency", placeholder: "Badung" },
        { name: "service_area", label: "Service Area", placeholder: "Canggu" },
        { name: "latitude", label: "Latitude", type: "number", required: true, placeholder: "-8.626124" },
        { name: "longitude", label: "Longitude", type: "number", required: true, placeholder: "115.164822" },
        { name: "container_count", label: "Container Count", type: "number", placeholder: "1" },
        { name: "container_size_type", label: "Container Size Type", type: "select", options: containerSizeOptions },
        { name: "capacity_equivalent_m", label: "Capacity Equivalent M", type: "number", placeholder: "2" },
        { name: "service_type", label: t("resource.service_type"), type: "select", options: serviceTypeOptions },
        { name: "active", label: t("status.active", "Active"), type: "checkbox", defaultValue: true, checkboxLabel: t("status.active", "Active") },
      ]}
    />
  )
}

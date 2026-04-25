import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  createDepot,
  getDepots,
  toggleDepotActive,
  updateDepot,
} from "../../lib/resourceApi"

export default function DepotManagementPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"

  return (
    <ResourceDataPage
      title={t("resource.depot_title", "Depot Management")}
      description={t(
        "resource.depot_desc",
        "Depot or operational warehouse master data. Depots act as the starting and ending points of routes and as the home base for vehicles."
      )}
      fetcher={getDepots}
      createAction={createDepot}
      updateAction={updateDepot}
      toggleActiveAction={toggleDepotActive}
      createLabel={t("resource.depot_add", "Add Depot")}
      formDescription={t(
        "resource.depot_form_desc",
        "Use this page to keep depot master data clean and consistent. Updating the active status is safer than hard deleting a record."
      )}
      searchPlaceholder={t("resource.depot_search", "Search depot code, depot name, address, latitude, or longitude")}
      stats={[
        { label: t("pickup.total_jobs", "Total Jobs"), getValue: (rows) => rows.length },
        { label: t("status.active", "Active"), getValue: (rows) => rows.filter((item) => item.active).length },
        { label: t("status.inactive", "Inactive"), getValue: (rows) => rows.filter((item) => !item.active).length },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Depot Code", accessor: "depot_code" },
        { label: "Name", accessor: "name" },
        { label: "Address", accessor: "address" },
        { label: "Latitude", accessor: "latitude" },
        { label: "Longitude", accessor: "longitude" },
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
        { name: "depot_code", label: "Depot Code", required: true, placeholder: "DPT-01" },
        { name: "name", label: "Depot Name", required: true, placeholder: "EcoBali Main Depot" },
        {
          name: "address",
          label: "Address",
          type: "textarea",
          required: true,
          fullWidth: true,
          placeholder: "Jl. Raya Padonan No.312, Tibubeneng, Kuta Utara, Badung, Bali",
        },
        { name: "latitude", label: "Latitude", type: "number", required: true, placeholder: "-8.626124" },
        { name: "longitude", label: "Longitude", type: "number", required: true, placeholder: "115.164822" },
        { name: "active", label: t("status.active", "Active"), type: "checkbox", defaultValue: true, checkboxLabel: t("status.active", "Active") },
      ]}
    />
  )
}

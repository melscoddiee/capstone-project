import ResourceDataPage from "../../components/admin/ResourceDataPage"
import {
  createDepot,
  getDepots,
  toggleDepotActive,
  updateDepot,
} from "../../lib/resourceApi"

export default function DepotManagementPage() {
  return (
    <ResourceDataPage
      title="Depot Management"
      description="Depot or operational warehouse master data. Depots act as the starting and ending points of routes and as the home base for vehicles."
      fetcher={getDepots}
      createAction={createDepot}
      updateAction={updateDepot}
      toggleActiveAction={toggleDepotActive}
      createLabel="Add Depot"
      formDescription="Use this page to keep depot master data clean and consistent. Updating the active status is safer than hard deleting a record."
      searchPlaceholder="Search depot code, depot name, address, latitude, or longitude"
      stats={[
        { label: "Total Depots", getValue: (rows) => rows.length },
        { label: "Active", getValue: (rows) => rows.filter((item) => item.active).length },
        { label: "Inactive", getValue: (rows) => rows.filter((item) => !item.active).length },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Depot Code", accessor: "depot_code" },
        { label: "Name", accessor: "name" },
        { label: "Address", accessor: "address" },
        { label: "Latitude", accessor: "latitude" },
        { label: "Longitude", accessor: "longitude" },
        { label: "Active", accessor: "active", type: "status" },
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
        { name: "active", label: "Active", type: "checkbox", defaultValue: true, checkboxLabel: "Depot is active" },
      ]}
    />
  )
}

import ResourceDataPage from "../../components/admin/ResourceDataPage"
import {
  createPickupSchedule,
  getPickupNodeOptions,
  getPickupSchedules,
  togglePickupScheduleActive,
  updatePickupSchedule,
} from "../../lib/resourceApi"

const pickupDayOptions = [
  { value: "monday", label: "monday" },
  { value: "tuesday", label: "tuesday" },
  { value: "wednesday", label: "wednesday" },
  { value: "thursday", label: "thursday" },
  { value: "friday", label: "friday" },
  { value: "saturday", label: "saturday" },
  { value: "sunday", label: "sunday" },
]

export default function PickupSchedulesPage() {
  return (
    <ResourceDataPage
      title="Pickup Schedules"
      description="Pickup schedule master data per node. This data becomes the backend basis for generating daily pickup jobs before they move into the Pickup Data menu."
      fetcher={getPickupSchedules}
      loadContext={async () => ({
        pickupNodeOptions: await getPickupNodeOptions(),
      })}
      createAction={createPickupSchedule}
      updateAction={updatePickupSchedule}
      toggleActiveAction={togglePickupScheduleActive}
      createLabel="Add Schedule"
      formDescription="Schedules are linked directly to pickup nodes. Changes here will affect how daily pickup jobs are generated."
      searchPlaceholder="Search node code, node name, pickup day, area, or pickup node ID"
      stats={[
        { label: "Total Schedules", getValue: (rows) => rows.length },
        { label: "Active", getValue: (rows) => rows.filter((item) => item.active).length },
        {
          label: "Unique Nodes",
          getValue: (rows) => new Set(rows.map((item) => item.pickup_node_id)).size,
        },
        {
          label: "Pickup Days",
          getValue: (rows) => new Set(rows.map((item) => item.pickup_day)).size,
        },
      ]}
      columns={[
        { label: "ID", accessor: "id", muted: true },
        { label: "Pickup Node ID", accessor: "pickup_node_id", muted: true },
        { label: "Node Code", accessor: "node_code" },
        { label: "Node Name", accessor: "node_name" },
        { label: "Area", accessor: "service_area" },
        { label: "Pickup Day", accessor: "pickup_day" },
        { label: "Freq / Week", accessor: "frequency_per_week" },
        { label: "Effective Start", accessor: "effective_start_date" },
        { label: "Effective End", accessor: (row) => row.effective_end_date || "-" },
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
        { name: "pickup_node_id", label: "Pickup Node", type: "select", required: true, optionsKey: "pickupNodeOptions" },
        { name: "pickup_day", label: "Pickup Day", type: "select", required: true, options: pickupDayOptions },
        { name: "frequency_per_week", label: "Frequency / Week", type: "number", required: true, defaultValue: 1 },
        { name: "effective_start_date", label: "Effective Start Date", type: "date" },
        { name: "effective_end_date", label: "Effective End Date", type: "date" },
        { name: "active", label: "Active", type: "checkbox", defaultValue: true, checkboxLabel: "Schedule is active" },
      ]}
    />
  )
}

import { useCallback } from "react"
import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  createPickupSchedule,
  getPickupNodeOptions,
  getPickupSchedules,
  togglePickupScheduleActive,
  updatePickupSchedule,
} from "../../lib/resourceApi"

export default function PickupSchedulesPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"

  const pickupDayOptions = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ].map((value) => ({
    value,
    label: t(`day.${value}`, value),
  }))

  const loadContext = useCallback(async () => ({
    pickupNodeOptions: await getPickupNodeOptions(),
  }), [])

  return (
    <ResourceDataPage
      title={t("resource.schedule_title", "Pickup Schedules")}
      description={t(
        "resource.schedule_desc",
        "Pickup schedule master data per node. This data becomes the backend basis for generating daily pickup jobs before they move into the Pickup Data menu."
      )}
      fetcher={getPickupSchedules}
      loadContext={loadContext}
      createAction={createPickupSchedule}
      updateAction={updatePickupSchedule}
      toggleActiveAction={togglePickupScheduleActive}
      createLabel={t("resource.schedule_add", "Add Schedule")}
      formDescription={t(
        "resource.schedule_form_desc",
        "Schedules are linked directly to pickup nodes. Changes here will affect how daily pickup jobs are generated."
      )}
      searchLabel={t("resource.schedule_search", "Search node, customer, application, pickup day, payment status, or area")}
      filters={[
        {
          name: "pickup_day",
          label: t("resource.pickup_day"),
          options: pickupDayOptions,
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
        { label: t("status.active", "Active"), getValue: (rows) => rows.filter((item) => item.active).length },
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
        { label: "Application", accessor: "application_code" },
        { label: "Customer", accessor: "customer_name" },
        { label: "Node Code", accessor: "node_code" },
        { label: "Node Name", accessor: "node_name" },
        { label: t("common.area"), accessor: "service_area" },
        { label: "Package", accessor: "package_summary" },
        { label: "Payment", accessor: (row) => row.payment_status?.replaceAll("_", " ") || "-" },
        { label: "Subscription", accessor: (row) => row.subscription_status?.replaceAll("_", " ") || "-" },
        { label: "Source", accessor: "source_channel" },
        { label: t("resource.pickup_day"), accessor: (row) => t(`day.${row.pickup_day}`, row.pickup_day) },
        { label: "Freq / Week", accessor: "frequency_per_week" },
        { label: "Effective Start", accessor: "effective_start_date" },
        { label: "Effective End", accessor: (row) => row.effective_end_date || "-" },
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
        { name: "pickup_node_id", label: "Pickup Node", type: "select", required: true, optionsKey: "pickupNodeOptions" },
        { name: "pickup_day", label: t("resource.pickup_day"), type: "select", required: true, options: pickupDayOptions },
        { name: "frequency_per_week", label: "Frequency / Week", type: "number", required: true, defaultValue: 1 },
        { name: "effective_start_date", label: "Effective Start Date", type: "date" },
        { name: "effective_end_date", label: "Effective End Date", type: "date" },
        { name: "active", label: t("status.active", "Active"), type: "checkbox", defaultValue: true, checkboxLabel: t("status.active", "Active") },
      ]}
    />
  )
}

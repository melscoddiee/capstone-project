import { useCallback, useMemo, useState } from "react"
import ResourceDataPage from "../../components/admin/ResourceDataPage"
import { usePreferences } from "../../hooks/usePreferences"
import {
  sanitizeFullName,
  sanitizePhoneNumber,
  validateFullName,
  validatePhoneNumber,
} from "../../utils/authValidation"
import {
  getDrivers,
  getVehicleOptions,
  toggleDriverStatus,
  updateDriver,
} from "../../lib/resourceApi"

export default function DriverManagementPage() {
  const { t } = usePreferences()
  const [availabilityDate, setAvailabilityDate] = useState(() => new Date().toISOString().slice(0, 10))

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
    emergency_unavailable: {
      label: t("resource.availability_emergency_unavailable", "Emergency Unavailable"),
      className: "bg-rose-100 text-rose-700",
    },
  }

  const renderAvailability = (row) => {
    const emergencyReasons = new Set(["accident", "medical_emergency", "driver_cannot_continue", "driver_emergency_stop"])
    const isEmergencyUnavailable =
      row.availability === "unavailable" &&
      (row.unavailability_source === "route_issue" || emergencyReasons.has(row.unavailability_reason_type))
    const meta = isEmergencyUnavailable
      ? availabilityMeta.emergency_unavailable
      : availabilityMeta[row.availability] || availabilityMeta.available

    return (
      <div className="flex flex-col gap-1">
        <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ${meta.className}`}>
          {meta.label}
        </span>
        {row.availability === "unavailable" && row.unavailability_reason_type ? (
          <span className="text-xs text-slate-500">
            {t(`driver.leave_reason_${row.unavailability_reason_type}`, row.unavailability_reason_type.replaceAll("_", " "))}
          </span>
        ) : null}
      </div>
    )
  }

  const renderCompetency = (row) => {
    const ready = row.competency_ready
    const status = row.competency_status || "not_scheduled"
    return (
      <div className="flex min-w-[150px] flex-col gap-1">
        <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ${
          ready ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
        }`}>
          {ready ? "Eligible" : status.replaceAll("_", " ")}
        </span>
        <span className="text-xs text-slate-500">
          {(row.eligible_vehicle_types || []).join(", ") || row.competency_vehicle_type || "No vehicle competency"}
        </span>
      </div>
    )
  }

  const loadDrivers = useCallback(() => getDrivers(availabilityDate), [availabilityDate])
  const loadContext = useCallback(async () => ({
    vehicleOptions: await getVehicleOptions(),
  }), [])
  const availabilityToolbar = useMemo(
    () => (
      <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 md:min-w-[190px]">
        {t("resource.availability_date", "Availability Date")}
        <input
          type="date"
          value={availabilityDate}
          onChange={(event) => setAvailabilityDate(event.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium normal-case tracking-normal text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
        <span className="text-[11px] font-medium normal-case tracking-normal text-slate-500">
          {t("resource.selected_date_iso", "Selected")}: {availabilityDate}
        </span>
      </label>
    ),
    [availabilityDate, t]
  )

  return (
    <ResourceDataPage
      key={availabilityDate}
      title={t("resource.driver_title", "Driver Management")}
      description={t(
        "resource.driver_desc",
        "Operational driver master data used for route assignment, confirmation, and route monitoring. New drivers should ideally still come from the account approval flow."
      )}
      fetcher={loadDrivers}
      loadContext={loadContext}
      toolbarExtra={availabilityToolbar}
      canCreate={false}
      updateAction={updateDriver}
      toggleActiveAction={toggleDriverStatus}
      activeResolver={(row) => row.status === "active"}
      formDescription={t(
        "resource.driver_form_desc",
        "Operational driver details can be updated here, but account creation is still safer through the approval flow."
      )}
      searchLabel={t("resource.driver_search", "Search driver ID, name, phone, or vehicle")}
      filters={[
        {
          name: "status",
          label: t("route_opt.status", "Status"),
          options: driverStatusOptions,
        },
        {
          name: "availability",
          label: t("resource.availability", "Availability"),
          options: [
            { value: "available", label: t("resource.availability_available", "Available") },
            { value: "busy", label: t("resource.availability_busy", "On duty") },
            { value: "full", label: t("resource.availability_full", "Full") },
            { value: "unavailable", label: t("resource.availability_unavailable", "Unavailable") },
          ],
        },
        {
          name: "competency_ready",
          label: "Competency",
          options: [
            { value: "true", label: "Eligible" },
            { value: "false", label: "Needs action" },
          ],
        },
      ]}
      stats={[
        { label: t("resource.total_active", "Total aktif"), getValue: (rows) => rows.filter((item) => item.status === "active").length },
        { label: t("resource.available_selected_date", "Available on selected date"), getValue: (rows) => rows.filter((item) => item.status === "active" && item.availability === "available").length },
        { label: t("resource.on_duty_selected_date", "On duty on selected date"), getValue: (rows) => rows.filter((item) => item.status === "active" && item.selected_date_active_route_count > 0).length },
        { label: "Competency eligible", getValue: (rows) => rows.filter((item) => item.status === "active" && item.competency_ready).length },
      ]}
      columns={[
        { label: "Driver ID", accessor: "driver_code" },
        { label: t("common.full_name", "Full Name"), accessor: "full_name" },
        { label: t("common.phone_number", "Phone Number"), accessor: "phone" },
        { label: t("route_opt.status", "Status"), accessor: "status", type: "status" },
        { label: t("resource.availability", "Ketersediaan"), accessor: renderAvailability },
        { label: "SIM", accessor: (row) => `${row.sim_class || "-"} · ${row.sim_status || "pending"}` },
        { label: "SIM Expiry", accessor: (row) => row.sim_expiry_date || "-" },
        { label: "Competency", accessor: renderCompetency },
        { label: "Valid Until", accessor: (row) => row.competency_valid_until || "-" },
        { label: "Completed / Issues", accessor: (row) => `${row.performance?.completed_routes || 0} / ${row.performance?.issue_count || 0}` },
        { label: t("resource.active_routes_now", "Active routes now"), accessor: (row) => row.active_route_count ?? 0 },
        { label: t("resource.routes_selected_date", "Selected date routes"), accessor: (row) => row.today_route_count ?? 0 },
        { label: "Default Vehicle", accessor: "default_vehicle_code" },
        { label: "Vendor Provider", accessor: "vendor_provider_name" },
      ]}
      formFields={[
        { name: "driver_code", label: "Driver ID", readOnly: true, placeholder: "DRV-ECO-001" },
        { name: "id", label: "Internal Driver Record ID", readOnly: true },
        { name: "profile_id", label: "Internal Account / Profile ID", readOnly: true },
        {
          name: "full_name",
          label: t("common.full_name", "Full Name"),
          required: true,
          placeholder: "Driver Wayan",
          sanitize: sanitizeFullName,
          validate: (value) => validateFullName(value, t),
        },
        {
          name: "phone",
          label: t("common.phone_number", "Phone Number"),
          placeholder: "08123456789",
          sanitize: sanitizePhoneNumber,
          validate: (value) => validatePhoneNumber(value, t, { required: false }),
        },
        { name: "default_vehicle_id", label: "Default Vehicle", type: "select", optionsKey: "vehicleOptions" },
        { name: "status", label: t("route_opt.status", "Status"), type: "select", required: true, options: driverStatusOptions, defaultValue: "active" },
      ]}
    />
  )
}

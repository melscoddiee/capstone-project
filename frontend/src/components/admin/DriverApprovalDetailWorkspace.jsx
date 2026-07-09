import { useEffect, useMemo, useState } from "react"

import DashboardIcon from "../layout/DashboardIcon"
import DatePicker from "../ui/DatePicker"
import Input from "../ui/Input"
import NoticeBanner from "../ui/NoticeBanner"
import Select from "../ui/Select"
import { createSignedDocumentUrl } from "../../lib/storage"
import { getDefaultBirthdateView, getTodayInJakartaDate } from "../../lib/date"
import {
  DRIVER_FUEL_TYPE_OPTIONS,
  DRIVER_VEHICLE_TYPE_OPTIONS,
  getBaliCityRegencyOptions,
  getBaliDistrictOptions,
  getCapacityOptionsByVehicleType,
  getFuelEfficiencyOptions,
} from "../../utils/driverOnboardingConfig"
import DriverApprovalActionBar from "./DriverApprovalActionBar"

const TAB_ITEMS = [
  { key: "personal", label: "Personal Info", icon: "user" },
  { key: "vehicle", label: "Vehicle Info", icon: "truck" },
  { key: "documents", label: "Documents", icon: "file" },
  { key: "review", label: "Review Summary", icon: "shield" },
  { key: "notification", label: "Notification", icon: "mail" },
  { key: "timeline", label: "Timeline", icon: "clock" },
]

const SITE_OPTIONS = [
  { value: "ecobali", label: "EcoBali" },
  { value: "jakarta", label: "Jakarta" },
  { value: "surabaya", label: "Surabaya" },
  { value: "all", label: "All Sites" },
]

function formatStatusLabel(status) {
  if (!status) return "Draft"
  return String(status).replace(/_/g, " ")
}

function getStatusBadgeClass(status) {
  if (status === "approved") return "bg-emerald-100 text-emerald-700"
  if (status === "submitted") return "bg-sky-100 text-sky-700"
  if (status === "send_back") return "bg-amber-100 text-amber-800"
  if (status === "on_hold") return "bg-violet-100 text-violet-700"
  if (status === "rejected") return "bg-rose-100 text-rose-700"
  return "bg-slate-100 text-slate-700"
}

function getStatusTone(status) {
  if (status === "approved") return "success"
  if (status === "rejected") return "error"
  return "info"
}

function getStatusMessage(profile) {
  const status = profile?.status

  if (status === "approved") {
    return "Driver account has been approved and can continue into the operational workspace."
  }

  if (status === "send_back") {
    return "This account has been sent back for revision. The driver can update the profile and resubmit after following the review note."
  }

  if (status === "on_hold") {
    return "This account is currently on hold. The driver has been notified that the review is paused pending follow-up from admin."
  }

  if (status === "rejected") {
    return "This account has been rejected. The review note below explains the decision shared with the driver."
  }

  if (status === "submitted") {
    return "The driver has submitted all current onboarding data and is waiting for an admin decision."
  }

  return "This account is still being prepared and has not completed the full approval cycle yet."
}

function getDriverDisplayId(profile) {
  if (profile?.driver_code) return profile.driver_code
  if (profile?.status === "approved") return "Pending setup"
  return "Pending approval"
}

function getReviewerDisplayName(profile) {
  return (
    profile?.reviewer_display_name
    || profile?.reviewer?.full_name
    || profile?.reviewer?.username
    || profile?.reviewer_email
    || (profile?.reviewed_by ? "Admin user" : "-")
  )
}

function formatDateTime(value) {
  if (!value) return "-"

  try {
    return new Date(value).toLocaleString("id-ID")
  } catch {
    return "-"
  }
}

function formatDate(value) {
  if (!value) return "-"

  try {
    return new Date(value).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  } catch {
    return value
  }
}

function SectionCard({ title, children, action = null }) {
  return (
    <section className="rounded-[28px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.22)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{title}</h2>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

function ProfileInfoLine({ icon, value }) {
  return (
    <div className="flex items-center gap-3 text-slate-700 dark:text-slate-200">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 ring-1 ring-slate-200 dark:ring-slate-800">
        <DashboardIcon name={icon} className="h-4 w-4" />
      </span>
      <span className="text-base">{value || "-"}</span>
    </div>
  )
}

function TabButton({ item, active, disabled = false, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-12 items-center gap-3 border-b-2 px-4 py-3 text-sm font-semibold transition ${
        active
          ? "border-teal-500 dark:border-teal-300 text-teal-700 dark:text-teal-100"
          : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
    >
      <DashboardIcon name={item.icon} className="h-4 w-4" />
      {item.label}
    </button>
  )
}

function FieldShell({ label, children }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
      {children}
    </div>
  )
}

function TextField({ label, value, onChange, disabled = false, multiline = false }) {
  return (
    <FieldShell label={label}>
      {multiline ? (
        <textarea
          rows={4}
          value={value || ""}
          onChange={onChange}
          disabled={disabled}
          className={`w-full rounded-2xl border px-4 py-3 text-sm outline-none transition ${
            disabled
              ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400"
              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-teal-500 dark:focus:border-teal-300 focus:ring-2 focus:ring-teal-200 dark:focus:ring-teal-300/20"
          }`}
        />
      ) : (
        <Input
          value={value || ""}
          onChange={onChange}
          disabled={disabled}
          className={disabled ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"}
        />
      )}
    </FieldShell>
  )
}

function SelectField({ label, value, onChange, disabled = false, children, placeholder = "Select option" }) {
  return (
    <FieldShell label={label}>
      <Select
        value={value || ""}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        className={disabled ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"}
      >
        <option value="">{placeholder}</option>
        {children}
      </Select>
    </FieldShell>
  )
}

function VerificationItem({ label, uploaded }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 shadow-[0_10px_26px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.18)]">
      <div className="flex items-center gap-3">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${
            uploaded ? "bg-teal-50 dark:bg-teal-400/10 text-teal-700 dark:text-teal-200 ring-1 ring-teal-200 dark:ring-teal-300/30" : "bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-500 ring-1 ring-slate-200 dark:ring-slate-800"
          }`}
        >
          <DashboardIcon name={uploaded ? "check" : "file"} className="h-4 w-4" />
        </span>
        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</span>
      </div>
      <span
        className={`rounded-full px-3 py-1 text-xs font-semibold ${
          uploaded ? "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-100 ring-1 ring-emerald-200 dark:ring-emerald-300/30" : "bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 ring-1 ring-slate-200 dark:ring-slate-800"
        }`}
      >
        {uploaded ? "Uploaded" : "Pending"}
      </span>
    </div>
  )
}

function MiniMetricCard({ icon, label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 shadow-[0_10px_26px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.18)]">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-400/10 text-sky-700 dark:text-sky-100 ring-1 ring-sky-200 dark:ring-sky-300/20">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-50">{value || "-"}</p>
        </div>
      </div>
    </div>
  )
}

function DocumentCard({ document, value, createdAt, previewUrl, onOpen }) {
  const isImage = /\.(png|jpe?g|gif|webp|svg)$/i.test(String(value || ""))

  return (
    <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 shadow-[0_10px_26px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.18)]">
      <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{document.label}</p>

      <div className="mt-4 flex h-28 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        {value && previewUrl && isImage ? (
          <img src={previewUrl} alt={document.label} className="h-full w-full object-cover" />
        ) : (
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
            <DashboardIcon name={value ? "file" : "upload"} className="h-6 w-6" />
          </span>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
            value ? "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-100 ring-1 ring-emerald-200 dark:ring-emerald-300/30" : "bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400 ring-1 ring-slate-200 dark:ring-slate-800"
          }`}
        >
          <DashboardIcon name={value ? "check" : "clock"} className="h-3.5 w-3.5" />
          {value ? "Uploaded" : "Pending"}
        </span>
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{formatDate(createdAt)}</p>

      <button
        type="button"
        disabled={!value}
        onClick={onOpen}
        className={`mt-4 w-full rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${
          value
            ? "bg-teal-500 text-white hover:bg-teal-400"
            : "cursor-not-allowed bg-white dark:bg-slate-950 text-slate-400 dark:text-slate-500 ring-1 ring-slate-200 dark:ring-slate-800"
        }`}
      >
        View Document
      </button>
    </div>
  )
}

function NotificationPlaceholder() {
  return (
    <SectionCard title="Notification">
      <div className="rounded-[24px] border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-6 py-10 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
          <DashboardIcon name="mail" className="h-6 w-6" />
        </span>
        <p className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-50">Feature on hold</p>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          Notification will be rebuilt later as a shared advanced module for all pages, so this tab is intentionally paused for now.
        </p>
      </div>
    </SectionCard>
  )
}

function SectionEditAction({
  active,
  saving = false,
  onEdit,
  onCancel,
  onSave,
}) {
  if (active) {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="inline-flex min-h-10 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex min-h-10 items-center justify-center rounded-2xl border border-teal-300 dark:border-teal-300/60 bg-teal-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onEdit}
      className="inline-flex min-h-10 items-center gap-2 rounded-2xl border border-teal-300 dark:border-teal-300/70 bg-teal-50 dark:bg-teal-400/10 px-4 py-2 text-sm font-semibold text-teal-700 dark:text-teal-100 transition hover:border-teal-200 hover:bg-teal-100 dark:hover:bg-teal-300/15"
    >
      <DashboardIcon name="pencil" className="h-4 w-4" />
      Edit
    </button>
  )
}

export default function DriverApprovalDetailWorkspace({
  role,
  profile,
  form,
  documents,
  documentStats,
  timeline,
  saving = false,
  actionLoading = false,
  feedback,
  onBack,
  onSave,
  onChange,
  onOpenDocument,
  onAction,
}) {
  const [activeTab, setActiveTab] = useState("personal")
  const [editingSection, setEditingSection] = useState("")
  const [signedDocumentUrls, setSignedDocumentUrls] = useState({})
  const profilePhotoUrl = signedDocumentUrls[profile?.photo_url] || ""
  const vehiclePhotoUrl = signedDocumentUrls[profile?.vehicle_photo_url] || ""
  const joinedDate = formatDate(profile?.created_at)
  const documentCountLabel = `${documentStats.uploaded}/${documentStats.total}`
  const cityOptions = useMemo(() => getBaliCityRegencyOptions(), [])
  const districtOptions = useMemo(
    () => getBaliDistrictOptions(form.address_city_regency),
    [form.address_city_regency]
  )
  const capacityOptions = useMemo(
    () => getCapacityOptionsByVehicleType(form.vehicle_type),
    [form.vehicle_type]
  )
  const fuelEfficiencyOptions = useMemo(
    () => getFuelEfficiencyOptions(form.vehicle_type, form.fuel_type),
    [form.fuel_type, form.vehicle_type]
  )
  const isPersonalEditing = editingSection === "personal"
  const isVehicleEditing = editingSection === "vehicle"

  useEffect(() => {
    let active = true
    const documentPaths = [
      profile?.photo_url,
      profile?.vehicle_photo_url,
      ...documents.map((document) => profile?.[document.column]),
    ].filter(Boolean)

    async function loadSignedDocumentUrls() {
      const entries = await Promise.all(
        [...new Set(documentPaths)].map(async (path) => {
          try {
            const signedUrl = await createSignedDocumentUrl(path, { bucketName: "documents" })
            return [path, signedUrl]
          } catch {
            return [path, ""]
          }
        })
      )

      if (active) {
        setSignedDocumentUrls(Object.fromEntries(entries))
      }
    }

    if (documentPaths.length) {
      loadSignedDocumentUrls()
    } else {
      Promise.resolve().then(() => {
        if (active) {
          setSignedDocumentUrls({})
        }
      })
    }

    return () => {
      active = false
    }
  }, [documents, profile])

  async function saveActiveSection() {
    await onSave?.()
    setEditingSection("")
  }

  const reviewTabContent = (
    <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
      <SectionCard title="Review Summary">
        <div className="grid gap-4 sm:grid-cols-2">
          <MiniMetricCard icon="shield" label="Current Status" value={formatStatusLabel(profile?.status)} />
          <MiniMetricCard icon="file" label="Documents Ready" value={documentCountLabel} />
          <MiniMetricCard icon="user" label="Reviewed By" value={getReviewerDisplayName(profile)} />
          <MiniMetricCard icon="clock" label="Timeline Events" value={String(timeline?.length || 0)} />
        </div>

        <div className="mt-6 space-y-3 text-sm text-slate-500 dark:text-slate-400">
          <p className="text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-900 dark:text-slate-100">Created:</span> {formatDateTime(profile?.created_at)}</p>
          <p className="text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-900 dark:text-slate-100">Reviewed By:</span> {getReviewerDisplayName(profile)}</p>
          <p className="text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-900 dark:text-slate-100">Reviewed:</span> {formatDateTime(profile?.reviewed_at)}</p>
          <p className="text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-900 dark:text-slate-100">Role:</span> {(profile?.requested_role || profile?.role || "-").replace(/_/g, " ")}</p>
          <p className="text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-900 dark:text-slate-100">Review Note:</span> {profile?.review_note || "-"}</p>
        </div>
      </SectionCard>

      <SectionCard title="Review Timeline">
        <div className="grid gap-4">
          {timeline.map((item, index) => (
            <div key={`${item.title}-${index}`} className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4">
              <div className="flex items-start gap-4">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-400/10 text-teal-700 dark:text-teal-100 ring-1 ring-teal-200 dark:ring-teal-300/30">
                  <DashboardIcon name={index === timeline.length - 1 ? "shield" : "clock"} className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDateTime(item.time)}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{item.description}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  )

  let tabContent = null

  if (activeTab === "personal") {
    tabContent = (
      <SectionCard
        title="Personal Information"
        action={
          <SectionEditAction
            active={isPersonalEditing}
            saving={saving}
            onEdit={() => setEditingSection("personal")}
            onCancel={() => setEditingSection("")}
            onSave={() => void saveActiveSection()}
          />
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Full Name" value={form.full_name} disabled={!isPersonalEditing} onChange={(event) => onChange("full_name", event.target.value)} />
          <TextField label="Driver ID" value={form.driver_code || getDriverDisplayId(profile)} disabled onChange={(event) => onChange("driver_code", event.target.value)} />
          <TextField label="Username" value={form.username} disabled={!isPersonalEditing} onChange={(event) => onChange("username", event.target.value)} />
          <TextField label="Email" value={form.email} disabled={!isPersonalEditing} onChange={(event) => onChange("email", event.target.value)} />
          <TextField label="Phone Number" value={form.phone} disabled={!isPersonalEditing} onChange={(event) => onChange("phone", event.target.value)} />
          <FieldShell label="Date of Birth">
            <DatePicker
              value={form.date_of_birth || ""}
              onChange={(event) => onChange("date_of_birth", event.target.value)}
              disabled={!isPersonalEditing}
              maxDate={getTodayInJakartaDate()}
              defaultViewDate={getDefaultBirthdateView()}
              className={!isPersonalEditing ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"}
            />
          </FieldShell>
          <SelectField label="Site" value={form.site} disabled={!isPersonalEditing} onChange={(event) => onChange("site", event.target.value)}>
            {SITE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Province" value={form.address_province} disabled={!isPersonalEditing} onChange={(event) => onChange("address_province", event.target.value)}>
            <option value="Bali">Bali</option>
          </SelectField>
          <SelectField
            label="City / Regency"
            value={form.address_city_regency}
            disabled={!isPersonalEditing}
            onChange={(event) => onChange("address_city_regency", event.target.value)}
          >
            {cityOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="District"
            value={form.address_district}
            disabled={!isPersonalEditing}
            onChange={(event) => onChange("address_district", event.target.value)}
          >
            {districtOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectField>
          <TextField label="Address Detail" value={form.address_detail} disabled={!isPersonalEditing} multiline onChange={(event) => onChange("address_detail", event.target.value)} />
          <TextField label="Address" value={form.address} disabled={!isPersonalEditing} multiline onChange={(event) => onChange("address", event.target.value)} />
          <TextField label="Emergency Contact Name" value={form.emergency_contact_name} disabled={!isPersonalEditing} onChange={(event) => onChange("emergency_contact_name", event.target.value)} />
          <TextField label="Emergency Contact Phone" value={form.emergency_contact_phone} disabled={!isPersonalEditing} onChange={(event) => onChange("emergency_contact_phone", event.target.value)} />
        </div>
      </SectionCard>
    )
  }

  if (activeTab === "vehicle") {
    tabContent = (
      <SectionCard
        title="Vehicle Information"
        action={
          <SectionEditAction
            active={isVehicleEditing}
            saving={saving}
            onEdit={() => setEditingSection("vehicle")}
            onCancel={() => setEditingSection("")}
            onSave={() => void saveActiveSection()}
          />
        }
      >
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <div className="overflow-hidden rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <div className="flex h-full min-h-72 items-center justify-center p-4">
              {vehiclePhotoUrl ? (
                <img
                  src={vehiclePhotoUrl}
                  alt={form.plate || "Vehicle"}
                  className="max-h-64 w-full rounded-[20px] object-cover"
                />
              ) : (
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <DashboardIcon name="truck" className="h-7 w-7" />
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="License Plate" value={form.plate} disabled={!isVehicleEditing} onChange={(event) => onChange("plate", event.target.value)} />
            <SelectField label="Vehicle Type" value={form.vehicle_type} disabled={!isVehicleEditing} onChange={(event) => onChange("vehicle_type", event.target.value)}>
              {DRIVER_VEHICLE_TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectField>
            <SelectField label="Fuel Type" value={form.fuel_type} disabled={!isVehicleEditing} onChange={(event) => onChange("fuel_type", event.target.value)}>
              {DRIVER_FUEL_TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Capacity (Bags)"
              value={form.capacity_bag}
              disabled={!isVehicleEditing || !capacityOptions.length}
              onChange={(event) => onChange("capacity_bag", event.target.value)}
            >
              {capacityOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Fuel Efficiency (km/L)"
              value={form.fuel_efficiency_kmpl}
              disabled={!isVehicleEditing || !fuelEfficiencyOptions.length}
              onChange={(event) => onChange("fuel_efficiency_kmpl", event.target.value)}
            >
              {fuelEfficiencyOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      </SectionCard>
    )
  }

  if (activeTab === "documents") {
    tabContent = (
      <SectionCard
        title="Documents"
        action={
          <span className="rounded-full bg-slate-50 dark:bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-800">
            {documentCountLabel} ready
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {documents.map((document) => (
            <DocumentCard
              key={document.column}
              document={document}
              value={profile?.[document.column]}
              previewUrl={signedDocumentUrls[profile?.[document.column]] || ""}
              createdAt={profile?.reviewed_at || profile?.created_at}
              onOpen={() => onOpenDocument(profile?.[document.column], document.folder)}
            />
          ))}
        </div>
      </SectionCard>
    )
  }

  if (activeTab === "review") {
    tabContent = reviewTabContent
  }

  if (activeTab === "notification") {
    tabContent = <NotificationPlaceholder />
  }

  if (activeTab === "timeline") {
    tabContent = (
      <SectionCard title="Timeline">
        <div className="grid gap-4 lg:grid-cols-3">
          {timeline.map((item, index) => (
            <div key={`${item.title}-${index}`} className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-400/10 text-teal-700 dark:text-teal-100 ring-1 ring-teal-200 dark:ring-teal-300/30">
                <DashboardIcon name={index === timeline.length - 1 ? "shield" : "clock"} className="h-4 w-4" />
              </span>
              <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-50">{item.title}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDateTime(item.time)}</p>
              <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{item.description}</p>
            </div>
          ))}
        </div>
      </SectionCard>
    )
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[28px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-6 py-5 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.22)]">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Driver Profile</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <button
                type="button"
                onClick={onBack}
                className="font-medium text-teal-600 dark:text-teal-300 transition hover:text-teal-800 dark:hover:text-teal-100"
              >
                Driver Management
              </button>
              <span className="text-slate-500 dark:text-slate-400">/</span>
              <span className="text-slate-500 dark:text-slate-400">Driver Profile</span>
            </div>
          </div>

          <div className="flex w-full max-w-[840px] flex-col gap-4">
            <DriverApprovalActionBar role={role} disabled={actionLoading} onAction={onAction} />
          </div>
        </div>
      </section>

      {feedback?.message ? <NoticeBanner tone={feedback.tone || "info"} message={feedback.message} /> : null}
      <NoticeBanner tone={getStatusTone(profile?.status)} message={getStatusMessage(profile)} />

      <section className="rounded-[30px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 shadow-[0_18px_48px_rgba(15,23,42,0.08)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.22)]">
        <div className="grid gap-8 xl:grid-cols-[1.7fr_1fr]">
          <div className="grid gap-6 lg:grid-cols-[190px_1fr]">
            <div className="flex flex-col items-center">
              {profilePhotoUrl ? (
                <img
                  src={profilePhotoUrl}
                  alt={profile?.full_name || profile?.username || "Driver"}
                  className="h-40 w-40 rounded-full object-cover shadow-md"
                />
              ) : (
                <div className="flex h-40 w-40 items-center justify-center rounded-full bg-slate-50 dark:bg-slate-900 text-5xl font-semibold text-slate-400 dark:text-slate-500 ring-1 ring-slate-200 dark:ring-slate-800">
                  {(profile?.full_name || profile?.username || "D").slice(0, 1).toUpperCase()}
                </div>
              )}

              <span className={`mt-4 rounded-full px-4 py-1.5 text-sm font-semibold ${getStatusBadgeClass(profile?.status)}`}>
                {formatStatusLabel(profile?.status)}
              </span>
            </div>

            <div className="flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {profile?.full_name || profile?.username || "Unnamed driver"}
                </h2>
                <span className="rounded-full bg-sky-50 dark:bg-sky-400/10 px-3 py-1 text-sm font-semibold text-sky-700 dark:text-sky-100 ring-1 ring-sky-200 dark:ring-sky-300/30">
                  {getDriverDisplayId(profile)}
                </span>
              </div>

              <div className="mt-6 space-y-4">
                <ProfileInfoLine icon="phone" value={profile?.phone || "-"} />
                <ProfileInfoLine icon="mail" value={profile?.email || "-"} />
                <ProfileInfoLine icon="pin" value={form.address || profile?.address || "-"} />
                <ProfileInfoLine icon="calendar" value={`Joined on ${joinedDate}`} />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 xl:border-l xl:border-t-0 xl:pl-8 xl:pt-0">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Verification Status</h3>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-100 ring-1 ring-emerald-200 dark:ring-emerald-300/30">
                {documentCountLabel} Uploaded
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {documents.map((document) => (
                <VerificationItem
                  key={document.column}
                  label={document.label}
                  uploaded={Boolean(profile?.[document.column])}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-x-auto rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-2 shadow-[0_12px_34px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_34px_rgba(0,0,0,0.2)]">
        <div className="flex min-w-max items-center gap-2">
          {TAB_ITEMS.map((item) => (
            <TabButton
              key={item.key}
              item={item}
              active={activeTab === item.key}
              onClick={() => setActiveTab(item.key)}
            />
          ))}
        </div>
      </section>

      {tabContent}
    </div>
  )
}

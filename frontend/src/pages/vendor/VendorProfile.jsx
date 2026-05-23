import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PendingWorkspaceLayout from "../../components/layout/PendingWorkspaceLayout"
import PortalLayout from "../../components/layout/PortalLayout"
import AccountSecurityPanel from "../../components/profile/AccountSecurityPanel"
import Input from "../../components/ui/Input"
import NoticeBanner from "../../components/ui/NoticeBanner"
import Select from "../../components/ui/Select"
import UploadBox from "../../components/ui/UploadBox"
import { useAuth } from "../../context/AuthContext"
import {
  ALL_VENDOR_DOCUMENTS,
  REQUIRED_VENDOR_DOCUMENTS,
  getVendorDocumentDefinition,
  getVendorDocumentLabel,
  getVendorDocumentRequirementLabel,
} from "../../lib/vendorDocuments"
import {
  getMyVendorProfile,
  updateMyVendorProfile,
  uploadVendorDocumentFile,
  uploadVendorDocumentRecord,
} from "../../lib/vendorsApi"
import { APPROVAL_STATUS, getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { VENDOR_MENU } from "./vendorNavigation"

const EMPTY_FORM = {
  company_name: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  business_type: "",
  tax_number: "",
  service_coverage: "",
  price_range_min: "",
  price_range_max: "",
  pricing_model: "",
  payment_term: "",
  lead_time_commitment: "",
  backup_unit_available: "",
  years_in_operation: "",
  project_reference_count: "",
  certification_details: "",
  project_history: "",
  vehicle_type: [],
  service_type: [],
  capacity_unit: "",
  fleet_count: "",
}

const VEHICLE_TYPE_OPTIONS = [
  "Pickup Truck",
  "Box Truck",
  "Container Truck",
  "Van",
  "Motorcycle Courier",
]

const SERVICE_TYPE_OPTIONS = [
  "Freight Transportation",
  "Warehouse Distribution",
  "Last Mile Delivery",
  "Supply Chain Support",
  "Fleet Services",
]

const CAPACITY_UNIT_OPTIONS = [
  "< 1 Ton",
  "1-5 Tons",
  "5-10 Tons",
  "10-20 Tons",
  "> 20 Tons",
]

const PRICING_MODEL_OPTIONS = [
  "Per trip",
  "Per route",
  "Per vehicle/day",
  "Per ton",
  "Custom quotation",
]

const PAYMENT_TERM_OPTIONS = [
  "7 days",
  "14 days",
  "21 days",
  "30 days",
  "45 days",
]

const BACKUP_UNIT_OPTIONS = [
  { value: "yes", label: "Yes, backup unit available" },
  { value: "no", label: "No backup unit yet" },
]

const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"]
const MAX_FILE_SIZE = 5 * 1024 * 1024

function parseMultiValue(value) {
  if (!value) {
    return []
  }

  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
}

function serializeMultiValue(value) {
  return value.length ? value.join(", ") : null
}

function formatDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function getDocumentPreviewUrl(document) {
  return document?.file_url || ""
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[status] || styles.pending}`}
    >
      {status || "pending"}
    </span>
  )
}

function SectionCard({ icon, title, description, children }) {
  return (
    <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <p className="text-2xl font-semibold text-slate-900">{title}</p>
          {description ? <p className="text-sm text-slate-500">{description}</p> : null}
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

function FieldBlock({ label, required = false, children }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700">
        {label}
        {required ? <span className="text-rose-500"> *</span> : null}
      </p>
      {children}
    </div>
  )
}

function SearchableMultiSelect({
  label,
  options,
  value,
  onChange,
  disabled,
  helper,
  placeholder,
  required = false,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const filteredOptions = options.filter((option) =>
    option.toLowerCase().includes(query.trim().toLowerCase())
  )

  function toggleOption(option) {
    if (disabled) {
      return
    }

    if (value.includes(option)) {
      onChange(value.filter((item) => item !== option))
      return
    }

    onChange([...value, option])
  }

  return (
    <FieldBlock label={label} required={required}>
      <div className="relative space-y-3">
        {helper ? <p className="text-sm text-slate-500">{helper}</p> : null}

        <button
          type="button"
          onClick={() => !disabled && setOpen((current) => !current)}
          disabled={disabled}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 outline-none transition hover:border-teal-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <span className={value.length ? "font-semibold text-slate-800" : "text-slate-400"}>
            {value.length ? `${value.length} selected` : placeholder || "Select options"}
          </span>
          <DashboardIcon
            name="chevronRight"
            className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-90" : ""}`}
          />
        </button>

        <div className="min-h-[42px] rounded-2xl bg-slate-50 px-3 py-2">
          {value.length ? (
            <div className="flex flex-wrap gap-2">
              {value.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() => toggleOption(item)}
                    disabled={disabled}
                    className="text-slate-400 hover:text-rose-600"
                    aria-label={`Remove ${item}`}
                  >
                    <DashboardIcon name="x" className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs font-medium text-slate-400">No option selected yet.</p>
          )}
        </div>

        {open ? (
          <div className="absolute left-0 right-0 z-30 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
            <div className="flex h-10 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3">
              <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${label.toLowerCase()}`}
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="mt-3 max-h-56 overflow-y-auto">
              {filteredOptions.length ? (
                filteredOptions.map((option) => {
                  const selected = value.includes(option)

                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleOption(option)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition ${
                        selected
                          ? "bg-teal-50 text-teal-700"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {option}
                      {selected ? <DashboardIcon name="check" className="h-4 w-4" /> : null}
                    </button>
                  )
                })
              ) : (
                <p className="px-3 py-4 text-sm text-slate-400">No matching option.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </FieldBlock>
  )
}

export default function VendorProfile() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [selectedFiles, setSelectedFiles] = useState({})
  const [docErrors, setDocErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const effectiveRole = getEffectiveRole(user)
  const redirectPath = getApprovedRoute(user)
  const isApprovedVendor = user?.status === APPROVAL_STATUS.APPROVED
  const userId = user?.id || ""
  const userEmail = user?.email || ""
  const userPhone = user?.phone || ""

  useEffect(() => {
    if (!effectiveRole) {
      return
    }

    if (effectiveRole !== "vendor") {
      navigate(redirectPath)
      return
    }

    async function loadProfile() {
      setLoading(true)
      setFeedback({ tone: "", message: "" })

      try {
        const data = await getMyVendorProfile()
        setVendor(data)
        setForm({
          company_name: data.company_name || data.name || "",
          contact_person: data.contact_person || "",
          email: data.email || userEmail || "",
          phone: data.phone || userPhone || "",
          address: data.address || "",
          business_type: data.business_type || "",
          tax_number: data.tax_number || "",
          service_coverage: data.service_coverage || "",
          price_range_min: data.price_range_min ?? "",
          price_range_max: data.price_range_max ?? "",
          pricing_model: data.pricing_model || "",
          payment_term: data.payment_term || "",
          lead_time_commitment: data.lead_time_commitment || "",
          backup_unit_available:
            typeof data.backup_unit_available === "boolean"
              ? data.backup_unit_available
                ? "yes"
                : "no"
              : "",
          years_in_operation: data.years_in_operation ?? "",
          project_reference_count: data.project_reference_count ?? "",
          certification_details: data.certification_details || "",
          project_history: data.project_history || "",
          vehicle_type: parseMultiValue(data.capability?.vehicle_type),
          service_type: parseMultiValue(data.capability?.service_type),
          capacity_unit: data.capability?.capacity_unit || "",
          fleet_count: data.capability?.fleet_count ?? "",
        })
      } catch (nextError) {
        if (!nextError.message.toLowerCase().includes("not found")) {
          setFeedback({ tone: "error", message: nextError.message })
        }
        setVendor(null)
        setForm((current) => ({
          ...current,
          email: userEmail || current.email,
          phone: userPhone || current.phone,
        }))
      } finally {
        setLoading(false)
      }
    }

    void loadProfile()
  }, [effectiveRole, navigate, redirectPath, userEmail, userId, userPhone])

  const documentsByType = useMemo(() => {
    return (vendor?.documents || []).reduce((accumulator, document) => {
      accumulator[document.document_type] = document
      return accumulator
    }, {})
  }, [vendor])

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function handleSelectFile(documentType, file) {
    setFeedback({ tone: "", message: "" })

    if (!file) {
      setSelectedFiles((current) => ({
        ...current,
        [documentType]: null,
      }))
      setDocErrors((current) => ({
        ...current,
        [documentType]: "",
      }))
      return
    }

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setDocErrors((current) => ({
        ...current,
        [documentType]: "Only PDF, JPG, and PNG files are supported.",
      }))
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setDocErrors((current) => ({
        ...current,
        [documentType]: "File size must be 5MB or smaller.",
      }))
      return
    }

    setSelectedFiles((current) => ({
      ...current,
      [documentType]: file,
    }))
    setDocErrors((current) => ({
      ...current,
      [documentType]: "",
    }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setFeedback({ tone: "", message: "" })

    try {
      const payload = {
        company_name: form.company_name.trim(),
        contact_person: form.contact_person.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        business_type: form.business_type.trim(),
        tax_number: form.tax_number.trim(),
        service_coverage: form.service_coverage.trim(),
        price_range_min: form.price_range_min === "" ? null : Number(form.price_range_min),
        price_range_max: form.price_range_max === "" ? null : Number(form.price_range_max),
        pricing_model: form.pricing_model.trim(),
        payment_term: form.payment_term.trim(),
        lead_time_commitment: form.lead_time_commitment.trim() || null,
        backup_unit_available:
          form.backup_unit_available === ""
            ? null
            : form.backup_unit_available === "yes",
        years_in_operation:
          form.years_in_operation === "" ? null : Number(form.years_in_operation),
        project_reference_count:
          form.project_reference_count === "" ? null : Number(form.project_reference_count),
        certification_details: form.certification_details.trim() || null,
        project_history: form.project_history.trim() || null,
        vehicle_type: serializeMultiValue(form.vehicle_type),
        service_type: serializeMultiValue(form.service_type),
        capacity_unit: form.capacity_unit.trim() || null,
        fleet_count: form.fleet_count === "" ? null : Number(form.fleet_count),
      }

      const updatedVendor = await updateMyVendorProfile(payload)
      const nextVendorId = updatedVendor?.id || vendor?.id

      const selectedDocumentTypes = ALL_VENDOR_DOCUMENTS.filter(
        (documentType) => selectedFiles[documentType]
      )

      for (const documentType of selectedDocumentTypes) {
        const file = selectedFiles[documentType]
        const fileUrl = await uploadVendorDocumentFile(file, nextVendorId, documentType)
        await uploadVendorDocumentRecord(nextVendorId, {
          document_type: documentType,
          file_url: fileUrl,
        })
      }

      const refreshedVendor = await getMyVendorProfile()
      setVendor(refreshedVendor)
      setSelectedFiles({})
      await refreshUser()

      setFeedback({
        tone: "success",
        message:
          selectedDocumentTypes.length > 0
            ? "Profile and selected documents saved successfully."
            : "Vendor profile saved successfully.",
      })
    } catch (nextError) {
      setFeedback({
        tone: "error",
        message: nextError.message || "Failed to save vendor profile.",
      })
    } finally {
      setSaving(false)
    }
  }

  const hasSelectedDocuments = ALL_VENDOR_DOCUMENTS.some(
    (documentType) => selectedFiles[documentType]
  )
  const requiredUploadedCount = REQUIRED_VENDOR_DOCUMENTS.filter(
    (documentType) => documentsByType[documentType]
  ).length

  const pageContent = (
    <div className="space-y-6">
      <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-teal-600">Vendor Qualification</p>
            <h1 className="mt-3 text-4xl font-semibold text-slate-900">Qualification setup</h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
              Complete the qualification package, logistics capability, and initial commercial offer in one place so procurement can review the vendor faster.
            </p>
          </div>
          <StatusBadge status={vendor?.status || "pending"} />
        </div>
      </section>

      <NoticeBanner
        message={feedback.message}
        tone={feedback.tone || "info"}
        onClose={() => setFeedback({ tone: "", message: "" })}
      />

      {loading ? (
        <div className="rounded-[32px] bg-white p-8 text-slate-400 shadow-sm ring-1 ring-slate-100">
          Loading vendor profile...
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase text-slate-400">Phase 1 Qualification</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">
                  Complete qualification data and documents in one place
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  This page follows the same qualification state used by the waiting approval dashboard and procurement review queue, without splitting profile and document upload into repeated steps.
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Required uploaded
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {requiredUploadedCount}/{REQUIRED_VENDOR_DOCUMENTS.length}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Approval state
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-900 capitalize">
                  {vendor?.status || "pending"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Latest review note
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {vendor?.review_note || "No reviewer note yet. Save and submit the profile so procurement can continue the approval review."}
                </p>
              </div>
            </div>
          </section>

          <form onSubmit={handleSave} className="space-y-6">
            <SectionCard
              icon="building"
              title="Company Core Data"
              description="Core legal identity and contact data used in vendor qualification."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <FieldBlock label="Company Name" required>
                  <Input
                    placeholder="Company Name"
                    value={form.company_name}
                    onChange={(event) => updateField("company_name", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Contact Person" required>
                  <Input
                    placeholder="Contact Person"
                    value={form.contact_person}
                    onChange={(event) => updateField("contact_person", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Business Email" required>
                  <Input
                    type="email"
                    placeholder="Business Email"
                    value={form.email}
                    onChange={(event) => updateField("email", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Phone Number" required>
                  <Input
                    placeholder="Phone Number"
                    value={form.phone}
                    onChange={(event) => updateField("phone", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Business Type" required>
                  <Input
                    placeholder="Business Type"
                    value={form.business_type}
                    onChange={(event) => updateField("business_type", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Tax Number / NPWP" required>
                  <Input
                    placeholder="Tax Number / NPWP"
                    value={form.tax_number}
                    onChange={(event) => updateField("tax_number", event.target.value)}
                  />
                </FieldBlock>

                <div className="md:col-span-2">
                  <FieldBlock label="Address" required>
                    <textarea
                      value={form.address}
                      onChange={(event) => updateField("address", event.target.value)}
                      rows={4}
                      placeholder="Office address or operational address"
                      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    />
                  </FieldBlock>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              icon="activity"
              title="Logistics Capability"
              description="Operational capability used by procurement to match the vendor with logistics requirements."
            >
              <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
                <div className="space-y-6">
                  <SearchableMultiSelect
                    label="Vehicle Type"
                    helper="Choose every fleet type your company can support."
                    options={VEHICLE_TYPE_OPTIONS}
                    value={form.vehicle_type}
                    onChange={(value) => updateField("vehicle_type", value)}
                    disabled={saving}
                    placeholder="Select vehicle types"
                    required
                  />

                  <SearchableMultiSelect
                    label="Service Type"
                    helper="Select the logistics service categories you provide."
                    options={SERVICE_TYPE_OPTIONS}
                    value={form.service_type}
                    onChange={(value) => updateField("service_type", value)}
                    disabled={saving}
                    placeholder="Select service types"
                    required
                  />

                  <FieldBlock label="Capacity Unit" required>
                    <Select
                      value={form.capacity_unit}
                      onChange={(event) => updateField("capacity_unit", event.target.value)}
                      disabled={saving}
                    >
                      <option value="">Select capacity range</option>
                      {CAPACITY_UNIT_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                  </FieldBlock>

                  <FieldBlock label="Fleet Count">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Number of active fleet units"
                      value={form.fleet_count}
                      onChange={(event) => updateField("fleet_count", event.target.value)}
                    />
                  </FieldBlock>

                  <FieldBlock label="Service Coverage" required>
                    <textarea
                      value={form.service_coverage}
                      onChange={(event) => updateField("service_coverage", event.target.value)}
                      rows={4}
                      placeholder="Cities, zones, or service corridors you can reliably cover."
                      className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    />
                  </FieldBlock>

                  <FieldBlock label="Backup Unit Availability">
                    <Select
                      value={form.backup_unit_available}
                      onChange={(event) => updateField("backup_unit_available", event.target.value)}
                      disabled={saving}
                    >
                      <option value="">Select backup unit status</option>
                      {BACKUP_UNIT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </FieldBlock>
                </div>

                <aside className="rounded-[26px] border border-slate-100 bg-slate-50 p-5">
                  <div className="flex items-center gap-3">
                    <DashboardIcon name="info" className="h-5 w-5 text-teal-700" />
                    <p className="font-semibold text-slate-900">Capability preview</p>
                  </div>
                  <div className="mt-5 space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Vehicles
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.vehicle_type.length ? form.vehicle_type.join(", ") : "Not selected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Services
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.service_type.length ? form.service_type.join(", ") : "Not selected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Capacity
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.capacity_unit || "Not selected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Coverage
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.service_coverage || "Not set"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Fleet Count
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.fleet_count || "Not set"}
                      </p>
                    </div>
                  </div>
                </aside>
              </div>
            </SectionCard>

            <SectionCard
              icon="clipboard"
              title="Commercial Offer"
              description="Initial commercial offer used in qualification and vendor selection."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <FieldBlock label="Pricing Model" required>
                  <Select
                    value={form.pricing_model}
                    onChange={(event) => updateField("pricing_model", event.target.value)}
                    disabled={saving}
                  >
                    <option value="">Select pricing model</option>
                    {PRICING_MODEL_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </FieldBlock>

                <FieldBlock label="Payment Term" required>
                  <Select
                    value={form.payment_term}
                    onChange={(event) => updateField("payment_term", event.target.value)}
                    disabled={saving}
                  >
                    <option value="">Select payment term</option>
                    {PAYMENT_TERM_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </FieldBlock>

                <FieldBlock label="Price Range Min (IDR)" required>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Minimum quoted price"
                    value={form.price_range_min}
                    onChange={(event) => updateField("price_range_min", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Price Range Max (IDR)" required>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Maximum quoted price"
                    value={form.price_range_max}
                    onChange={(event) => updateField("price_range_max", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Lead Time Commitment">
                  <Input
                    placeholder="Example: 24 hours for standard dispatch"
                    value={form.lead_time_commitment}
                    onChange={(event) => updateField("lead_time_commitment", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Years in Operation">
                  <Input
                    type="number"
                    min="0"
                    placeholder="How many years has the company operated?"
                    value={form.years_in_operation}
                    onChange={(event) => updateField("years_in_operation", event.target.value)}
                  />
                </FieldBlock>

                <FieldBlock label="Project Reference Count">
                  <Input
                    type="number"
                    min="0"
                    placeholder="Number of relevant references or projects"
                    value={form.project_reference_count}
                    onChange={(event) => updateField("project_reference_count", event.target.value)}
                  />
                </FieldBlock>
              </div>
            </SectionCard>

            <SectionCard
              icon="shield"
              title="Supporting Notes"
              description="Optional notes that strengthen qualification review if your company has extra credentials or references."
            >
              <div className="grid gap-4 lg:grid-cols-2">
                <FieldBlock label="Certification Details">
                  <textarea
                    value={form.certification_details}
                    onChange={(event) =>
                      updateField("certification_details", event.target.value)
                    }
                    rows={5}
                    placeholder="Summarize active certifications, issuing body, and validity period."
                    className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </FieldBlock>

                <FieldBlock label="Project Reference">
                  <textarea
                    value={form.project_history}
                    onChange={(event) => updateField("project_history", event.target.value)}
                    rows={5}
                    placeholder="Describe key projects, client references, or relevant logistics experience."
                    className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </FieldBlock>
              </div>
            </SectionCard>

            <SectionCard
              icon="file"
              title="Qualification Documents"
              description="Upload the required, conditional, and optional qualification files in one place. Required files block qualification approval until they are uploaded and verified."
            >
              <div className="mb-6 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                {REQUIRED_VENDOR_DOCUMENTS.filter((item) => documentsByType[item]).length}/
                {REQUIRED_VENDOR_DOCUMENTS.length} required files uploaded
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {ALL_VENDOR_DOCUMENTS.map((documentType) => {
                  const definition = getVendorDocumentDefinition(documentType)
                  const existingDocument = documentsByType[documentType]
                  const requirementLabel = getVendorDocumentRequirementLabel(documentType)

                  return (
                    <UploadBox
                      key={documentType}
                      label={definition.label}
                      required={requirementLabel === "Required"}
                      requirementLabel={requirementLabel}
                      file={selectedFiles[documentType]}
                      previewUrl={getDocumentPreviewUrl(existingDocument)}
                      accept=".pdf,.jpg,.jpeg,.png"
                      helperText={`${definition.description} • PDF, JPG, PNG`}
                      actionLabel="Change"
                      emptyActionLabel="Upload"
                      statusLabel={
                        selectedFiles[documentType] || existingDocument?.file_url
                          ? existingDocument?.status === "verified" ||
                            existingDocument?.status === "approved"
                            ? "Verified"
                            : "Uploaded"
                          : ""
                      }
                      error={docErrors[documentType] || ""}
                      onOpen={
                        existingDocument?.file_url
                          ? () => window.open(existingDocument.file_url, "_blank", "noopener,noreferrer")
                          : null
                      }
                      onChange={(file) => handleSelectFile(documentType, file)}
                    />
                  )
                })}
              </div>
            </SectionCard>

            <section className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-2xl font-semibold text-slate-900">Registration Actions</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Save the current qualification form and any selected documents in one action.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  {isApprovedVendor ? (
                    <button
                      type="button"
                      onClick={() => navigate("/vendor/documents")}
                      className="inline-flex h-11 items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Open Full Documents Page
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={saving}
                    className={`inline-flex h-11 items-center justify-center rounded-2xl px-5 text-sm font-semibold text-white transition ${
                      saving ? "cursor-not-allowed bg-slate-300" : "bg-teal-600 hover:bg-teal-700"
                    }`}
                  >
                    {saving
                      ? "Saving..."
                      : hasSelectedDocuments
                        ? "Save Profile + Documents"
                        : "Save Profile"}
                  </button>
                </div>
              </div>
            </section>
          </form>

          <AccountSecurityPanel accountType="vendor" />
        </div>
      )}
    </div>
  )

  if (isApprovedVendor) {
    return (
      <PortalLayout brand="Vendor Workspace" accountLabel="Vendor Profile" menu={VENDOR_MENU}>
        {pageContent}
      </PortalLayout>
    )
  }

  return <PendingWorkspaceLayout>{pageContent}</PendingWorkspaceLayout>
}

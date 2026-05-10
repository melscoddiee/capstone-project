import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PortalLayout from "../../components/layout/PortalLayout"
import AccountSecurityPanel from "../../components/profile/AccountSecurityPanel"
import { useAuth } from "../../context/AuthContext"
import { getMyVendorProfile, updateMyVendorProfile } from "../../lib/vendorsApi"
import { getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { VENDOR_MENU } from "./vendorNavigation"

const EMPTY_FORM = {
  company_name: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  business_type: "",
  tax_number: "",
  certification_details: "",
  project_history: "",
  vehicle_type: [],
  service_type: [],
  capacity_unit: "",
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

function Field({ label, value, onChange, type = "text", disabled, placeholder }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <input
        type={type}
        value={value}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder || label}
        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
      />
    </label>
  )
}

function TextAreaField({ label, value, onChange, disabled, placeholder }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <textarea
        value={value}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        rows={5}
        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
      />
    </label>
  )
}

function SearchableMultiSelect({ label, options, value, onChange, disabled, helper, placeholder }) {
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
    <div className="relative space-y-3">
      <div>
        <p className="text-sm font-semibold text-slate-700">{label}</p>
        {helper ? <p className="mt-1 text-xs text-slate-500">{helper}</p> : null}
      </div>

      <button
        type="button"
        onClick={() => !disabled && setOpen((current) => !current)}
        disabled={disabled}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 outline-none transition hover:border-teal-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50"
      >
        <span className={value.length ? "font-semibold text-slate-800" : "text-slate-400"}>
          {value.length ? `${value.length} selected` : placeholder || "Select options"}
        </span>
        <DashboardIcon name="chevronRight" className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-90" : ""}`} />
      </button>

      <div className="min-h-[42px] rounded-lg bg-slate-50 px-3 py-2">
        {value.length ? (
          <div className="flex flex-wrap gap-2">
            {value.map((item) => (
              <span key={item} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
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
        <div className="absolute left-0 right-0 z-30 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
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
  )
}

function SelectField({ label, value, onChange, disabled, options, placeholder }) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <select
        value={value}
        onChange={onChange}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
      >
        <option value="">{placeholder || "Select option"}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  )
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[status] || styles.pending}`}>
      {status || "pending"}
    </span>
  )
}

const JOURNEY_STEPS = [
  ["profile", "Profile"],
  ["documents", "Documents"],
  ["review", "Review"],
  ["evaluation", "Evaluation"],
  ["result", "Result"],
]

function JourneySteps({ currentStep }) {
  const activeIndex = Math.max(
    0,
    JOURNEY_STEPS.findIndex(([step]) => step === currentStep)
  )

  return (
    <div className="grid gap-3 md:grid-cols-5">
      {JOURNEY_STEPS.map(([step, label], index) => {
        const isActive = index === activeIndex
        const isDone = index < activeIndex

        return (
          <div
            key={step}
            className={`rounded-lg border px-4 py-3 ${
              isActive
                ? "border-teal-200 bg-teal-50"
                : isDone
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-slate-200 bg-white"
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Step {index + 1}</p>
            <p className={`mt-2 text-sm font-semibold ${isActive ? "text-teal-700" : isDone ? "text-emerald-700" : "text-slate-700"}`}>
              {label}
            </p>
          </div>
        )
      })}
    </div>
  )
}

export default function VendorProfile() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const effectiveRole = getEffectiveRole(user)
  const redirectPath = getApprovedRoute(user)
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
      setError("")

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
          certification_details: data.certification_details || "",
          project_history: data.project_history || "",
          vehicle_type: parseMultiValue(data.capability?.vehicle_type),
          service_type: parseMultiValue(data.capability?.service_type),
          capacity_unit: data.capability?.capacity_unit || "",
        })
      } catch (nextError) {
        if (!nextError.message.toLowerCase().includes("not found")) {
          setError(nextError.message)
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

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setError("")
    setNotice("")

    try {
      const payload = {
        company_name: form.company_name.trim(),
        contact_person: form.contact_person.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        business_type: form.business_type.trim(),
        tax_number: form.tax_number.trim(),
        certification_details: form.certification_details.trim(),
        project_history: form.project_history.trim(),
        vehicle_type: serializeMultiValue(form.vehicle_type),
        service_type: serializeMultiValue(form.service_type),
        capacity_unit: form.capacity_unit.trim() || null,
      }

      const updatedVendor = await updateMyVendorProfile(payload)
      setVendor(updatedVendor)
      await refreshUser()
      setNotice(
        updatedVendor.ready_for_evaluation
          ? "Profile saved. Your vendor account is ready for procurement evaluation."
          : "Profile saved. Complete document verification to unlock procurement evaluation."
      )
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalLayout brand="Vendor Workspace" accountLabel="Vendor Profile" menu={VENDOR_MENU}>
      <div className="space-y-6">
        <section className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-teal-600">Company Profile</p>
              <h1 className="mt-3 text-4xl font-semibold text-slate-900">Vendor profile</h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Keep company identity, compliance notes, and service capability updated for admin verification and procurement evaluation.
              </p>
            </div>
            <StatusBadge status={vendor?.status || "pending"} />
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg bg-white p-8 text-slate-400 shadow-sm ring-1 ring-slate-100">
            Loading vendor profile...
          </div>
        ) : (
          <div className="space-y-6">
            <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase text-slate-400">Unified Journey</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900">
                    Current step: {vendor?.current_journey_step || "profile"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    This page now follows the unified `/vendors/*` flow and shares the same readiness state with procurement and admin review.
                  </p>
                </div>
                {vendor?.review_note ? (
                  <div className="max-w-xl rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    <span className="font-semibold text-slate-900">Latest review note:</span> {vendor.review_note}
                  </div>
                ) : null}
              </div>
              <div className="mt-5">
                <JourneySteps currentStep={vendor?.current_journey_step} />
              </div>
            </section>

            {vendor?.review_history?.length ? (
              <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="bell" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900">Recent Review Activity</p>
                </div>
                <div className="mt-5 space-y-3">
                  {vendor.review_history.slice(0, 3).map((item) => (
                    <div key={item.review_id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">{item.entity_type} • {item.action}</p>
                        <p className="text-xs uppercase text-slate-400">
                          {item.created_at ? new Date(item.created_at).toLocaleDateString("id-ID") : "-"}
                        </p>
                      </div>
                      <p className="mt-2 text-sm text-slate-500">
                        {item.review_note || item.reject_reason || "No reviewer note yet."}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <form onSubmit={handleSave} className="space-y-6">
              <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3">
                <DashboardIcon name="building" className="h-5 w-5 text-teal-700" />
                <p className="text-xl font-semibold text-slate-900">Company Core Data</p>
              </div>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <Field label="Company Name" value={form.company_name} onChange={(event) => updateField("company_name", event.target.value)} disabled={saving} />
                <Field label="Contact Person" value={form.contact_person} onChange={(event) => updateField("contact_person", event.target.value)} disabled={saving} />
                <Field label="Business Email" type="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} disabled={saving} />
                <Field label="Phone Number" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} disabled={saving} />
                <Field label="Business Type" value={form.business_type} onChange={(event) => updateField("business_type", event.target.value)} disabled={saving} />
                <Field label="Tax Number / NPWP" value={form.tax_number} onChange={(event) => updateField("tax_number", event.target.value)} disabled={saving} />
                <div className="md:col-span-2">
                  <Field label="Address" value={form.address} onChange={(event) => updateField("address", event.target.value)} disabled={saving} />
                </div>
              </div>
              </section>

              <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3">
                <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
                <p className="text-xl font-semibold text-slate-900">Qualification Summary</p>
              </div>
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <TextAreaField
                  label="Certification Details"
                  value={form.certification_details}
                  onChange={(event) => updateField("certification_details", event.target.value)}
                  disabled={saving}
                  placeholder="Summarize active certifications, issuing body, and validity period."
                />
                <TextAreaField
                  label="Experience / Project History"
                  value={form.project_history}
                  onChange={(event) => updateField("project_history", event.target.value)}
                  disabled={saving}
                  placeholder="Describe key projects, industry experience, and relevant performance history."
                />
              </div>
              </section>

              <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
                  <div>
                    <p className="text-xl font-semibold text-slate-900">Service Capability</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Select standardized capabilities so procurement can compare vendors consistently.
                    </p>
                  </div>
                </div>
                <span className="inline-flex w-fit rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-100">
                  Structured selection
                </span>
              </div>

              <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
                <div className="space-y-6">
                  <SearchableMultiSelect
                    label="Vehicle Type"
                    helper="Choose every fleet type your company can support."
                    options={VEHICLE_TYPE_OPTIONS}
                    value={form.vehicle_type}
                    onChange={(value) => updateField("vehicle_type", value)}
                    disabled={saving}
                    placeholder="Select vehicle types"
                  />

                  <SearchableMultiSelect
                    label="Service Type"
                    helper="Select the procurement service categories you provide."
                    options={SERVICE_TYPE_OPTIONS}
                    value={form.service_type}
                    onChange={(value) => updateField("service_type", value)}
                    disabled={saving}
                    placeholder="Select service types"
                  />

                  <SelectField
                    label="Capacity Unit"
                    value={form.capacity_unit}
                    onChange={(event) => updateField("capacity_unit", event.target.value)}
                    disabled={saving}
                    options={CAPACITY_UNIT_OPTIONS}
                    placeholder="Select capacity range"
                  />
                </div>

                <aside className="rounded-lg border border-slate-100 bg-slate-50 p-5">
                  <div className="flex items-center gap-3">
                    <DashboardIcon name="info" className="h-5 w-5 text-teal-700" />
                    <p className="font-semibold text-slate-900">Capability preview</p>
                  </div>
                  <div className="mt-5 space-y-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Vehicles</p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.vehicle_type.length ? form.vehicle_type.join(", ") : "Not selected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Services</p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.service_type.length ? form.service_type.join(", ") : "Not selected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Capacity</p>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {form.capacity_unit || "Not selected"}
                      </p>
                    </div>
                  </div>
                </aside>
              </div>

              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/vendor/documents")}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
                >
                  <DashboardIcon name="upload" className="h-4 w-4" />
                  Manage Documents
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <DashboardIcon name="check" className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
              </section>
            </form>

            <AccountSecurityPanel accountType="vendor" />
          </div>
        )}
      </div>
    </PortalLayout>
  )
}

import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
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
  getVendorDocumentRequirementLabel,
} from "../../lib/vendorDocuments"
import {
  getMyVendorProfile,
  submitMyVendorProfileForReview,
  updateMyVendorProfile,
  uploadVendorDocumentFile,
  uploadVendorDocumentRecord,
} from "../../lib/vendorsApi"
import { createSignedDocumentUrl, openSignedDocument } from "../../lib/storage"
import { APPROVAL_STATUS, getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { getVendorMenu } from "./vendorNavigation"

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

const PROFILE_SECTIONS = [
  { id: "company", label: "Company Info", labelKey: "vendor.profile.section_company", icon: "building" },
  { id: "fleet", label: "Service & Fleet", labelKey: "vendor.profile.section_fleet", icon: "truck" },
  { id: "commercial", label: "Commercial Info", labelKey: "vendor.profile.section_commercial", icon: "clipboard" },
  { id: "documents", label: "Documents", labelKey: "vendor.profile.section_documents", icon: "file" },
  { id: "review", label: "Review Summary", labelKey: "vendor.profile.section_review", icon: "clipboard" },
  { id: "security", label: "Account Security", labelKey: "vendor.profile.section_security", icon: "shield" },
]

const MOBILE_PROFILE_SECTIONS = PROFILE_SECTIONS.filter(
  (section) => !["review", "security"].includes(section.id)
)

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

// Build the editable form state from a vendor profile record. Shared by the
// initial load and the save-error path, so a rejected save can reset the form
// back to what is actually stored instead of keeping unsaved edits on screen.
function mapVendorToForm(data, fallbackEmail = "", fallbackPhone = "") {
  return {
    company_name: data.company_name || data.name || "",
    contact_person: data.contact_person || "",
    email: data.email || fallbackEmail || "",
    phone: data.phone || fallbackPhone || "",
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
  }
}

function getDocumentPreviewUrl(document, signedDocumentUrls) {
  return signedDocumentUrls[document?.file_url] || ""
}

function hasValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return String(value ?? "").trim().length > 0
}

function documentNeedsRevision(document) {
  return Boolean(
    document &&
      (document.status === "rejected" ||
        document.evidence_status === "rejected" ||
        document.reject_reason)
  )
}

function isTimestampAfter(value, reference) {
  if (!value || !reference) {
    return false
  }
  const timestamp = new Date(value).getTime()
  const referenceTimestamp = new Date(reference).getTime()
  return Number.isFinite(timestamp) && Number.isFinite(referenceTimestamp) && timestamp > referenceTimestamp
}

function getLatestRevisionLogs(vendor) {
  const lastSendBackAt = vendor?.last_send_back_at
  if (!lastSendBackAt) {
    return []
  }

  const lastSendBackTime = new Date(lastSendBackAt).getTime()
  if (!Number.isFinite(lastSendBackTime)) {
    return []
  }

  return (vendor?.review_history || []).filter((log) => {
    const logTime = new Date(log.created_at).getTime()
    return (
      Number.isFinite(logTime) &&
      logTime >= lastSendBackTime - 5000 &&
      log.actor_role === "procurement" &&
      ["revision_requested", "rejected"].includes(log.action)
    )
  })
}

function getRequestedRevisionSections(vendor, documentsByType, revisionWorkSaved) {
  if (vendor?.status !== "revision_requested" || revisionWorkSaved) {
    return new Set()
  }

  const sections = new Set()
  const logs = getLatestRevisionLogs(vendor)
  const documentIds = new Set(
    Object.values(documentsByType)
      .filter(Boolean)
      .map((document) => String(document.id))
  )
  const hasDocumentRevisionLog = logs.some((log) => {
    if (log.entity_type !== "document") {
      return false
    }
    const entityId = String(log.entity_id || "")
    return (
      documentIds.has(entityId) ||
      ALL_VENDOR_DOCUMENTS.some((documentType) => entityId.endsWith(`:${documentType}`))
    )
  })

  if (hasDocumentRevisionLog || ALL_VENDOR_DOCUMENTS.some((documentType) => documentNeedsRevision(documentsByType[documentType]))) {
    sections.add("documents")
  }

  if (!sections.size && logs.some((log) => log.entity_type === "profile")) {
    sections.add("company")
    sections.add("fleet")
    sections.add("commercial")
    sections.add("documents")
  }

  return sections
}

function getSectionCompletion(sectionId, form, documentsByType) {
  const sectionFields = {
    company: [
      "company_name",
      "contact_person",
      "email",
      "phone",
      "business_type",
      "tax_number",
      "address",
    ],
    fleet: ["vehicle_type", "service_type", "capacity_unit", "fleet_count", "service_coverage"],
    commercial: ["pricing_model", "payment_term", "price_range_min", "price_range_max"],
  }

  if (sectionId === "documents") {
    const isCompletedDocument = (documentType) =>
      documentsByType[documentType] && !documentNeedsRevision(documentsByType[documentType])
    const completed = REQUIRED_VENDOR_DOCUMENTS.filter(isCompletedDocument).length
    return {
      completed,
      total: REQUIRED_VENDOR_DOCUMENTS.length,
      missing: REQUIRED_VENDOR_DOCUMENTS.filter((documentType) => !isCompletedDocument(documentType)),
    }
  }

  const fields = sectionFields[sectionId] || []
  const completed = fields.filter((field) => hasValue(form[field])).length
  return {
    completed,
    total: fields.length,
    missing: fields.filter((field) => !hasValue(form[field])),
  }
}

function getSectionIssueCount(sectionId, form, documentsByType) {
  const completion = getSectionCompletion(sectionId, form, documentsByType)
  const missingCount = Math.max(completion.total - completion.completed, 0)

  if (sectionId !== "documents") {
    return missingCount
  }

  const missingRequiredCount = REQUIRED_VENDOR_DOCUMENTS.filter((documentType) => !documentsByType[documentType]).length
  const revisionCount = ALL_VENDOR_DOCUMENTS.filter((documentType) =>
    documentNeedsRevision(documentsByType[documentType])
  ).length
  return missingRequiredCount + revisionCount
}

function getSectionStatus(sectionId, form, documentsByType) {
  const completion = getSectionCompletion(sectionId, form, documentsByType)
  if (!completion.total) {
    return "Ready"
  }
  if (
    sectionId === "documents" &&
    ALL_VENDOR_DOCUMENTS.some((documentType) => documentNeedsRevision(documentsByType[documentType]))
  ) {
    return "Revision requested"
  }
  if (completion.completed === completion.total) {
    return "Complete"
  }
  return `${completion.total - completion.completed} missing`
}

// buildSaveBlockers was the legacy cross-section validator. Removed when
// per-section save was introduced — the Submit for Review endpoint now
// enforces full completeness server-side.

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    on_hold: "bg-violet-50 text-violet-700 ring-violet-200",
    revision_requested: "bg-amber-50 text-amber-700 ring-amber-200",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[status] || styles.pending}`}
    >
      {status || "pending"}
    </span>
  )
}

function SectionCard({ icon, title, description, action = null, children }) {
  return (
    <section className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none lg:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:border dark:border-sky-300/45 dark:bg-transparent dark:text-sky-100">
            <DashboardIcon name={icon} className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-semibold text-slate-900 dark:text-white sm:text-xl">{title}</p>
            {description ? <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">{description}</p> : null}
          </div>
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function FieldBlock({ label, required = false, children }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        {label}
        {required ? <span className="text-rose-500"> *</span> : null}
      </p>
      {children}
    </div>
  )
}

function MobileSectionTile({ section, issueCount = 0, revisionRequested = false, active = false, onClick }) {
  const { t } = usePreferences()
  const complete = issueCount === 0 && !revisionRequested
  const attention = issueCount > 0 || revisionRequested

  return (
    <button
      type="button"
      className={`vendor-mobile-profile-tile ${active ? "active" : ""} ${attention ? "attention" : ""}`}
      onClick={onClick}
    >
      <span className="vendor-mobile-profile-tile-status">
        {complete ? (
          <DashboardIcon name="check" />
        ) : (
          <span className="vendor-mobile-profile-tile-badge">{issueCount || "!"}</span>
        )}
      </span>
      <span className="vendor-mobile-profile-tile-icon">
        <DashboardIcon name={section.icon} />
      </span>
      <strong>{t(section.labelKey, section.label)}</strong>
    </button>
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
  const { t } = usePreferences()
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
        {helper ? <p className="text-sm text-slate-500 dark:text-slate-400">{helper}</p> : null}

        <button
          type="button"
          onClick={() => !disabled && setOpen((current) => !current)}
          disabled={disabled}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 outline-none transition hover:border-teal-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20 dark:disabled:bg-slate-900"
        >
          <span className={value.length ? "font-semibold text-slate-800 dark:text-white" : "text-slate-400 dark:text-slate-500"}>
            {value.length ? `${value.length} selected` : placeholder || "Select options"}
          </span>
          <DashboardIcon
            name="chevronRight"
            className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-90" : ""}`}
          />
        </button>

        <div className="min-h-[42px] rounded-2xl bg-slate-50 px-3 py-2 dark:border dark:border-slate-700/70 dark:bg-slate-950">
          {value.length ? (
            <div className="flex flex-wrap gap-2">
              {value.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-transparent dark:text-slate-200 dark:ring-slate-600"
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
            <p className="text-xs font-medium text-slate-400">{t("vendor.profile.no_option_selected", "No option selected yet.")}</p>
          )}
        </div>

        {open ? (
          <div className="absolute left-0 right-0 z-30 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700/80 dark:bg-slate-950">
            <div className="flex h-10 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-slate-700/80 dark:bg-slate-950">
              <DashboardIcon name="search" className="h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${label.toLowerCase()}`}
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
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
                      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition ${
                        selected
                          ? "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-300/70 dark:bg-transparent dark:text-teal-100"
                          : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-700/80 dark:hover:bg-white/5"
                      }`}
                    >
                      {option}
                      {selected ? <DashboardIcon name="check" className="h-4 w-4" /> : null}
                    </button>
                  )
                })
              ) : (
                <p className="px-3 py-4 text-sm text-slate-400">{t("vendor.profile.no_matching_option", "No matching option.")}</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </FieldBlock>
  )
}

export default function VendorProfile() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, refreshUser } = useAuth()
  const [vendor, setVendor] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [activeSection, setActiveSection] = useState(() => searchParams.get("section") || "company")
  const [selectedFiles, setSelectedFiles] = useState({})
  const [docErrors, setDocErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [signedDocumentUrls, setSignedDocumentUrls] = useState({})
  const [mobileEditingSection, setMobileEditingSection] = useState("")
  const effectiveRole = getEffectiveRole(user)
  const redirectPath = getApprovedRoute(user)
  const isApprovedVendor = user?.status === APPROVAL_STATUS.APPROVED
  const userId = user?.id || ""
  const userEmail = user?.email || ""
  const userPhone = user?.phone || ""

  useEffect(() => {
    const nextSection = searchParams.get("section")
    if (nextSection && PROFILE_SECTIONS.some((section) => section.id === nextSection)) {
      setActiveSection(nextSection)
    }
  }, [searchParams])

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
        setForm(mapVendorToForm(data, userEmail, userPhone))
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
  const isDraftVendor = vendor?.status === "pending" && !vendor?.submitted_for_review_at
  const isRevisionVendor = vendor?.status === "revision_requested"
  const canEditProfile = isDraftVendor || isRevisionVendor
  const canEditDocuments = canEditProfile || vendor?.status === "approved"

  useEffect(() => {
    let active = true
    const documentPaths = (vendor?.documents || [])
      .map((document) => document.file_url)
      .filter(Boolean)

    async function loadSignedDocumentUrls() {
      const entries = await Promise.all(
        [...new Set(documentPaths)].map(async (path) => {
          try {
            const signedUrl = await createSignedDocumentUrl(path)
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
  }, [vendor?.documents])

  useEffect(() => {
    const documentType = searchParams.get("document")
    if (activeSection !== "documents" || !documentType) {
      return undefined
    }

    const frame = requestAnimationFrame(() => {
      document
        .getElementById(`vendor-document-${documentType}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" })
    })

    return () => cancelAnimationFrame(frame)
  }, [activeSection, searchParams, vendor?.documents])

  function openSection(sectionId) {
    setActiveSection(sectionId)
    setMobileEditingSection("")
    setSearchParams({ section: sectionId })
  }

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
    // Per-section save: build a payload only from fields that have a value.
    // This allows vendors to save section by section without being blocked by
    // unfinished fields in other sections. The Submit for Review action will
    // enforce full completeness when the vendor is ready for procurement.
    setSaving(true)
    setFeedback({ tone: "", message: "" })

    try {
      const payload = {}
      const addText = (key, value) => {
        const text = (value || "").toString().trim()
        if (text) payload[key] = text
      }
      const addNumber = (key, value) => {
        if (value === "" || value === null || value === undefined) return
        const num = Number(value)
        if (Number.isFinite(num)) payload[key] = num
      }

      if (activeSection === "company") {
        addText("company_name", form.company_name)
        addText("contact_person", form.contact_person)
        addText("phone", form.phone)
        addText("address", form.address)
        addText("business_type", form.business_type)
        addText("tax_number", form.tax_number)
      } else if (activeSection === "fleet") {
        addText("service_coverage", form.service_coverage)
        addText("vehicle_type", serializeMultiValue(form.vehicle_type))
        addText("service_type", serializeMultiValue(form.service_type))
        addText("capacity_unit", form.capacity_unit)
        addNumber("fleet_count", form.fleet_count)
      } else if (activeSection === "commercial") {
        addNumber("price_range_min", form.price_range_min)
        addNumber("price_range_max", form.price_range_max)
        addText("pricing_model", form.pricing_model)
        addText("payment_term", form.payment_term)
        addText("lead_time_commitment", form.lead_time_commitment)
        if (form.backup_unit_available !== "") {
          payload.backup_unit_available = form.backup_unit_available === "yes"
        }
        addNumber("years_in_operation", form.years_in_operation)
        addNumber("project_reference_count", form.project_reference_count)
        addText("certification_details", form.certification_details)
        addText("project_history", form.project_history)
      }

      const updatedVendor = Object.keys(payload).length
        ? await updateMyVendorProfile(payload)
        : vendor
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
            ? "Section saved. Documents uploaded successfully."
            : "Section saved. You can continue editing or submit for review when all sections are complete.",
      })
      setMobileEditingSection("")
    } catch (nextError) {
      setFeedback({
        tone: "error",
        message:
          nextError.message ||
          "Failed to save vendor profile.",
      })
      // The save was rejected server-side, so nothing was committed. Reset the
      // form to the stored values so the UI stops showing unsaved edits (e.g. a
      // rejected email change must not linger on screen as if it were saved).
      try {
        const currentVendor = await getMyVendorProfile()
        setVendor(currentVendor)
        setForm(mapVendorToForm(currentVendor, userEmail, userPhone))
      } catch {
        // Keep the original error feedback if the refetch also fails.
      }
    } finally {
      setSaving(false)
    }
  }

  async function handleSubmitForReview() {
    setSubmitting(true)
    setFeedback({ tone: "", message: "" })
    try {
      const refreshedVendor = await submitMyVendorProfileForReview()
      setVendor(refreshedVendor)
      await refreshUser()
      setFeedback({
        tone: "success",
        message: "Profile submitted for procurement review. Editing is paused until they respond.",
      })
    } catch (nextError) {
      setFeedback({
        tone: "error",
        message: nextError.detail || nextError.message || "Failed to submit profile for review.",
      })
    } finally {
      setSubmitting(false)
    }
  }

  const hasSelectedDocuments = ALL_VENDOR_DOCUMENTS.some(
    (documentType) => selectedFiles[documentType]
  )
  const requiredUploadedCount = REQUIRED_VENDOR_DOCUMENTS.filter(
    (documentType) => documentsByType[documentType]
  ).length
  const activeSectionFromUrl = searchParams.get("section")
  const focusedDocumentType = searchParams.get("document")
  const isMobileSectionDetail = PROFILE_SECTIONS.some((section) => section.id === activeSectionFromUrl)
  const activeSectionMeta =
    PROFILE_SECTIONS.find((section) => section.id === activeSection) || PROFILE_SECTIONS[0]
  const editableMobileSections = ["company", "fleet", "commercial", "documents"]
  const canEditActiveSection = activeSection === "documents" ? canEditDocuments : canEditProfile
  const canEditMobileSection = editableMobileSections.includes(activeSection) && canEditActiveSection
  const isEditingMobileSection = mobileEditingSection === activeSection
  const revisionDocumentCount = ALL_VENDOR_DOCUMENTS.filter((documentType) =>
    documentNeedsRevision(documentsByType[documentType])
  ).length
  const revisionWorkSaved =
    !isRevisionVendor ||
    isTimestampAfter(vendor?.revision_updated_at, vendor?.last_send_back_at) ||
    ALL_VENDOR_DOCUMENTS.some((documentType) =>
      isTimestampAfter(documentsByType[documentType]?.updated_at, vendor?.last_send_back_at)
    )
  const requestedRevisionSections = getRequestedRevisionSections(vendor, documentsByType, revisionWorkSaved)
  const mobileAllSectionsComplete = ["company", "fleet", "commercial", "documents"]
    .every((sectionId) => getSectionStatus(sectionId, form, documentsByType) === "Complete")
  const canSubmitMobile = mobileAllSectionsComplete && (isDraftVendor || (isRevisionVendor && revisionWorkSaved))
  const mobileSectionAction = canEditMobileSection ? (
    isEditingMobileSection ? (
      <div className="vendor-mobile-profile-section-actions">
        <button
          type="button"
          className="vendor-mobile-profile-cancel-button"
          onClick={() => setMobileEditingSection("")}
        >
          {t("vendor.profile.cancel", "Cancel")}
        </button>
        <button
          type="submit"
          className="vendor-mobile-profile-save-button"
          disabled={saving}
        >
          {saving
            ? t("vendor.profile.saving", "Saving...")
            : hasSelectedDocuments
              ? t("vendor.profile.save_with_documents", "Save + Documents")
              : t("vendor.profile.save", "Save")}
        </button>
      </div>
    ) : (
      <button
        type="button"
        className="vendor-mobile-profile-edit-button"
        onClick={() => setMobileEditingSection(activeSection)}
      >
        <DashboardIcon name="pencil" />
        {t("vendor.profile.edit", "Edit")}
      </button>
    )
  ) : null

  const renderCompanySection = (action = null) => (
    <SectionCard
      icon="building"
      title={t("vendor.profile.company_info", "Company Info")}
      description={t("vendor.profile.company_info_desc", "Basic company identity used by procurement to review your vendor account.")}
      action={action}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <FieldBlock label={t("vendor.profile.company_name", "Company Name")} required>
          <Input value={form.company_name} placeholder={t("vendor.profile.company_name", "Company Name")} onChange={(event) => updateField("company_name", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.contact_person", "Contact Person")} required>
          <Input value={form.contact_person} placeholder={t("vendor.profile.contact_person", "Contact Person")} onChange={(event) => updateField("contact_person", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("common.email", "Email")}>
          <Input type="email" value={user?.email || form.email || ""} readOnly hint={t("vendor.profile.email_login_hint", "Login email. Contact admin to change it.")} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.phone_number", "Phone Number")} required>
          <Input value={form.phone} placeholder={t("vendor.profile.phone_number", "Phone Number")} onChange={(event) => updateField("phone", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.business_type", "Business Type")} required>
          <Input value={form.business_type} placeholder={t("vendor.profile.business_type", "Business Type")} onChange={(event) => updateField("business_type", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.tax_number", "Tax Number / NPWP")} required>
          <Input value={form.tax_number} placeholder={t("vendor.profile.tax_number", "Tax Number / NPWP")} onChange={(event) => updateField("tax_number", event.target.value)} />
        </FieldBlock>
        <div className="md:col-span-2">
          <FieldBlock label={t("vendor.profile.company_address", "Company Address")} required>
            <textarea
              value={form.address}
              onChange={(event) => updateField("address", event.target.value)}
              rows={4}
              placeholder={t("vendor.profile.address_placeholder", "Office address or operational address")}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
            />
          </FieldBlock>
        </div>
      </div>
    </SectionCard>
  )

  const renderFleetSection = (action = null) => (
    <SectionCard
      icon="activity"
      title={t("vendor.profile.service_fleet", "Service & Fleet")}
      description={t("vendor.profile.service_fleet_desc", "Tell procurement what services, coverage, vehicles, and operating capacity you can support.")}
      action={action}
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <SearchableMultiSelect
            label={t("vendor.profile.vehicle_type", "Vehicle Type")}
            helper={t("vendor.profile.vehicle_type_help", "Choose every fleet type your company can support.")}
            options={VEHICLE_TYPE_OPTIONS}
            value={form.vehicle_type}
            onChange={(value) => updateField("vehicle_type", value)}
            disabled={saving}
            placeholder={t("vendor.profile.select_vehicle_types", "Select vehicle types")}
            required
          />
          <SearchableMultiSelect
            label={t("vendor.profile.service_type", "Service Type")}
            helper={t("vendor.profile.service_type_help", "Select the logistics service categories you provide.")}
            options={SERVICE_TYPE_OPTIONS}
            value={form.service_type}
            onChange={(value) => updateField("service_type", value)}
            disabled={saving}
            placeholder={t("vendor.profile.select_service_types", "Select service types")}
            required
          />
          <div className="grid gap-4 md:grid-cols-2">
            <FieldBlock label={t("vendor.profile.capacity_unit", "Capacity Unit")} required>
              <Select value={form.capacity_unit} onChange={(event) => updateField("capacity_unit", event.target.value)} disabled={saving}>
                <option value="">{t("vendor.profile.select_capacity", "Select capacity range")}</option>
                {CAPACITY_UNIT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </Select>
            </FieldBlock>
            <FieldBlock label={t("vendor.profile.fleet_count", "Fleet Count")} required>
              <Input type="number" min="0" placeholder={t("vendor.profile.fleet_count_placeholder", "Number of active fleet units")} value={form.fleet_count} onChange={(event) => updateField("fleet_count", event.target.value)} />
            </FieldBlock>
            <FieldBlock label={t("vendor.profile.backup_availability", "Backup Unit Availability")}>
              <Select value={form.backup_unit_available} onChange={(event) => updateField("backup_unit_available", event.target.value)} disabled={saving}>
                <option value="">{t("vendor.profile.select_backup_status", "Select backup unit status")}</option>
                {BACKUP_UNIT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            </FieldBlock>
            <FieldBlock label={t("vendor.profile.years_operation", "Years in Operation")}>
              <Input type="number" min="0" placeholder={t("vendor.profile.years_operation_placeholder", "Company operation years")} value={form.years_in_operation} onChange={(event) => updateField("years_in_operation", event.target.value)} />
            </FieldBlock>
          </div>
          <FieldBlock label={t("vendor.profile.service_coverage", "Service Coverage")} required>
            <textarea
              value={form.service_coverage}
              onChange={(event) => updateField("service_coverage", event.target.value)}
              rows={4}
              placeholder={t("vendor.profile.service_coverage_help", "Cities, zones, or service corridors you can reliably cover.")}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
            />
          </FieldBlock>
        </div>
        <aside className="rounded-2xl border border-slate-100 bg-slate-50 p-5 dark:border-slate-700/70 dark:bg-slate-950">
          <div className="flex items-center gap-3">
            <DashboardIcon name="info" className="h-5 w-5 text-teal-700" />
            <p className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.capability_preview", "Capability preview")}</p>
          </div>
          <div className="mt-5 space-y-4 text-sm leading-6 text-slate-600 dark:text-slate-400">
            <p><span className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.vehicles", "Vehicles")}:</span> {form.vehicle_type.length ? form.vehicle_type.join(", ") : t("vendor.profile.no_option_selected", "Not selected")}</p>
            <p><span className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.services", "Services")}:</span> {form.service_type.length ? form.service_type.join(", ") : t("vendor.profile.no_option_selected", "Not selected")}</p>
            <p><span className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.capacity", "Capacity")}:</span> {form.capacity_unit || t("vendor.profile.no_option_selected", "Not selected")}</p>
            <p><span className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.fleet", "Fleet")}:</span> {form.fleet_count || t("common.not_set", "Not set")}</p>
            <p><span className="font-semibold text-slate-900 dark:text-white">{t("vendor.profile.coverage", "Coverage")}:</span> {form.service_coverage || t("common.not_set", "Not set")}</p>
          </div>
        </aside>
      </div>
    </SectionCard>
  )

  const renderCommercialSection = (action = null) => (
    <SectionCard
      icon="clipboard"
      title={t("vendor.profile.commercial_info", "Commercial Info")}
      description={t("vendor.profile.commercial_info_desc", "Pricing and commercial terms help procurement understand your offer before review.")}
      action={action}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <FieldBlock label={t("vendor.profile.pricing_model", "Pricing Model")} required>
          <Select value={form.pricing_model} onChange={(event) => updateField("pricing_model", event.target.value)} disabled={saving}>
            <option value="">{t("vendor.profile.select_pricing_model", "Select pricing model")}</option>
            {PRICING_MODEL_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </Select>
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.payment_term", "Payment Term")} required>
          <Select value={form.payment_term} onChange={(event) => updateField("payment_term", event.target.value)} disabled={saving}>
            <option value="">{t("vendor.profile.select_payment_term", "Select payment term")}</option>
            {PAYMENT_TERM_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </Select>
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.price_min", "Price Range Min (IDR)")} required>
          <Input type="number" min="0" placeholder={t("vendor.profile.price_min_placeholder", "Minimum quoted price")} value={form.price_range_min} onChange={(event) => updateField("price_range_min", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.price_max", "Price Range Max (IDR)")} required>
          <Input type="number" min="0" placeholder={t("vendor.profile.price_max_placeholder", "Maximum quoted price")} value={form.price_range_max} onChange={(event) => updateField("price_range_max", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.lead_time", "Lead Time Commitment")}>
          <Input placeholder={t("vendor.profile.lead_time_placeholder", "Example: 24 hours for standard dispatch")} value={form.lead_time_commitment} onChange={(event) => updateField("lead_time_commitment", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.reference_count", "Project Reference Count")}>
          <Input type="number" min="0" placeholder={t("vendor.profile.reference_count_placeholder", "Number of relevant references or projects")} value={form.project_reference_count} onChange={(event) => updateField("project_reference_count", event.target.value)} />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.certification_details", "Certification Details")}>
          <textarea value={form.certification_details} onChange={(event) => updateField("certification_details", event.target.value)} rows={5} placeholder={t("vendor.profile.certification_placeholder", "Summarize active certifications.")} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20" />
        </FieldBlock>
        <FieldBlock label={t("vendor.profile.project_reference", "Project Reference")}>
          <textarea value={form.project_history} onChange={(event) => updateField("project_history", event.target.value)} rows={5} placeholder={t("vendor.profile.project_reference_placeholder", "Describe key projects or relevant logistics experience.")} className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20" />
        </FieldBlock>
      </div>
    </SectionCard>
  )

  const renderDocumentsSection = (action = null) => {
    const sortedDocumentTypes = [...ALL_VENDOR_DOCUMENTS].sort((first, second) => {
      const firstDocument = documentsByType[first]
      const secondDocument = documentsByType[second]
      const rank = (document) => {
        if (document?.status === "rejected") return 0
        if (!document) return 1
        if (document.status === "pending") return 2
        return 3
      }
      return rank(firstDocument) - rank(secondDocument)
    })

    return (
      <SectionCard
        icon="file"
        title={t("vendor.profile.documents", "Documents")}
        description={t("vendor.profile.documents_desc", "Required documents are reviewed by procurement. Fix rejected or missing documents first.")}
        action={action}
      >
        <div className="mb-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("vendor.profile.required_uploaded", "Required uploaded")}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{requiredUploadedCount}/{REQUIRED_VENDOR_DOCUMENTS.length}</p>
          </div>
          <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <p className="text-xs font-semibold uppercase tracking-wide">{t("vendor.profile.rejected", "Rejected")}</p>
            <p className="mt-2 text-2xl font-semibold">{(vendor?.documents || []).filter((item) => item.status === "rejected").length}</p>
          </div>
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700">
            <p className="text-xs font-semibold uppercase tracking-wide">{t("vendor.profile.pending_review", "Pending review")}</p>
            <p className="mt-2 text-2xl font-semibold">{(vendor?.documents || []).filter((item) => item.status === "pending").length}</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {sortedDocumentTypes.map((documentType) => {
            const definition = getVendorDocumentDefinition(documentType)
            const existingDocument = documentsByType[documentType]
            const requirementLabel = getVendorDocumentRequirementLabel(documentType)

            return (
              <div
                key={documentType}
                id={`vendor-document-${documentType}`}
                className={focusedDocumentType === documentType ? "vendor-document-target" : ""}
              >
                <UploadBox
                  label={definition.label}
                  required={requirementLabel === "Required"}
                  requirementLabel={requirementLabel}
                  file={selectedFiles[documentType]}
                  previewUrl={getDocumentPreviewUrl(existingDocument, signedDocumentUrls)}
                  accept=".pdf,.jpg,.jpeg,.png"
                  helperText={`${definition.description} • PDF, JPG, PNG`}
                  actionLabel={existingDocument?.status === "rejected" ? "Replace" : "Change"}
                  emptyActionLabel="Upload"
                  statusLabel={
                    selectedFiles[documentType] || existingDocument?.file_url
                      ? existingDocument?.status === "verified" || existingDocument?.status === "approved"
                        ? "Verified"
                        : existingDocument?.status === "rejected"
                        ? "Rejected"
                        : "Uploaded"
                      : ""
                  }
                  error={docErrors[documentType] || existingDocument?.reject_reason || ""}
                  onOpen={existingDocument?.file_url ? () => openSignedDocument(existingDocument.file_url) : null}
                  onChange={(file) => handleSelectFile(documentType, file)}
                />
              </div>
            )
          })}
        </div>
      </SectionCard>
    )
  }

  const renderReviewSection = () => {
    const sectionStatuses = [
      ["Company Info", getSectionStatus("company", form, documentsByType)],
      ["Service & Fleet", getSectionStatus("fleet", form, documentsByType)],
      ["Commercial Info", getSectionStatus("commercial", form, documentsByType)],
      ["Documents", getSectionStatus("documents", form, documentsByType)],
    ]
    const completedCount = sectionStatuses.filter(([, status]) => status === "Complete").length
    const allSectionsComplete = completedCount === sectionStatuses.length
    const canSubmitReview = allSectionsComplete && (!isRevisionVendor || revisionWorkSaved)
    const alreadySubmitted = Boolean(vendor?.submitted_for_review_at)
    const reviewItems = [
      ...sectionStatuses,
      ["Procurement Review", alreadySubmitted ? "Submitted" : vendor?.ready_for_evaluation ? "Ready" : "Waiting"],
    ]

    return (
      <SectionCard
        icon="shield"
        title={t("vendor.profile.review_summary", "Review Summary")}
        description={t("vendor.profile.review_summary_desc", "Track section completion and submit your profile when everything is ready.")}
      >
        {/* Progress indicator */}
        <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {t("vendor.profile.progress", "Progress")}: {completedCount} {t("common.of", "of")} {sectionStatuses.length} {t("vendor.profile.sections_complete", "sections complete")}
            </p>
            <span className={`text-xs font-semibold ${allSectionsComplete ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
              {allSectionsComplete ? "Ready to submit" : `${sectionStatuses.length - completedCount} more to go`}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-2 rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${(completedCount / sectionStatuses.length) * 100}%` }}
            />
          </div>
        </div>

        <div className="grid gap-3">
          {reviewItems.map(([label, status]) => (
            <div key={label} className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{label}</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {label === "Procurement Review" ? "Review activates after you submit your completed profile." : "Required setup section"}
                </p>
              </div>
              <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                status === "Complete" || status === "Ready" || status === "Submitted"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : status === "Waiting"
                  ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                  : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
              }`}>
                {status}
              </span>
            </div>
          ))}
        </div>

        {/* Submit for Review CTA */}
        {alreadySubmitted ? (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800 dark:border-emerald-300/50 dark:bg-emerald-400/10 dark:text-emerald-100">
            <p className="font-semibold">{t("vendor.profile.submitted", "Profile submitted for review")}</p>
            <p className="mt-1 text-xs">{t("vendor.profile.submitted_desc", "Procurement is now reviewing your profile. You can still update individual sections, but the review queue uses the data captured at submission time.")}</p>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 dark:border-sky-300/50 dark:bg-slate-950">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-sky-900 dark:text-sky-100">{t("vendor.profile.submit_review", "Submit for procurement review")}</p>
                <p className="mt-1 text-xs leading-5 text-sky-700 dark:text-sky-200">
                  {allSectionsComplete
                    ? isRevisionVendor && !revisionWorkSaved
                      ? "Save at least one requested revision before resubmitting."
                      : "All sections look complete. Submit to send your profile into procurement's qualification queue."
                    : "Complete every section above first. The Submit button activates automatically when you're ready."}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubmitForReview}
                disabled={!canSubmitReview || submitting}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <DashboardIcon name="check" className="h-4 w-4" />
                {submitting ? "Submitting..." : isRevisionVendor ? "Resubmit" : "Submit for Review"}
              </button>
            </div>
          </div>
        )}

        {vendor?.review_note ? (
          <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-6 text-violet-800 dark:border-violet-300/50 dark:bg-violet-400/10 dark:text-violet-100">
            <p className="font-semibold">{t("vendor.profile.latest_note", "Latest procurement note")}</p>
            <p className="mt-1">{vendor.review_note}</p>
          </div>
        ) : null}
      </SectionCard>
    )
  }

  const renderActiveSection = (action = null) => {
    if (activeSection === "fleet") return renderFleetSection(action)
    if (activeSection === "commercial") return renderCommercialSection(action)
    if (activeSection === "documents") return renderDocumentsSection(action)
    if (activeSection === "review") return renderReviewSection()
    if (activeSection === "security") return <AccountSecurityPanel accountType="vendor" />
    return renderCompanySection(action)
  }

  const mobileProfileContent = (
    <div className="vendor-mobile-profile">
      {!isMobileSectionDetail ? (
        <>
          {feedback.message ? (
            <NoticeBanner
              message={feedback.message}
              tone={feedback.tone || "info"}
              onClose={() => setFeedback({ tone: "", message: "" })}
            />
          ) : null}

          {loading ? (
            <div className="vendor-mobile-profile-loading">{t("vendor.profile.loading", "Loading profile...")}</div>
          ) : (
            <div className="vendor-mobile-profile-overview">
              {isRevisionVendor ? (
                <div className="vendor-mobile-profile-revision-note">
                  <p>{t("vendor.profile.revision_requested", "Revision requested")}</p>
                  <span>
                    {vendor?.review_note ||
                      vendor?.last_send_back_reason ||
                      t("vendor.profile.revision_requested_desc", "Open the marked section, edit the requested data, save it, then resubmit.")}
                  </span>
                </div>
              ) : null}
              <button
                type="button"
                className="vendor-mobile-profile-submit-button"
                disabled={!canSubmitMobile || submitting}
                onClick={handleSubmitForReview}
                title={
                  isRevisionVendor && !canSubmitMobile
                    ? revisionDocumentCount
                      ? t("vendor.profile.replace_requested_documents", "Replace the requested document first, then save before resubmitting.")
                      : t("vendor.profile.complete_sections_before_resubmit", "Complete and save every section before resubmitting.")
                    : ""
                }
              >
                <DashboardIcon name="check" />
                {submitting
                  ? t("vendor.profile.submitting", "Submitting...")
                  : isRevisionVendor
                  ? t("vendor.profile.resubmit_review", "Resubmit")
                  : t("vendor.profile.submit_review", "Submit")}
              </button>
              <div className="vendor-mobile-profile-grid">
                {MOBILE_PROFILE_SECTIONS.map((section) => (
                  <MobileSectionTile
                    key={section.id}
                    section={section}
                    issueCount={getSectionIssueCount(section.id, form, documentsByType)}
                    revisionRequested={requestedRevisionSections.has(section.id)}
                    active={section.id === "company"}
                    onClick={() => openSection(section.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={handleSave} className="vendor-mobile-profile-detail">
          <header className="vendor-mobile-profile-detail-header">
            <button
              type="button"
              onClick={() => {
                setSearchParams({})
                setActiveSection("company")
                setMobileEditingSection("")
              }}
              aria-label={t("vendor.profile.back_overview", "Back to profile overview")}
            >
              <DashboardIcon name="arrowLeft" />
            </button>
            <div>
              <p>{t("vendor.profile.title", "Vendor Profile")}</p>
              <h1>{activeSectionMeta.labelKey ? t(activeSectionMeta.labelKey, activeSectionMeta.label) : activeSectionMeta.label}</h1>
            </div>
          </header>

          <NoticeBanner
            message={feedback.message}
            tone={feedback.tone || "info"}
            onClose={() => setFeedback({ tone: "", message: "" })}
          />

              {loading ? (
            <div className="vendor-mobile-profile-loading">{t("vendor.profile.loading", "Loading profile...")}</div>
          ) : (
            <>
              <fieldset
                disabled={editableMobileSections.includes(activeSection) && !canEditActiveSection}
                className={!isEditingMobileSection && canEditMobileSection ? "vendor-mobile-profile-readonly" : ""}
              >
                {renderActiveSection(mobileSectionAction)}
              </fieldset>

            </>
          )}
        </form>
      )}
    </div>
  )

  const pageContent = (
    <>
      {mobileProfileContent}
      <div className="vendor-profile-desktop-content space-y-6">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none lg:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">{t("vendor.profile.company_profile", "Company Profile")}</p>
            <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">{t("vendor.profile.complete_profile", "Complete your vendor profile")}</h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500 dark:text-slate-400">
              {t("vendor.profile.page_desc", "Manage company data, service capacity, documents, review readiness, and account security in one place.")}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge status={vendor?.status || "pending"} />
            {vendor?.status === "approved" && vendor?.selection_status === "consider_with_caution" ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/15 dark:text-amber-100 dark:ring-amber-300/40">
                <DashboardIcon name="layers" className="h-3 w-3" />
                {t("vendor.profile.backup_vendor", "Backup vendor")}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <NoticeBanner
        message={feedback.message}
        tone={feedback.tone || "info"}
        onClose={() => setFeedback({ tone: "", message: "" })}
      />

      {loading ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          {t("vendor.profile.loading_company", "Loading company profile...")}
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <section className="sticky top-4 z-20 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm ring-0 backdrop-blur dark:border-slate-700/70 dark:bg-slate-950/95 dark:shadow-none">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap gap-2">
                {PROFILE_SECTIONS.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => openSection(section.id)}
                    className={`inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${
                      activeSection === section.id
                        ? "border border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
                    }`}
                  >
                    <DashboardIcon name={section.icon} className="h-4 w-4" />
                    {t(section.labelKey, section.label)}
                    {section.id !== "review" && section.id !== "security" ? (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] ${
                        activeSection === section.id ? "bg-teal-100 text-teal-700 dark:bg-transparent dark:text-teal-100" : "bg-slate-100 text-slate-500 dark:bg-transparent dark:text-slate-400"
                      }`}>
                        {getSectionStatus(section.id, form, documentsByType)}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={saving || !canEditActiveSection}
                className={`inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white transition ${
                  saving ? "cursor-not-allowed bg-slate-300" : "bg-teal-600 hover:bg-teal-700"
                }`}
              >
                {saving ? "Saving..." : hasSelectedDocuments ? "Save Changes + Documents" : "Save Changes"}
              </button>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("vendor.profile.required_documents", "Required documents")}</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{requiredUploadedCount}/{REQUIRED_VENDOR_DOCUMENTS.length}</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("vendor.profile.uploaded_required", "Uploaded required files")}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("vendor.profile.account_readiness", "Account readiness")}</p>
              <p className="mt-2 text-2xl font-semibold capitalize text-slate-900 dark:text-white">{vendor?.ready_for_evaluation ? "Ready" : "In progress"}</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("vendor.profile.for_review", "For procurement review")}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("vendor.profile.latest_note", "Latest note")}</p>
              <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{vendor?.review_note || "No reviewer note yet."}</p>
            </div>
          </section>

          <fieldset disabled={editableMobileSections.includes(activeSection) && !canEditActiveSection}>
            {renderActiveSection()}
          </fieldset>
        </form>
      )}
      </div>
    </>
  )

  if (isApprovedVendor) {
    return (
      <PortalLayout
        brand={t("vendor.workspace.brand", "Vendor Workspace")}
        accountLabel={t("vendor.profile.title", "Vendor Profile")}
        menu={getVendorMenu(t)}
        mobileTitle={t("vendor.nav.profile", "Profile")}
        mobileSubtitle={t("vendor.profile.mobile_subtitle", "Manage account data")}
      >
        {pageContent}
      </PortalLayout>
    )
  }

  return <PendingWorkspaceLayout>{pageContent}</PendingWorkspaceLayout>
}

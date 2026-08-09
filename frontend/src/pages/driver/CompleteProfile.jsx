import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import PendingWorkspaceLayout from "../../components/layout/PendingWorkspaceLayout"
import DashboardIcon from "../../components/layout/DashboardIcon"
import MobileAdminReviewNote from "../../components/driver/MobileAdminReviewNote"
import PendingCompetencyScheduleCard from "../../components/driver/PendingCompetencyScheduleCard"
import DriverUnavailabilitySection from "../../components/driver/DriverUnavailabilitySection"
import ApprovalRedirectScreen from "../../components/ui/ApprovalRedirectScreen"
import ConfirmDialog from "../../components/ui/ConfirmDialog"
import DatePicker from "../../components/ui/DatePicker"
import Input from "../../components/ui/Input"
import NoticeBanner from "../../components/ui/NoticeBanner"
import Select from "../../components/ui/Select"
import UploadBox from "../../components/ui/UploadBox"
import { useAuth } from "../../hooks/useAuth"
import { useApprovalStatusWatch } from "../../hooks/useApprovalStatusWatch"
import { useDriverCompetency } from "../../hooks/useDriverCompetency"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { saveMySimOcr, updateDriverProfile } from "../../lib/driverApi"
import { getPendingCompetencyStage } from "../../lib/driverCompetency"
import { canRunSimOcr, runSimOcr } from "../../lib/simOcr"
import {
  LOW_EGRESS_MODE_ENABLED,
  LOW_EGRESS_NOTICE,
} from "../../lib/egressMode"
import {
  createSignedDocumentUrl,
  openSignedDocument,
  prepareFileForUpload,
} from "../../lib/storage"
import { supabase } from "../../lib/supabase"
import {
  getDefaultBirthdateView,
  getTodayInJakartaDate,
  isFutureIsoDate,
} from "../../lib/date"
import {
  DRIVER_DOCUMENT_ACCEPT,
  getCapacityOptionsByVehicleType,
  getFuelEfficiencyOptions,
  DRIVER_IMAGE_ACCEPT,
  buildDriverAddress,
  getBaliCityRegencyOptions,
  getBaliDistrictOptions,
  normalizePlateNumber,
  validateDriverUploadFile,
} from "../../utils/driverOnboardingConfig"
import {
  APPROVAL_STATUS,
  canAccessEcoBaliRouteModule,
  formatSiteLabel,
  getApprovedRoute,
  getEffectiveRole,
  getRoleLabel,
} from "../../utils/authFlow"
import {
  sanitizeFullName,
  sanitizePhoneNumber,
  validateFullName,
  validatePhoneNumber,
  validateRequired,
} from "../../utils/authValidation"
import {
  getPendingDocumentDefinitions,
  getPendingProgress,
  getPendingRequiredFields,
} from "../../utils/pendingAccess"

const REQUIRED_FIELD_LABELS = {
  full_name: { key: "common.full_name", fallback: "Full Name" },
  username: { key: "common.username", fallback: "Username" },
  phone: { key: "common.phone_number", fallback: "Phone Number" },
  date_of_birth: { key: "driver.onboarding.date_of_birth", fallback: "Date of Birth" },
  address_province: { key: "driver.onboarding.province", fallback: "Province" },
  address_city_regency: { key: "driver.onboarding.city_regency", fallback: "City / Regency" },
  address_district: { key: "driver.onboarding.district", fallback: "District" },
  address_detail: { key: "driver.onboarding.full_address", fallback: "Full Address" },
  emergency_contact_name: {
    key: "driver.onboarding.emergency_contact_name",
    fallback: "Emergency Contact Name",
  },
  emergency_contact_phone: {
    key: "driver.onboarding.emergency_contact_phone",
    fallback: "Emergency Contact Phone",
  },
  plate: { key: "driver.vehicle_plate", fallback: "License Plate" },
  vehicle_type: { key: "driver.vehicle_type_label", fallback: "Vehicle Type" },
  fuel_type: { key: "driver.vehicle_fuel_type", fallback: "Fuel Type" },
  capacity_bag: { key: "driver.vehicle_capacity_bag", fallback: "Capacity (Bags)" },
  fuel_efficiency_kmpl: { key: "driver.vehicle_fuel_efficiency", fallback: "Fuel Efficiency (km/L)" },
}

const DOCUMENT_LABELS = {
  KTP: { key: "driver.document_ktp", fallback: "KTP" },
  SIM: { key: "driver.document_sim", fallback: "SIM" },
  Photo: { key: "driver.document_photo", fallback: "Photo" },
  "Business License": { key: "vendor.document.business_license", fallback: "Business License" },
  "Environmental Permit": { key: "vendor.document.environmental_permit", fallback: "Environmental Permit" },
  "Safety Certification": { key: "vendor.document.safety_certification", fallback: "Safety Certification" },
  "Employee ID / Assignment Letter": {
    key: "procurement.document.employee_assignment",
    fallback: "Employee ID / Assignment Letter",
  },
}

function translateFieldLabel(t, fieldKey) {
  const label = REQUIRED_FIELD_LABELS[fieldKey]
  return label ? t(label.key, label.fallback) : fieldKey
}

function translateDocumentLabel(t, document) {
  const label = DOCUMENT_LABELS[document?.label]
  return label ? t(label.key, label.fallback) : document?.label || ""
}

function createInitialForm(user) {
  return {
    full_name: user?.full_name || "",
    username: user?.username || "",
    phone: user?.phone || "",
    date_of_birth: user?.date_of_birth || "",
    address_province: user?.address_province || "Bali",
    address_city_regency: user?.address_city_regency || "",
    address_district: user?.address_district || "",
    address_detail: user?.address_detail || user?.address || "",
    emergency_contact_name: user?.emergency_contact_name || "",
    emergency_contact_phone: user?.emergency_contact_phone || "",
    plate: user?.plate || "",
    vehicle_type: user?.vehicle_type || "",
    fuel_type: user?.fuel_type || "",
    capacity_bag: user?.capacity_bag ? String(user.capacity_bag) : "",
    fuel_efficiency_kmpl: user?.fuel_efficiency_kmpl ? String(user.fuel_efficiency_kmpl) : "",
  }
}

function createEmptyFiles() {
  return {
    ktpFile: null,
    simFile: null,
    stnkFile: null,
    vehiclePhotoFile: null,
    photoFile: null,
    licenseFile: null,
    envFile: null,
    safetyFile: null,
    employeeCardFile: null,
  }
}

function formatDateLabel(value) {
  if (!value) return "-"

  try {
    return new Date(value).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  } catch {
    return "-"
  }
}

function formatStatusLabel(status, blocked) {
  if (blocked) return "Blocked"
  if (!status) return "Draft"
  return status.replace(/_/g, " ")
}

function statusBadgeClasses(status, blocked) {
  if (blocked) return "bg-amber-100 text-amber-700"
  if (status === APPROVAL_STATUS.SUBMITTED) return "bg-sky-100 text-sky-700"
  if (status === APPROVAL_STATUS.SEND_BACK) return "bg-amber-100 text-amber-800"
  if (status === APPROVAL_STATUS.APPROVED) return "bg-emerald-100 text-emerald-700"
  if (status === APPROVAL_STATUS.ON_HOLD) return "bg-violet-100 text-violet-700"
  if (status === APPROVAL_STATUS.REJECTED) return "bg-rose-100 text-rose-700"
  return "bg-slate-100 text-slate-700"
}

function readDriverCode(user) {
  if (user?.driver_code) return user.driver_code
  if (user?.status === APPROVAL_STATUS.APPROVED) return "Pending setup"
  return "Pending approval"
}

function canShowDriverCode(user, isPendingWorkspace) {
  if (!isPendingWorkspace) return true
  return Boolean(user?.driver_code) || user?.status === APPROVAL_STATUS.APPROVED
}

function toSentenceCase(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function DetailRow({ icon, label, value }) {
  return (
    <div className="grid gap-3 border-b border-slate-100 py-4 last:border-b-0 dark:border-slate-700/70 sm:grid-cols-[220px_1fr]">
      <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 dark:border dark:border-sky-300/50 dark:bg-transparent dark:text-sky-100">
          <DashboardIcon name={icon} className="h-4 w-4" />
        </span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <div className="text-sm font-semibold text-slate-900 dark:text-white">{value || "-"}</div>
    </div>
  )
}

function SectionCard({ icon, title, description, children }) {
  return (
    <section className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none lg:p-8">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 dark:border dark:border-sky-300/50 dark:bg-transparent dark:text-sky-100">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white">{title}</p>
          {description ? <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

function MobileDriverProfileHome({
  form,
  user,
  roleLabel,
  siteLabel,
  heroPhotoUrl,
  canEdit,
  onEdit,
  onLogout
}) {
  const { t } = usePreferences()
  const driverCode = readDriverCode(user);

  return (
    <div className="driver-mobile-profile-home md:hidden">
      {/* 1. Area Avatar & Status */}
      <section className="driver-mobile-profile-hero">
        <div className="driver-mobile-profile-avatar">
          {heroPhotoUrl ? (
            <img src={heroPhotoUrl} alt={form.full_name || roleLabel} />
          ) : (
            <span>{(form.full_name || roleLabel).slice(0, 2).toUpperCase()}</span>
          )}
        </div>
        <h1>{form.full_name || roleLabel}</h1>
        <p>{t("driver.driver_id_label", "Driver ID")}: {driverCode} • {siteLabel}</p>
        <span className="driver-status-pill-green">{t("driver.available_online", "Available & Online")}</span>
      </section>

      {/* 2. Area Kendaraan Aktif */}
      <section className="driver-mobile-profile-section">
        <p className="driver-mobile-section-title">{t("driver.active_vehicle_section", "ACTIVE VEHICLE")}</p>
        <div className="driver-mobile-menu-card">
          <div className="flex items-center gap-4">
            <span className="driver-mobile-profile-icon">
              <DashboardIcon name="truck" />
            </span>
            <div className="flex-1 min-w-0">
              <strong className="block text-slate-900 dark:text-white font-bold text-base truncate">
                {t("driver.set_by_operations", "Assigned by operations")}
              </strong>
              {/* <small className="block text-slate-500 dark:text-slate-400 text-sm mt-0.5">
                Kendaraan, plat &amp; kapasitas diatur tim operasional. Truk untuk tugasmu (beserta platnya) tampil di rute aktif.
              </small> */}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Area Pengaturan Akun (Stacked Buttons) */}
      <section className="driver-mobile-profile-section">
        <p className="driver-mobile-section-title">{t("driver.account_settings_section", "ACCOUNT SETTINGS")}</p>
        <div className="flex flex-col gap-3">

          <button type="button" onClick={onEdit} disabled={!canEdit} className="driver-mobile-menu-item">
            <div className="flex items-center gap-3">
              <DashboardIcon name="user" className="w-5 h-5 text-slate-400" />
              <span className="font-semibold">{t("driver.personal_info_documents", "Personal Info & Documents")}</span>
            </div>
            <DashboardIcon name="chevronRight" className="w-5 h-5 text-slate-500" />
          </button>

          {/* <button type="button" className="driver-mobile-menu-item">
            <div className="flex items-center gap-3">
              <DashboardIcon name="info" className="w-5 h-5 text-slate-400" />
              <span className="font-semibold">Pusat Bantuan / SOP</span>
            </div>
            <DashboardIcon name="chevronRight" className="w-5 h-5 text-slate-500" />
          </button> */}

          <DriverUnavailabilitySection />

          <button type="button" onClick={onLogout} className="driver-mobile-menu-item logout-variant">
            <div className="flex items-center gap-3">
              <DashboardIcon name="logout" className="w-5 h-5" />
              <span className="font-semibold">{t("driver.end_shift_logout", "End Shift & Log Out")}</span>
            </div>
          </button>

        </div>
      </section>
    </div>
  )
}

function FieldBlock({ label, required = false, children }) {
  return (
    <div className="driver-mobile-onboarding-field-card">
      <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
        {label}
        {required ? <span className="text-rose-500"> *</span> : null}
      </p>
      {children}
    </div>
  )
}

function DocumentStatusCard({ label, uploaded, onOpen }) {
  return (
    <div
      className={`rounded-[26px] border px-4 py-5 ${
        uploaded ? "border-emerald-200 bg-emerald-50 dark:bg-transparent" : "border-slate-200 bg-slate-50 dark:border-slate-700/70 dark:bg-slate-950"
      }`}
    >
      <span
        className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${
          uploaded ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        }`}
      >
        <DashboardIcon name={uploaded ? "shield" : "file"} className="h-5 w-5" />
      </span>
      <p className="mt-4 text-base font-semibold text-slate-900 dark:text-white">{label}</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{uploaded ? "Uploaded" : "Missing"}</p>
      {uploaded && onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="mt-4 text-sm font-semibold text-teal-700 transition hover:text-teal-600"
        >
          Open file
        </button>
      ) : null}
    </div>
  )
}

function MobileOnboardingProgress({ step }) {
  return (
    <div className="driver-mobile-onboarding-progress" aria-label={`Step ${step} of 3`}>
      {[1, 2, 3].map((item) => (
        <span key={item} className={item <= step ? "active" : ""} />
      ))}
    </div>
  )
}

function MobileOnboardingHeader({ step, onBack, onLogout }) {
  const { t } = usePreferences()
  return (
    <div className="driver-mobile-onboarding-header">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="driver-mobile-onboarding-header-back"
      >
        <DashboardIcon name="arrowLeft" />
      </button>
      <div className="driver-mobile-onboarding-header-title">
        <span>{t("driver.onboarding.header_title", "Driver onboarding")}</span>
        <strong>{t("driver.onboarding.step_of", "Step {step} of 3").replace("{step}", step)}</strong>
      </div>
      <button
        type="button"
        onClick={onLogout}
        aria-label="Logout"
        className="driver-mobile-onboarding-header-logout"
      >
        <DashboardIcon name="logout" />
        <span>Logout</span>
      </button>
    </div>
  )
}

function MobilePendingChecklist({ user, progress, competency }) {
  const { t } = usePreferences()
  const completedDocs = progress.completedDocumentCount || 0
  const hasSubmitted = user?.status === APPROVAL_STATUS.SUBMITTED
  const hasDocuments = completedDocs > 0
  const hasCoreData =
    progress.totalFieldCount > 0 &&
    progress.completedFieldCount >= Math.ceil(progress.totalFieldCount * 0.6)
  const { passedTest, scheduledTest } = getPendingCompetencyStage(competency)

  // LOGIKA STATUS: done, active, pending, locked
  const items = [
    {
      title: t("driver.onboarding.account_created", "Account Created"),
      subtitle: user?.email || t("driver.onboarding.account_ready", "Account ready"),
      state: "done",
      icon: "check",
    },
    {
      title: t("driver.onboarding.personal_vehicle", "Personal Data"),
      subtitle: t(
        "driver.onboarding.personal_vehicle_desc",
        "Provide your identity and address."
      ),
      state: hasSubmitted || hasCoreData ? "done" : "active",
      icon: hasSubmitted || hasCoreData ? "check" : "", // Kosong, dot dibuat pakai CSS
    },
    {
      title: t("driver.onboarding.document_upload", "Document Upload"),
      subtitle: t("driver.onboarding.document_upload_desc", "Upload your KTP and SIM."),
      state: hasDocuments ? "done" : hasSubmitted ? "done" : (hasCoreData ? "active" : "pending"),
      icon: hasDocuments || hasSubmitted ? "check" : "",
    },
    {
      title: t("driver.onboarding.competency_test", "Competency Test"),
      subtitle: passedTest
        ? t("driver.onboarding.competency_passed", "Competency test completed successfully.")
        : scheduledTest
          ? t("driver.onboarding.competency_scheduled", "Check and attend the scheduled test above.")
          : t("driver.onboarding.competency_waiting", "Admin will schedule this after SIM verification."),
      state: passedTest ? "done" : scheduledTest ? "active" : "locked",
      icon: passedTest ? "check" : scheduledTest ? "calendar" : "lock",
    },
    {
      title: t("driver.onboarding.admin_verification", "Admin Verification"),
      subtitle: t(
        "driver.onboarding.admin_verification_desc",
        "Wait for our team to verify your application."
      ),
      state: hasSubmitted && passedTest ? "active" : "locked",
      icon: hasSubmitted && passedTest ? "clock" : "lock", // Ikon gembok untuk status locked
    },
  ]

  return (
    <section className="driver-mobile-onboarding-checklist">
      <p className="driver-mobile-section-title">
        {t("driver.onboarding.progress_checklist", "Progress Checklist")}
      </p>
      <div className="driver-mobile-checklist-card">
        {items.map((item) => (
          <div key={item.title} className={`driver-mobile-onboarding-checkitem ${item.state}`}>
            <span>
              {item.icon ? <DashboardIcon name={item.icon} /> : null}
            </span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.subtitle}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function MobilePendingOnboardingHome({
  user,
  progress,
  competency,
  canEdit,
  onContinue,
  feedback,
  onDismissFeedback,
  onLogout,
}) {
  const { t } = usePreferences()
  const isSubmitted = user?.status === APPROVAL_STATUS.SUBMITTED
  const isRevision =
    user?.status === APPROVAL_STATUS.SEND_BACK ||
    user?.status === APPROVAL_STATUS.REJECTED

  const title = isSubmitted
    ? t("driver.onboarding.application_submitted", "Application Submitted")
    : isRevision
      ? t("driver.onboarding.revision_needed", "Revision Needed")
      : t("driver.onboarding.registration_draft", "Registration Draft")
  const description = isSubmitted
    ? t(
        "driver.onboarding.waiting_admin_desc",
        "Your application is waiting for admin verification."
      )
    : isRevision
      ? t(
          "driver.onboarding.revision_desc",
          "Review the admin note, update your data, then submit again."
        )
      : t(
          "driver.onboarding.registration_draft_desc",
          "Complete your data to join EcoBali as a driver."
        )
  const buttonLabel = isSubmitted
    ? t("driver.onboarding.waiting_verification", "Waiting Verification")
    : isRevision
      ? t("driver.onboarding.fix_registration", "Fix Registration")
      : t("driver.onboarding.continue_registration", "Continue Registration")

  return (
    <div className="driver-mobile-onboarding-home">
      <div className="driver-mobile-onboarding-workspace-header">
        <div className="driver-mobile-workspace-brand">
          <strong>{t("driver.workspace", "Driver Workspace")}</strong>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label="Logout"
          title="Logout"
          className="driver-mobile-workspace-logout"
        >
          <DashboardIcon name="logout" />
        </button>
      </div>

      {feedback?.message ? (
        <NoticeBanner
          message={feedback.message}
          tone={feedback.tone || "info"}
          onClose={onDismissFeedback}
        />
      ) : null}

      <section className="driver-mobile-onboarding-status-card">
        <p>{t("driver.onboarding.status_label", "Onboarding Status")}</p>
        <h1>{title}</h1>
        <span>{description}</span>
        <button type="button" onClick={onContinue} disabled={!canEdit}>
          {buttonLabel}
          {!isSubmitted ? <DashboardIcon name="arrowRight" className="w-5 h-5" /> : null}
        </button>
      </section>

      <MobileAdminReviewNote status={user?.status} note={user?.review_note} />

      <PendingCompetencyScheduleCard competency={competency} compact />

      <MobilePendingChecklist user={user} progress={progress} competency={competency} />
    </div>
  )
}

export function DriverProfileWorkspace({ workspace = "pending" }) {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const { t } = usePreferences()
  const isPendingWorkspace = workspace === "pending"
  const canEditPendingProfile =
    !isPendingWorkspace ||
    ![APPROVAL_STATUS.SUBMITTED].includes(user?.status) ||
    [APPROVAL_STATUS.SEND_BACK, APPROVAL_STATUS.REJECTED].includes(user?.status)
  const [editMode, setEditMode] = useState(
    () => isPendingWorkspace && (user?.status || APPROVAL_STATUS.DRAFT) === APPROVAL_STATUS.DRAFT
  )
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [touched, setTouched] = useState({})
  const [fileErrors, setFileErrors] = useState({})
  const [removedDocuments, setRemovedDocuments] = useState({})
  const [signedDocumentUrls, setSignedDocumentUrls] = useState({})
  const [confirmAction, setConfirmAction] = useState(null)
  const [approvedTransition, setApprovedTransition] = useState(false)
  const [verificationDialogOpen, setVerificationDialogOpen] = useState(
    isPendingWorkspace && user?.status === APPROVAL_STATUS.SUBMITTED
  )
  const [form, setForm] = useState(createInitialForm(user))
  const [files, setFiles] = useState(createEmptyFiles())
  const [mobileOnboardingStep, setMobileOnboardingStep] = useState(1)

  const role = getEffectiveRole(user)
  const roleLabel = getRoleLabel(role)
  const siteLabel = formatSiteLabel(user?.site)
  const isDriver = role === "driver"
  // Date of birth cannot be in the future; open the calendar on a realistic
  // birth-era month instead of the current month.
  const dobMaxDate = getTodayInJakartaDate()
  const dobDefaultView = getDefaultBirthdateView()
  const isDriverOnboardingWorkspace = isPendingWorkspace && workspace === "pending"
  const { competency } = useDriverCompetency({
    enabled: Boolean(user?.id) && isDriver && isDriverOnboardingWorkspace,
  })
  const isDriverOutOfScope = isDriver && !canAccessEcoBaliRouteModule(user)
  const documents = useMemo(() => getPendingDocumentDefinitions(role), [role])
  const roleLabelLower = roleLabel.toLowerCase()
  const roleStatusLabel = toSentenceCase(roleLabel)
  const hasProfilePhotoDocument = documents.some((item) => item.column === "photo_url")
  const showProfilePhotoSection = isDriver && hasProfilePhotoDocument
  const documentsSectionTitle = role === "procurement_staff" ? "Employment Verification" : "Documents"
  const documentsSectionDescription = role === "procurement_staff"
    ? "Upload your employee ID card or assignment letter in JPG, PNG, or PDF format."
    : "Upload the required onboarding documents in JPG, PNG, or PDF format."
  const verificationSectionDescription = role === "procurement_staff"
    ? "Upload status for the required employee verification document."
    : "Upload status for the required onboarding documents."
  const overviewTitle = role === "procurement_staff" ? "Account Verification" : "Driver Photo"
  const overviewHelper = role === "procurement_staff"
    ? "Confirm your procurement identity details and upload the required employee verification document for admin review."
    : "Upload a clear driver photo so the admin team can verify the account identity more easily."
  const statusFieldLabel = role === "procurement_staff" ? "Employee Verification" : "Driver ID"
  const statusFieldValue = role === "procurement_staff"
    ? (user?.employee_card_url ? "Document uploaded" : "Waiting for document upload")
    : readDriverCode(user)
  const showStatusField = role === "procurement_staff" || canShowDriverCode(user, isPendingWorkspace)
  const profilePhotoDocument = useMemo(
    () =>
      documents.find((item) => item.key === "photoFile") || {
        key: "photoFile",
        column: "photo_url",
        label: "Photo",
        kind: "image",
      },
    [documents]
  )
  const cityRegencyOptions = useMemo(() => getBaliCityRegencyOptions(), [])
  const districtOptions = useMemo(
    () => getBaliDistrictOptions(form.address_city_regency),
    [form.address_city_regency]
  )

  useEffect(() => {
    if (editMode) {
      return
    }

    setForm(createInitialForm(user))
    setTouched({})
    setFileErrors({})
    setRemovedDocuments({})
    setFiles(createEmptyFiles())
  }, [editMode, user])

  useEffect(() => {
    if (editMode && isDriver) {
      setMobileOnboardingStep(1)
    }
  }, [editMode, isDriver])

  useEffect(() => {
    if (isPendingWorkspace && !canEditPendingProfile && editMode) {
      setEditMode(false)
    }
  }, [canEditPendingProfile, editMode, isPendingWorkspace])

  useEffect(() => {
    if (!isPendingWorkspace || user?.status !== APPROVAL_STATUS.APPROVED || approvedTransition) {
      return
    }

    setApprovedTransition(true)
    const timeoutId = window.setTimeout(() => {
      navigate(getApprovedRoute(user), { replace: true })
    }, 1400)

    return () => window.clearTimeout(timeoutId)
  }, [approvedTransition, isPendingWorkspace, navigate, user])

  // Realtime push replaces polling: the pending driver is notified the moment
  // their own profile row changes (approval), with a safety-net fallback inside
  // the hook. See useApprovalStatusWatch.
  useApprovalStatusWatch({
    userId: user?.id,
    enabled:
      isPendingWorkspace &&
      Boolean(user?.id) &&
      !approvedTransition &&
      !editMode &&
      user?.status !== APPROVAL_STATUS.APPROVED,
    onProfileChange: refreshUser,
  })

  useEffect(() => {
    if (isPendingWorkspace && user?.status === APPROVAL_STATUS.SUBMITTED) {
      setVerificationDialogOpen(true)
    }
  }, [isPendingWorkspace, user?.status])

  useEffect(() => {
    let active = true
    const documentPaths = [
      user?.photo_url,
      ...documents.map((document) => user?.[document.column]),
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
  }, [documents, user])

  const localProfileSnapshot = useMemo(() => {
    const localDocuments = Object.fromEntries(
      documents.map((document) => {
        if (removedDocuments[document.column]) {
          return [document.column, null]
        }

        return [
          document.column,
          files[document.key] ? files[document.key].name : user?.[document.column] || null,
        ]
      })
    )

    return {
      ...user,
      ...form,
      address: buildDriverAddress(form),
      ...localDocuments,
    }
  }, [documents, files, form, removedDocuments, user])

  const progress = useMemo(
    () => getPendingProgress(localProfileSnapshot),
    [localProfileSnapshot]
  )
  const fullAddress = buildDriverAddress(form)
  const heroPhotoUrl = removedDocuments.photo_url
    ? ""
    : files.photoFile
      ? URL.createObjectURL(files.photoFile)
      : signedDocumentUrls[user?.photo_url] || ""

  const fieldErrors = {
    full_name: validateFullName(
      form.full_name,
      t
    ),
    username: validateRequired(
      form.username,
      t("validation.username_required", "Username is required.")
    ),
    phone: validatePhoneNumber(form.phone, t),
    date_of_birth: isDriver
      ? validateRequired(
          form.date_of_birth,
          t("driver.onboarding.validation.date_of_birth_required", "Date of birth is required.")
        ) ||
        (isFutureIsoDate(form.date_of_birth)
          ? t(
              "driver.onboarding.validation.date_of_birth_future",
              "Date of birth cannot be in the future."
            )
          : "")
      : "",
    address_province: isDriver
      ? validateRequired(
          form.address_province,
          t("driver.onboarding.validation.province_required", "Province is required.")
        )
      : "",
    address_city_regency: isDriver
      ? validateRequired(
          form.address_city_regency,
          t("driver.onboarding.validation.city_required", "City / regency is required.")
        )
      : "",
    address_district: isDriver
      ? validateRequired(
          form.address_district,
          t("driver.onboarding.validation.district_required", "District is required.")
        )
      : "",
    address_detail: isDriver
      ? validateRequired(
          form.address_detail,
          t("driver.onboarding.validation.address_required", "Full address is required.")
        )
      : "",
    emergency_contact_name: isDriver
      ? validateRequired(
          form.emergency_contact_name,
          t(
            "driver.onboarding.validation.emergency_name_required",
            "Emergency contact name is required."
          )
        )
      : "",
    emergency_contact_phone: isDriver
      ? validatePhoneNumber(form.emergency_contact_phone, t)
      : "",
    // Plate + vehicle specs belong to the fleet vehicle record (admin-managed),
    // not the driver — no longer collected in onboarding.
    plate: "",
    vehicle_type: "",
    fuel_type: "",
    capacity_bag: "",
    fuel_efficiency_kmpl: "",
  }
  const draftFieldErrors = {
    full_name: validateFullName(
      form.full_name,
      t
    ),
    username: validateRequired(
      form.username,
      t("validation.username_required", "Username is required.")
    ),
    phone: validatePhoneNumber(form.phone, t),
    emergency_contact_phone: form.emergency_contact_phone
      ? validatePhoneNumber(form.emergency_contact_phone, t)
      : "",
    plate: "",
  }

  const requiredFieldKeys = getPendingRequiredFields(role)
  const hasFieldErrors = requiredFieldKeys.some((key) => fieldErrors[key])
  const missingRequiredDocument = documents.find(
    (document) =>
      document.required &&
      !files[document.key] &&
      !localProfileSnapshot?.[document.column]
  )

  function getMissingRequirements() {
    const missingFields = requiredFieldKeys
      .filter((key) => fieldErrors[key])
      .map((key) => translateFieldLabel(t, key))

    const missingDocuments = documents
      .filter(
        (document) =>
          document.required &&
          !files[document.key] &&
          !localProfileSnapshot?.[document.column]
      )
      .map((document) => translateDocumentLabel(t, document))

    return {
      missingFields,
      missingDocuments,
    }
  }
  const missingRequirements = getMissingRequirements()
  const pendingOnboardingSnapshot = useMemo(() => {
    const statusLabel = formatStatusLabel(progress.status, progress.siteBlocked)
    const nextRecommendedStep = progress.siteBlocked
      ? `Periksa scope site akun. Saat ini site ${siteLabel} belum masuk jalur route yang didukung.`
      : progress.status === APPROVAL_STATUS.SUBMITTED
        ? "Tunggu review admin di waiting approval. Profil pending biasanya terkunci saat status sudah submitted."
        : missingRequirements.missingFields.length || missingRequirements.missingDocuments.length
          ? "Lengkapi field dan dokumen wajib yang masih kosong, lalu submit for review saat semua persyaratan sudah siap."
          : editMode
            ? "Simpan perubahan lalu submit for review agar admin bisa memverifikasi akun ini."
            : canEditPendingProfile
              ? "Review ulang data profil dan dokumen, lalu buka edit mode bila masih ada yang perlu diperbaiki."
              : "Tunggu hasil review admin atau buka waiting approval untuk memantau status."

    return {
      pageTitle: "Pending Onboarding",
      visibleActions: [
        editMode ? "Save Profile" : "Reopen Edit",
        "Submit for Review",
        "Open Documents",
      ].filter(Boolean),
      summaryCards: [
        { label: "Status", value: statusLabel },
        { label: "Role", value: roleStatusLabel },
        { label: "Site", value: siteLabel },
        { label: "Missing fields", value: String(missingRequirements.missingFields.length) },
        { label: "Missing documents", value: String(missingRequirements.missingDocuments.length) },
      ],
      pageState: {
        status: editMode ? "editing_onboarding" : progress.status || "draft",
      },
      pageData: {
        editMode: editMode ? "yes" : "no",
        missingFields: missingRequirements.missingFields,
        missingDocuments: missingRequirements.missingDocuments,
        documentStatus: `${documents.filter((document) => localProfileSnapshot?.[document.column] || files[document.key]).length}/${documents.length}`,
        nextRecommendedStep,
      },
    }
  }, [
    canEditPendingProfile,
    documents,
    editMode,
    files,
    localProfileSnapshot,
    missingRequirements.missingDocuments,
    missingRequirements.missingFields,
    progress.siteBlocked,
    progress.status,
    roleStatusLabel,
    siteLabel,
  ])
  useRegisterPageSnapshot(isPendingWorkspace ? pendingOnboardingSnapshot : null)

  function handleChange(field, value) {
    const nextValue =
      field === "phone" || field === "emergency_contact_phone"
        ? sanitizePhoneNumber(value)
        : field === "full_name"
          ? sanitizeFullName(value)
        : field === "plate"
          ? normalizePlateNumber(value)
        : value

    setForm((current) => {
      const nextForm = {
        ...current,
        [field]: nextValue,
      }

      if (field === "address_city_regency") {
        nextForm.address_district = ""
      }

      if (field === "address_province" && value !== "Bali") {
        nextForm.address_city_regency = ""
        nextForm.address_district = ""
      }

      if (field === "vehicle_type") {
        const nextCapacityOptions = getCapacityOptionsByVehicleType(nextValue)
        if (!nextCapacityOptions.includes(String(current.capacity_bag || ""))) {
          nextForm.capacity_bag = nextCapacityOptions[0] || ""
        }

        const nextFuelEfficiencyOptions = getFuelEfficiencyOptions(nextValue, current.fuel_type)
        if (!nextFuelEfficiencyOptions.includes(String(current.fuel_efficiency_kmpl || ""))) {
          nextForm.fuel_efficiency_kmpl = nextFuelEfficiencyOptions[0] || ""
        }
      }

      if (field === "fuel_type") {
        const nextFuelEfficiencyOptions = getFuelEfficiencyOptions(current.vehicle_type, nextValue)
        if (!nextFuelEfficiencyOptions.includes(String(current.fuel_efficiency_kmpl || ""))) {
          nextForm.fuel_efficiency_kmpl = nextFuelEfficiencyOptions[0] || ""
        }
      }

      return nextForm
    })
    setTouched((current) => ({
      ...current,
      [field]: true,
    }))
  }

  function handleRemoveDocument(column, key) {
    setRemovedDocuments((current) => ({
      ...current,
      [column]: true,
    }))
    setFiles((current) => ({
      ...current,
      [key]: null,
    }))
  }

  function handleFileChange(document, file) {
    if (!document || !file) return

    const accept = document.kind === "image" ? DRIVER_IMAGE_ACCEPT : DRIVER_DOCUMENT_ACCEPT
    const validationError = validateDriverUploadFile(file, {
      label: translateDocumentLabel(t, document),
      accept,
      t,
    })

    setTouched((current) => ({
      ...current,
      [document.key]: true,
    }))

    if (validationError) {
      setFileErrors((current) => ({
        ...current,
        [document.key]: validationError,
      }))
      setFeedback({
        tone: "error",
        message: validationError,
      })
      return
    }

    setFileErrors((current) => ({
      ...current,
      [document.key]: "",
    }))
    setRemovedDocuments((current) => ({
      ...current,
      [document.column]: false,
    }))
    setFiles((current) => ({
      ...current,
      [document.key]: file,
    }))
  }

  function resetEditState({ close = true } = {}) {
    setForm(createInitialForm(user))
    setTouched({})
    setFileErrors({})
    setRemovedDocuments({})
    setFiles(createEmptyFiles())
    if (close) {
      setEditMode(false)
    }
  }

  function requestConfirm(action) {
    setConfirmAction(action)
  }

  async function handleConfirmAction() {
    const currentAction = confirmAction
    setConfirmAction(null)

    if (currentAction === "cancel") {
      resetEditState({ close: true })
      return
    }

    if (currentAction === "save") {
      await saveProfile()
      return
    }

    if (currentAction === "submit") {
      await saveProfile({ submitForReview: true })
    }
  }

  async function ensureUniqueUsername() {
    const trimmedUsername = form.username.trim()
    if (!trimmedUsername || trimmedUsername === user?.username) {
      return
    }

    const { data: isAvailable, error: availabilityError } = await supabase.rpc(
      "is_profile_username_available",
      {
        candidate_username: trimmedUsername,
        current_profile_id: user?.id || null,
      }
    )

    if (!availabilityError) {
      if (!isAvailable) {
        throw new Error(t("validation.username_taken", "Username is already registered."))
      }
      return
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", trimmedUsername)
      .neq("id", user?.id || "")
      .maybeSingle()

    if (error) {
      throw error
    }

    if (data?.id) {
      throw new Error(t("validation.username_taken", "Username is already registered."))
    }
  }

  async function uploadFile(file, folder) {
    // NOTE: Low-egress mode compresses image uploads more aggressively before upgrade.
    const preparedFile = await prepareFileForUpload(file)
    const safeUserId = String(user?.id || "anonymous").replace(/[^a-zA-Z0-9-]/g, "")
    const safeFolder = String(folder || "document").replace(/[^a-zA-Z0-9-]/g, "")
    const safeFileName = String(preparedFile.name || "document").replace(/[^a-zA-Z0-9._-]/g, "_")
    const filePath = `profiles/${safeUserId}/${safeFolder}/${Date.now()}_${safeFileName}`
    const { error } = await supabase.storage
      .from("documents")
      .upload(filePath, preparedFile, {
        cacheControl: "3600",
        contentType: preparedFile.type || undefined,
        upsert: false,
      })

    if (error) throw error
    return filePath
  }

  async function saveProfile({ submitForReview = false } = {}) {
    if (isDriverOutOfScope && submitForReview) {
      setFeedback({
        tone: "error",
        message: t(
          "driver.onboarding.error_site_scope",
          "Driver onboarding is currently limited to EcoBali. Your selected site is {site}.",
          { site: siteLabel }
        ),
      })
      return
    }

    const activeFieldErrors = submitForReview ? fieldErrors : draftFieldErrors
    const activeErrorKeys = Object.entries(activeFieldErrors)
      .filter(([, message]) => message)
      .map(([key]) => key)
    const hasActiveFieldErrors = activeErrorKeys.length > 0

    if (hasActiveFieldErrors || (submitForReview && missingRequiredDocument)) {
      const nextTouched = submitForReview
        ? Object.fromEntries([
            ...requiredFieldKeys.map((key) => [key, true]),
            ...documents.map((document) => [document.key, true]),
          ])
        : Object.fromEntries(activeErrorKeys.map((key) => [key, true]))

      if (submitForReview) {
        const { missingFields, missingDocuments } = missingRequirements
        const messageParts = []

        if (missingFields.length) {
          messageParts.push(
            t("driver.onboarding.required_fields_list", "Required fields: {fields}", {
              fields: missingFields.join(", "),
            })
          )
        }

        if (missingDocuments.length) {
          messageParts.push(
            t("driver.onboarding.required_documents_list", "Required documents: {documents}", {
              documents: missingDocuments.join(", "),
            })
          )
        }

        setTouched(nextTouched)
        setFeedback({
          tone: "error",
          message: messageParts.length
            ? t(
                "driver.onboarding.error_missing_requirements",
                "Please complete the missing onboarding requirements. {requirements}",
                { requirements: messageParts.join(" | ") }
              )
            : t("validation.form_invalid", "Please fix the highlighted fields first."),
        })
        return
      }

      const draftErrorLabels = activeErrorKeys.map((key) => translateFieldLabel(t, key))

      setTouched((current) => ({
        ...current,
        ...nextTouched,
      }))
      setFeedback({
        tone: "error",
        message: draftErrorLabels.length
          ? t(
              "driver.onboarding.error_draft_core_fields",
              "Draft cannot be saved yet. Please check these core fields: {fields}.",
              { fields: draftErrorLabels.join(", ") }
            )
          : t(
              "driver.onboarding.error_draft_fields",
              "Draft cannot be saved yet. Please check the fields you are filling in."
            ),
      })
      return
    }

    if (!user?.id) {
      setFeedback({
        tone: "error",
        message: t("driver.onboarding.error_session", "Profile session is not available."),
      })
      return
    }

    setSaving(true)
    setFeedback({ tone: "", message: "" })

    try {
      await ensureUniqueUsername()

      const documentEntries = await Promise.all(
        documents.map(async (document) => {
          if (files[document.key]) {
            const filePath = await uploadFile(files[document.key], document.folder)
            return [document.column, filePath]
          }

          if (removedDocuments[document.column]) {
            return [document.column, null]
          }

          return null
        })
      )

      const documentPayload = Object.fromEntries(
        documentEntries.filter(Boolean)
      )

      const uploadedSimPath = documentPayload.sim_url
      if (files.simFile && uploadedSimPath && canRunSimOcr(files.simFile)) {
        try {
          const ocrResult = await runSimOcr(files.simFile)
          await saveMySimOcr({
            ...ocrResult,
            document_url: uploadedSimPath,
          })
        } catch {
          // OCR is advisory. The SIM remains available for administrator manual
          // verification when a browser cannot process the image.
        }
      }

      const payload = {
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        phone: form.phone.trim(),
        ...documentPayload,
      }

      if (isDriver) {
        Object.assign(payload, {
          date_of_birth: form.date_of_birth || null,
          address_province: form.address_province || null,
          address_city_regency: form.address_city_regency || null,
          address_district: form.address_district || null,
          address_detail: form.address_detail.trim() || null,
          address: buildDriverAddress(form) || null,
          emergency_contact_name: form.emergency_contact_name.trim(),
          emergency_contact_phone: form.emergency_contact_phone.trim(),
          // Vehicle fields (plate/type/fuel/capacity/efficiency) are NOT written
          // from onboarding — they live on the fleet vehicle record (operations).
        })
      }

      if (isPendingWorkspace) {
        if (submitForReview) {
          payload.status = APPROVAL_STATUS.SUBMITTED
        }

        const { error } = await supabase.from("profiles").update(payload).eq("id", user.id)
        if (error) throw error
      } else {
        await updateDriverProfile(payload)
      }

      await refreshUser()
      resetEditState({ close: true })

      if (submitForReview && isPendingWorkspace) {
        navigate("/waiting-approval", {
          state: {
            showVerificationNotice: true,
          },
        })
        return
      }

      setFeedback({
        tone: "success",
        message: isPendingWorkspace
          ? t(
              "driver.onboarding.success_draft_saved",
              "Draft saved successfully. You can continue later."
            )
          : t("driver.onboarding.success_profile_saved", "Profile changes saved successfully."),
      })
    } catch (error) {
      const message = String(error?.message || "")
      const lowerMessage = message.toLowerCase()
      const knownErrorMessage = lowerMessage.includes("username is already registered")
        ? t("validation.username_taken", "Username is already registered.")
        : lowerMessage.includes("mime type image/webp")
          ? t(
              "driver.onboarding.error_webp_upload",
              "This WebP image could not be uploaded. Please try saving again or choose a JPG/PNG file."
            )
          : ""

      setFeedback({
        tone: "error",
        message: knownErrorMessage || t(
          "driver.onboarding.error_save_profile",
          "Failed to save profile changes."
        ),
      })
    } finally {
      setSaving(false)
    }
  }

  const openDocument = async (path) => {
    try {
      await openSignedDocument(path, { bucketName: "documents" })
    } catch {
      setFeedback({
        tone: "error",
        message: t("driver.onboarding.error_open_document", "Failed to open document."),
      })
    }
  }

  async function handleMobileLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  const actionButtons = (
    <>
      <button
        type="button"
        onClick={() => requestConfirm("cancel")}
        className="inline-flex h-11 items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-white/5"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => requestConfirm("save")}
        disabled={saving}
        className={`inline-flex h-11 items-center justify-center rounded-2xl border px-5 text-sm font-semibold transition ${
          saving
            ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-500"
            : "border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
        }`}
      >
        {saving ? "Saving..." : "Save"}
      </button>
      {isPendingWorkspace && user?.status !== APPROVAL_STATUS.SUBMITTED ? (
        <button
          type="button"
          onClick={() => requestConfirm("submit")}
          disabled={saving || isDriverOutOfScope}
          className={`rounded-2xl px-5 py-3 text-sm font-semibold transition ${
            saving || isDriverOutOfScope
              ? "cursor-not-allowed border border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-500"
              : "border border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
          }`}
        >
          Submit
        </button>
      ) : null}
    </>
  )

  if (approvedTransition) {
    return (
      <PendingWorkspaceLayout>
        <ApprovalRedirectScreen
          title={`${roleStatusLabel} access approved`}
          message={`Your profile has been verified. Redirecting you to the full ${roleLabelLower} workspace now.`}
        />
      </PendingWorkspaceLayout>
    )
  }

  if (editMode) {
    const confirmDialogConfig = {
      cancel: {
        title: t("driver.onboarding.confirm_cancel_title", "Cancel profile editing?"),
        message: t("driver.onboarding.confirm_cancel_msg", "Unsaved changes in this onboarding form will be discarded."),
        confirmLabel: t("driver.onboarding.confirm_cancel_btn", "Yes, cancel"),
        tone: "slate",
      },
      save: {
        title: t("driver.onboarding.confirm_save_title", "Save profile changes?"),
        message: t("driver.onboarding.confirm_save_msg", "Your current onboarding edits will be saved as draft."),
        confirmLabel: t("driver.onboarding.confirm_save_btn", "Save changes"),
        tone: "teal",
      },
      submit: {
        title: t("driver.onboarding.confirm_submit_title", "Submit for review?"),
        message: t("driver.onboarding.confirm_submit_msg", "This will send the current onboarding data and uploaded documents to admin review."),
        confirmLabel: t("driver.onboarding.confirm_submit_btn", "Submit now"),
        tone: "teal",
      },
    }[confirmAction || "save"]

    const mobileStepMeta = {
      1: {
        title: t("driver.onboarding.step_personal", "Personal Info"),
        subtitle: t("driver.onboarding.step_personal_sub", "Upload your photo and basic identity."),
      },
      2: {
        title: t("driver.onboarding.step_address", "Address Details"),
        subtitle: t("driver.onboarding.step_address_sub", "Where are you located?"),
      },
      3: {
        title: t("driver.onboarding.step_documents", "Required Documents"),
        subtitle: t("driver.onboarding.step_documents_sub", "Please upload clear photos. Max 5MB per file."),
      },
    }[mobileOnboardingStep]

    const mobileRequiredDocuments = documents.filter((document) => document.column !== "photo_url")
    const mobileSaveHint = isPendingWorkspace
      ? t("driver.onboarding.save_hint_pending", "Progress bisa disimpan sebagai draft kapan saja sebelum submit.")
      : t("driver.onboarding.save_hint_edit", "Perubahan di langkah ini bisa langsung disimpan kapan saja.")
    const showMobileSaveAction = mobileOnboardingStep < 3 || isPendingWorkspace

    const handleMobileStepBack = () => {
      if (mobileOnboardingStep > 1) {
        setMobileOnboardingStep((current) => Math.max(1, current - 1))
        return
      }
      requestConfirm("cancel")
    }

    const mobileOnboardingEdit = isDriver ? (
      <div className="driver-mobile-onboarding">
        <MobileOnboardingHeader
          step={mobileOnboardingStep}
          onBack={handleMobileStepBack}
          onLogout={handleMobileLogout}
        />
        <div className="driver-mobile-onboarding-body">
          <MobileOnboardingProgress step={mobileOnboardingStep} />

          {feedback.message ? (
            <NoticeBanner
              message={feedback.message}
              tone={feedback.tone || "info"}
              onClose={() => setFeedback({ tone: "", message: "" })}
            />
          ) : null}

          <section key={mobileOnboardingStep} className="driver-mobile-onboarding-step">
            <div className="driver-mobile-onboarding-step-intro">
              <span className="driver-mobile-onboarding-step-kicker">{t("driver.onboarding.step_kicker", "Profile Setup")}</span>
              <h1>{mobileStepMeta.title}</h1>
              <p>{mobileStepMeta.subtitle}</p>
              <div className="driver-mobile-onboarding-step-hint">
                <DashboardIcon name="shield" />
                <span>{mobileSaveHint}</span>
              </div>
            </div>

            {mobileOnboardingStep === 1 ? (
              <>
                {showProfilePhotoSection ? (
                  <div className="driver-mobile-onboarding-photo">
                    <div>
                      {heroPhotoUrl ? (
                        <img src={heroPhotoUrl} alt={form.full_name || roleLabel} />
                      ) : (
                        <DashboardIcon name="user" />
                      )}
                    </div>
                    <label htmlFor="pending-mobile-profile-photo-input" aria-label="Upload driver photo">
                      <DashboardIcon name="camera" />
                    </label>
                    <input
                      id="pending-mobile-profile-photo-input"
                      type="file"
                      accept={DRIVER_IMAGE_ACCEPT}
                      className="hidden"
                      onChange={(event) =>
                        handleFileChange(
                          profilePhotoDocument,
                          event.target.files?.[0] || null
                        )
                      }
                    />
                  </div>
                ) : null}

                <div className="driver-mobile-onboarding-fields">
                  <FieldBlock label={t("common.full_name", "Full Name")} required>
                    <Input
                      placeholder={t("common.full_name", "Full Name")}
                      value={form.full_name}
                      onChange={(event) => handleChange("full_name", event.target.value)}
                      onBlur={() => setTouched((current) => ({ ...current, full_name: true }))}
                      error={touched.full_name ? fieldErrors.full_name : ""}
                    />
                  </FieldBlock>

                  <FieldBlock label={t("common.username", "Username")} required>
                    <Input
                      placeholder={t("common.username", "Username")}
                      value={form.username}
                      onChange={(event) => handleChange("username", event.target.value)}
                      onBlur={() => setTouched((current) => ({ ...current, username: true }))}
                      error={touched.username ? fieldErrors.username : ""}
                    />
                  </FieldBlock>

                  <FieldBlock label={t("common.phone_number", "Phone Number")} required>
                    <Input
                      placeholder={t("common.phone_number", "Phone Number")}
                      value={form.phone}
                      onChange={(event) => handleChange("phone", event.target.value)}
                      onBlur={() => setTouched((current) => ({ ...current, phone: true }))}
                      inputMode="numeric"
                      maxLength={15}
                      error={touched.phone ? fieldErrors.phone : ""}
                    />
                  </FieldBlock>

                  <FieldBlock label={t("common.email", "Email")}>
                    <Input value={user?.email || ""} readOnly />
                  </FieldBlock>

                  {showStatusField ? (
                    <FieldBlock label={statusFieldLabel}>
                      <Input value={statusFieldValue} readOnly />
                    </FieldBlock>
                  ) : null}

                  <FieldBlock label={t("driver.onboarding.date_of_birth", "Date of Birth")} required>
                    <DatePicker
                      value={form.date_of_birth}
                      onChange={(event) => handleChange("date_of_birth", event.target.value)}
                      error={touched.date_of_birth ? fieldErrors.date_of_birth : ""}
                      containerClassName="driver-mobile-onboarding-datepicker"
                      placeholder="dd/mm/yyyy"
                      maxDate={dobMaxDate}
                      defaultViewDate={dobDefaultView}
                    />
                  </FieldBlock>
                </div>
              </>
            ) : null}

            {mobileOnboardingStep === 2 ? (
              <div className="driver-mobile-onboarding-fields">
                <FieldBlock label={t("driver.onboarding.province", "Province")} required>
                  <Select
                    containerClassName="driver-mobile-onboarding-select"
                    value={form.address_province}
                    onChange={(event) => handleChange("address_province", event.target.value)}
                    error={touched.address_province ? fieldErrors.address_province : ""}
                  >
                    <option value="">Select province</option>
                    <option value="Bali">Bali</option>
                  </Select>
                </FieldBlock>

                <FieldBlock label={t("driver.onboarding.city_regency", "City / Regency")} required>
                  <Select
                    containerClassName="driver-mobile-onboarding-select"
                    value={form.address_city_regency}
                    onChange={(event) => handleChange("address_city_regency", event.target.value)}
                    error={touched.address_city_regency ? fieldErrors.address_city_regency : ""}
                    disabled={form.address_province !== "Bali"}
                  >
                    <option value="">Select city...</option>
                    {cityRegencyOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </FieldBlock>

                <FieldBlock label={t("driver.onboarding.district", "District")} required>
                  <Select
                    containerClassName="driver-mobile-onboarding-select"
                    value={form.address_district}
                    onChange={(event) => handleChange("address_district", event.target.value)}
                    error={touched.address_district ? fieldErrors.address_district : ""}
                    disabled={!form.address_city_regency}
                  >
                    <option value="">Select district...</option>
                    {districtOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </FieldBlock>

                <FieldBlock label={t("driver.onboarding.full_address", "Full Street Address")} required>
                  <textarea
                    value={form.address_detail}
                    onChange={(event) => handleChange("address_detail", event.target.value)}
                    onBlur={() => setTouched((current) => ({ ...current, address_detail: true }))}
                    rows={4}
                    placeholder="Street name, house number, details..."
                  />
                  {touched.address_detail && fieldErrors.address_detail ? (
                    <p className="mt-2 text-sm text-rose-600">{fieldErrors.address_detail}</p>
                  ) : null}
                </FieldBlock>

                <div className="driver-mobile-onboarding-subtitle">Emergency Contact</div>

                <FieldBlock label={t("driver.onboarding.emergency_contact_name", "Contact Name")} required>
                  <Input
                    placeholder="E.g., Wife, Brother"
                    value={form.emergency_contact_name}
                    onChange={(event) =>
                      handleChange("emergency_contact_name", event.target.value)
                    }
                    onBlur={() =>
                      setTouched((current) => ({ ...current, emergency_contact_name: true }))
                    }
                    error={
                      touched.emergency_contact_name
                        ? fieldErrors.emergency_contact_name
                        : ""
                    }
                  />
                </FieldBlock>

                <FieldBlock label={t("driver.onboarding.emergency_contact_phone", "Contact Phone")} required>
                  <Input
                    placeholder="08..."
                    value={form.emergency_contact_phone}
                    onChange={(event) =>
                      handleChange("emergency_contact_phone", event.target.value)
                    }
                    onBlur={() =>
                      setTouched((current) => ({ ...current, emergency_contact_phone: true }))
                    }
                    inputMode="numeric"
                    maxLength={15}
                    error={
                      touched.emergency_contact_phone
                        ? fieldErrors.emergency_contact_phone
                        : ""
                    }
                  />
                </FieldBlock>
              </div>
            ) : null}

            {mobileOnboardingStep === 3 ? (
              <div className="driver-mobile-onboarding-uploads">
                {mobileRequiredDocuments.map((document) => {
                  const previewUrl = removedDocuments[document.column]
                    ? ""
                    : signedDocumentUrls[user?.[document.column]] || ""
                  const accept = document.kind === "image" ? DRIVER_IMAGE_ACCEPT : DRIVER_DOCUMENT_ACCEPT

                  return (
                    <UploadBox
                      key={document.column}
                      label={document.label}
                      required={document.required}
                      requirementLabel={document.required ? "Required" : "Optional"}
                      file={files[document.key]}
                      previewUrl={previewUrl}
                      accept={accept}
                      helperText={document.kind === "image" ? "JPG, PNG, WebP" : "JPG, PNG, PDF"}
                      actionLabel={t("driver.onboarding.change", "Change")}
                      emptyActionLabel={`Tap to upload ${document.label}`}
                      statusLabel={files[document.key] || previewUrl ? "Uploaded" : ""}
                      error={
                        fileErrors[document.key]
                        || (document.required &&
                          touched[document.key] &&
                          !files[document.key] &&
                          !localProfileSnapshot?.[document.column]
                          ? `${document.label} is required.`
                          : "")
                      }
                      onOpen={
                        user?.[document.column]
                          ? () => openDocument(user[document.column])
                          : null
                      }
                      onChange={(file) => handleFileChange(document, file)}
                    />
                  )
                })}
              </div>
            ) : null}
          </section>
        </div>

        <div className="driver-mobile-onboarding-footer">
          {showMobileSaveAction ? (
            <button
              type="button"
              onClick={() => requestConfirm("save")}
              disabled={saving}
              className="driver-mobile-onboarding-footer-utility"
            >
              {saving ? t("driver.onboarding.saving", "Saving...") : isPendingWorkspace ? t("driver.onboarding.save_draft", "Save Draft") : t("driver.onboarding.save_changes", "Save Changes")}
            </button>
          ) : null}

          <div className="driver-mobile-onboarding-footer-main">
            <button
              type="button"
              onClick={handleMobileStepBack}
              className="driver-mobile-onboarding-footer-secondary"
            >
              {mobileOnboardingStep === 1 ? t("common.cancel", "Cancel") : t("common.back", "Back")}
            </button>
            {mobileOnboardingStep < 3 ? (
              <button
                type="button"
                onClick={() => setMobileOnboardingStep((current) => Math.min(3, current + 1))}
                className="driver-mobile-onboarding-footer-primary"
              >
                {t("driver.onboarding.next_step_btn", "Next Step")}
              </button>
            ) : !isPendingWorkspace ? (
              <button
                type="button"
                onClick={() => requestConfirm("save")}
                disabled={saving}
                className="driver-mobile-onboarding-footer-primary"
              >
                {saving ? t("driver.onboarding.saving", "Saving...") : t("driver.onboarding.save_changes", "Save Changes")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => requestConfirm("submit")}
                disabled={saving || isDriverOutOfScope}
                className="driver-mobile-onboarding-footer-primary"
              >
                {saving
                  ? t("driver.onboarding.submitting", "Submitting...")
                  : t("driver.onboarding.submit_application", "Submit Application")}
              </button>
            )}
          </div>
        </div>
      </div>
    ) : null

    const editContent = (
      <>
      {mobileOnboardingEdit}
      <div className={`space-y-6 ${!isPendingWorkspace && isDriver ? "driver-mobile-profile-edit" : ""} ${isDriver ? "driver-profile-edit-desktop-content" : ""} ${isDriverOnboardingWorkspace ? "driver-pending-desktop-edit" : ""}`}>
        {!isPendingWorkspace ? (
          <div className="flex flex-wrap justify-end gap-2 rounded-[28px] bg-slate-100/92 px-3 py-3 shadow-sm backdrop-blur-md">
            {actionButtons}
          </div>
        ) : null}

          <NoticeBanner
            message={feedback.message}
            tone={feedback.tone || "info"}
            onClose={() => setFeedback({ tone: "", message: "" })}
          />

          {LOW_EGRESS_MODE_ENABLED ? (
            <NoticeBanner message={LOW_EGRESS_NOTICE} tone="info" />
          ) : null}

          {isDriverOutOfScope ? (
            <section className="rounded-[32px] border border-amber-200 bg-amber-50 p-6 shadow-sm ring-1 ring-amber-100 dark:border-amber-300/70 dark:bg-transparent dark:ring-amber-300/30">
              <div className="flex items-start gap-4">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <DashboardIcon name="alert" className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-lg font-semibold text-amber-900">EcoBali scope only</p>
                  <p className="mt-2 text-sm leading-6 text-amber-800">
                    This driver account belongs to {siteLabel}. In the current project version,
                    driver activation and route operations are still limited to EcoBali, so this
                    {isPendingWorkspace
                      ? " account cannot be submitted into operational approval yet."
                      : " account can stay active, but route execution remains restricted in the current scope."}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <section className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none lg:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-full border-4 border-slate-100 bg-slate-100 shadow-sm">
                  {showProfilePhotoSection && heroPhotoUrl ? (
                    <img
                      src={heroPhotoUrl}
                      alt={form.full_name || roleLabel}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl font-semibold text-slate-400">
                      {(form.full_name || roleLabel).slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute bottom-2 right-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-teal-500 text-white shadow-lg">
                    <DashboardIcon name="camera" className="h-4 w-4" />
                  </span>
                </div>

                <div>
                  <p className="text-2xl font-semibold text-slate-900 dark:text-white">{overviewTitle}</p>
                  <p className="mt-2 text-sm text-slate-400">
                    {showProfilePhotoSection ? "JPG, PNG, WebP" : `${roleLabel} onboarding`}
                  </p>

                  {showProfilePhotoSection ? (
                    <>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <label
                          htmlFor="pending-profile-photo-input"
                          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-100"
                        >
                          <DashboardIcon name="upload" className="h-4 w-4" />
                          {heroPhotoUrl ? "Change Photo" : "Upload Photo"}
                        </label>
                        {heroPhotoUrl ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveDocument("photo_url", "photoFile")}
                            className="inline-flex items-center gap-2 rounded-2xl px-2 py-3 text-sm font-semibold text-rose-500 transition hover:text-rose-600"
                          >
                            <DashboardIcon name="trash" className="h-4 w-4" />
                            Remove
                          </button>
                        ) : null}
                      </div>

                      {fileErrors.photoFile ? (
                        <p className="mt-3 text-sm text-rose-600">{fileErrors.photoFile}</p>
                      ) : null}

                      <input
                        id="pending-profile-photo-input"
                        type="file"
                        accept={DRIVER_IMAGE_ACCEPT}
                        className="hidden"
                        onChange={(event) =>
                          handleFileChange(
                            profilePhotoDocument,
                            event.target.files?.[0] || null
                          )
                        }
                      />
                    </>
                  ) : (
                    <p className="mt-4 max-w-xl text-sm leading-6 text-slate-500">
                      Complete the core account information below, then upload the required supporting document before submitting for review.
                    </p>
                  )}
                </div>
              </div>

              <div className="max-w-sm rounded-[28px] border border-sky-100 bg-sky-50 px-5 py-4 text-sm leading-6 text-sky-800">
                <div className="flex gap-3">
                  <DashboardIcon name="info" className="mt-0.5 h-5 w-5 shrink-0" />
                  <p>{overviewHelper}</p>
                </div>
              </div>
            </div>
          </section>

          <SectionCard
            icon="user"
            title="Personal Information"
            description="Core identity and contact data for onboarding."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FieldBlock label={t("common.full_name", "Full Name")} required>
                <Input
                  placeholder={t("common.full_name", "Full Name")}
                  value={form.full_name}
                  onChange={(event) => handleChange("full_name", event.target.value)}
                  onBlur={() => setTouched((current) => ({ ...current, full_name: true }))}
                  error={touched.full_name ? fieldErrors.full_name : ""}
                />
              </FieldBlock>

              <FieldBlock label={t("common.username", "Username")} required>
                <Input
                  placeholder={t("common.username", "Username")}
                  value={form.username}
                  onChange={(event) => handleChange("username", event.target.value)}
                  onBlur={() => setTouched((current) => ({ ...current, username: true }))}
                  error={touched.username ? fieldErrors.username : ""}
                />
              </FieldBlock>

              <FieldBlock label={t("common.phone_number", "Phone Number")} required>
                <Input
                  placeholder={t("common.phone_number", "Phone Number")}
                  value={form.phone}
                  onChange={(event) => handleChange("phone", event.target.value)}
                  onBlur={() => setTouched((current) => ({ ...current, phone: true }))}
                  inputMode="numeric"
                  maxLength={15}
                  error={touched.phone ? fieldErrors.phone : ""}
                />
              </FieldBlock>

              <FieldBlock label={t("common.email", "Email")}>
                <Input
                  value={user?.email || ""}
                  readOnly
                  className="bg-slate-50 text-slate-400"
                />
              </FieldBlock>

              {showStatusField ? (
                <FieldBlock label={statusFieldLabel}>
                  <Input
                    value={statusFieldValue}
                    readOnly
                    className="bg-slate-50 text-slate-400"
                  />
                </FieldBlock>
              ) : null}

              {isDriver ? (
                <>
                  <FieldBlock label={t("driver.onboarding.date_of_birth", "Date of Birth")} required>
                    <DatePicker
                      value={form.date_of_birth}
                      onChange={(event) => handleChange("date_of_birth", event.target.value)}
                      error={touched.date_of_birth ? fieldErrors.date_of_birth : ""}
                      className="rounded-2xl px-4 py-3"
                      placeholder="dd/mm/yyyy"
                      maxDate={dobMaxDate}
                      defaultViewDate={dobDefaultView}
                    />
                  </FieldBlock>

                  <FieldBlock label={t("driver.onboarding.province", "Province")} required>
                    <Select
                      value={form.address_province}
                      onChange={(event) => handleChange("address_province", event.target.value)}
                      error={touched.address_province ? fieldErrors.address_province : ""}
                    >
                      <option value="">Select province</option>
                      <option value="Bali">Bali</option>
                    </Select>
                  </FieldBlock>

                  <FieldBlock label={t("driver.onboarding.city_regency", "City / Regency")} required>
                    <Select
                      value={form.address_city_regency}
                      onChange={(event) => handleChange("address_city_regency", event.target.value)}
                      error={touched.address_city_regency ? fieldErrors.address_city_regency : ""}
                      disabled={form.address_province !== "Bali"}
                    >
                      <option value="">Select city / regency</option>
                      {cityRegencyOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                  </FieldBlock>

                  <FieldBlock label={t("driver.onboarding.district", "District")} required>
                    <Select
                      value={form.address_district}
                      onChange={(event) => handleChange("address_district", event.target.value)}
                      error={touched.address_district ? fieldErrors.address_district : ""}
                      disabled={!form.address_city_regency}
                    >
                      <option value="">Select district</option>
                      {districtOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                  </FieldBlock>

                  <div className="md:col-span-2">
                    <FieldBlock label={t("driver.onboarding.full_address", "Full Address")} required>
                      <textarea
                        value={form.address_detail}
                        onChange={(event) => handleChange("address_detail", event.target.value)}
                        onBlur={() => setTouched((current) => ({ ...current, address_detail: true }))}
                        rows={4}
                        placeholder="Street name, house number, banjar, or additional directions"
                        className={`w-full rounded-2xl border px-4 py-3 text-sm text-slate-700 outline-none transition ${
                          touched.address_detail && fieldErrors.address_detail
                            ? "border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                            : "border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                        }`}
                      />
                      {touched.address_detail && fieldErrors.address_detail ? (
                        <p className="mt-2 text-sm text-rose-600">{fieldErrors.address_detail}</p>
                      ) : (
                        <p className="mt-2 text-sm text-slate-500">
                          This field is for road details. Area selection above keeps the data structured.
                        </p>
                      )}
                    </FieldBlock>
                  </div>

                  <FieldBlock label={t("driver.onboarding.emergency_contact_name", "Emergency Contact Name")} required>
                    <Input
                      placeholder={t("driver.onboarding.emergency_contact_name", "Emergency Contact Name")}
                      value={form.emergency_contact_name}
                      onChange={(event) =>
                        handleChange("emergency_contact_name", event.target.value)
                      }
                      onBlur={() =>
                        setTouched((current) => ({ ...current, emergency_contact_name: true }))
                      }
                      error={
                        touched.emergency_contact_name
                          ? fieldErrors.emergency_contact_name
                          : ""
                      }
                    />
                  </FieldBlock>

                  <FieldBlock label={t("driver.onboarding.emergency_contact_phone", "Emergency Contact Phone")} required>
                    <Input
                      placeholder={t("driver.onboarding.emergency_contact_phone", "Emergency Contact Phone")}
                      value={form.emergency_contact_phone}
                      onChange={(event) =>
                        handleChange("emergency_contact_phone", event.target.value)
                      }
                      onBlur={() =>
                        setTouched((current) => ({ ...current, emergency_contact_phone: true }))
                      }
                      inputMode="numeric"
                      maxLength={15}
                      error={
                        touched.emergency_contact_phone
                          ? fieldErrors.emergency_contact_phone
                          : ""
                      }
                    />
                  </FieldBlock>
                </>
              ) : null}
            </div>
          </SectionCard>

          <SectionCard
            icon="file"
            title={documentsSectionTitle}
            description={documentsSectionDescription}
          >
            <div className={`grid gap-4 ${isDriver ? "md:grid-cols-2 xl:grid-cols-5" : "md:grid-cols-2"}`}>
              {documents.map((document) => {
                const previewUrl = removedDocuments[document.column]
                  ? ""
                  : signedDocumentUrls[user?.[document.column]] || ""
                const accept = document.kind === "image" ? DRIVER_IMAGE_ACCEPT : DRIVER_DOCUMENT_ACCEPT

                return (
                  <UploadBox
                    key={document.column}
                    label={document.label}
                    required={document.required}
                    requirementLabel={document.required ? "Required" : "Optional"}
                    file={files[document.key]}
                    previewUrl={previewUrl}
                    accept={accept}
                    helperText={document.kind === "image" ? "JPG, PNG, WebP" : "JPG, PNG, PDF"}
                    actionLabel={t("driver.onboarding.change", "Change")}
                    emptyActionLabel={t("driver.onboarding.upload", "Upload")}
                    statusLabel={
                      files[document.key] || previewUrl
                        ? "Uploaded"
                        : ""
                    }
                    error={
                      fileErrors[document.key]
                      || (document.required &&
                        touched[document.key] &&
                        !files[document.key] &&
                        !localProfileSnapshot?.[document.column]
                        ? `${document.label} is required.`
                        : "")
                    }
                    onOpen={
                      user?.[document.column]
                        ? () => openDocument(user[document.column])
                        : null
                    }
                    onChange={(file) => handleFileChange(document, file)}
                  />
                )
              })}
            </div>
          </SectionCard>

      </div>
      </>
    )

    return (
      <>
        {isPendingWorkspace ? (
          <PendingWorkspaceLayout headerActions={actionButtons}>{editContent}</PendingWorkspaceLayout>
        ) : (
          editContent
        )}
        <ConfirmDialog
          open={Boolean(confirmAction)}
          title={confirmDialogConfig.title}
          message={confirmDialogConfig.message}
          confirmLabel={confirmDialogConfig.confirmLabel}
          cancelLabel="Back"
          onConfirm={handleConfirmAction}
          onClose={() => setConfirmAction(null)}
          loading={saving}
          tone={confirmDialogConfig.tone}
        />
      </>
    )
  }

  const viewContent = (
    <div className={`space-y-6 ${!isPendingWorkspace && isDriver ? "driver-mobile-profile-view" : ""}`}>
        {isDriverOnboardingWorkspace ? (
          <MobilePendingOnboardingHome
            user={user}
            progress={progress}
            competency={competency}
            canEdit={canEditPendingProfile}
            feedback={feedback}
            onDismissFeedback={() => setFeedback({ tone: "", message: "" })}
            onContinue={() => {
              if (canEditPendingProfile) {
                setMobileOnboardingStep(1)
                setEditMode(true)
              }
            }}
            onLogout={handleMobileLogout}
          />
        ) : null}

        {!isPendingWorkspace && isDriver ? (
          <MobileDriverProfileHome
            form={form}
            user={user}
            roleLabel={roleLabel}
            siteLabel={siteLabel}
            heroPhotoUrl={heroPhotoUrl}
            documents={documents}
            localProfileSnapshot={localProfileSnapshot}
            fullAddress={fullAddress}
            canEdit={canEditPendingProfile}
            onEdit={() => {
              if (canEditPendingProfile) {
                setEditMode(true)
              }
            }}
            onLogout={handleMobileLogout}
            openDocument={openDocument}
          />
        ) : null}

        <div className={`space-y-6 ${!isPendingWorkspace && isDriver ? "driver-profile-desktop-content" : isDriverOnboardingWorkspace ? "driver-pending-desktop-edit" : ""}`}>
          {isDriverOnboardingWorkspace ? (
            <PendingCompetencyScheduleCard competency={competency} />
          ) : null}
          <section className="overflow-hidden rounded-[32px] bg-[linear-gradient(135deg,#0f7b8a_0%,#0b5f73_100%)] px-6 py-7 text-white shadow-[0_22px_60px_rgba(15,118,135,0.24)] lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-full border-4 border-white/70 bg-white/10 shadow-xl">
                {heroPhotoUrl ? (
                  <img
                    src={heroPhotoUrl}
                    alt={form.full_name || roleLabel}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-3xl font-semibold text-white">
                    {(form.full_name || roleLabel).slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="absolute bottom-2 right-2 h-6 w-6 rounded-full border-4 border-white bg-emerald-400" />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-3xl font-semibold lg:text-4xl">
                    {form.full_name || roleLabel}
                  </h1>
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold capitalize ${statusBadgeClasses(
                      user?.status,
                      isDriverOutOfScope
                    )}`}
                  >
                    {formatStatusLabel(user?.status, isDriverOutOfScope)}
                  </span>
                </div>

                {isDriver && showStatusField ? (
                  <p className="mt-2 text-base text-white/85">
                    {t("driver.driver_id_label", "Driver ID")}: {readDriverCode(user)}
                  </p>
                ) : !isDriver ? (
                  <p className="mt-2 text-base text-white/85">
                    {t("driver.onboarding_account_label", "{role} onboarding account", { role: roleLabel })}
                  </p>
                ) : null}

                <div className="mt-5 space-y-2 text-white/85">
                  <div className="flex items-center gap-3">
                    <DashboardIcon name="phone" className="h-4 w-4" />
                    <span>{form.phone || "-"}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <DashboardIcon name="user" className="h-4 w-4" />
                    <span>{form.username || "-"}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <DashboardIcon name="mail" className="h-4 w-4" />
                    <span>{user?.email || "-"}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  if (canEditPendingProfile) {
                    setEditMode(true)
                  }
                }}
                disabled={!canEditPendingProfile}
                className={`inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm font-semibold transition ${
                  canEditPendingProfile
                    ? "border-white/20 bg-white/10 text-white hover:bg-white/18"
                    : "cursor-not-allowed border-white/12 bg-white/5 text-white/55"
                }`}
              >
                <DashboardIcon name="pencil" className="h-4 w-4" />
                {canEditPendingProfile ? "Edit Profile" : "Locked for Review"}
              </button>
            </div>
          </div>
        </section>

        <NoticeBanner
          message={feedback.message}
          tone={feedback.tone || "info"}
          onClose={() => setFeedback({ tone: "", message: "" })}
        />

        {isPendingWorkspace && user?.review_note ? (
          <NoticeBanner
            message={`Latest admin note: ${user.review_note}`}
            tone={
              user?.status === APPROVAL_STATUS.REJECTED
                ? "error"
                : user?.status === APPROVAL_STATUS.SEND_BACK
                  ? "info"
                  : "info"
            }
          />
        ) : null}

        {isDriverOutOfScope ? (
          <section className="rounded-[32px] border border-amber-200 bg-amber-50 p-6 shadow-sm ring-1 ring-amber-100">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <DashboardIcon name="alert" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold text-amber-900">EcoBali scope only</p>
                <p className="mt-2 text-sm leading-6 text-amber-800">
                  This driver account belongs to {siteLabel}. In the current project version,
                  driver activation and route operations are still limited to EcoBali, so this
                  {isPendingWorkspace
                    ? " account cannot be submitted into operational approval yet."
                    : " account can stay active, but route execution remains restricted in the current scope."}
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {isPendingWorkspace && user?.status === APPROVAL_STATUS.SUBMITTED ? (
          <section className="rounded-[32px] border border-sky-200 bg-sky-50 p-6 shadow-sm ring-1 ring-sky-100">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                <DashboardIcon name="shield" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold text-sky-950">Profile is locked during review</p>
                <p className="mt-2 text-sm leading-6 text-sky-900/80">
                  Your onboarding package has already been submitted to admin. Editing is paused to keep the reviewed data consistent. You can update it again if admin sends it back for revision.
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {isPendingWorkspace && user?.status === APPROVAL_STATUS.ON_HOLD ? (
          <section className="rounded-[32px] border border-violet-200 bg-violet-50 p-6 shadow-sm ring-1 ring-violet-100">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                <DashboardIcon name="info" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-lg font-semibold text-violet-950">Profile review is on hold</p>
                <p className="mt-2 text-sm leading-6 text-violet-900/80">
                  Admin has paused the review for now. Your latest review note above explains what is being followed up before the decision continues.
                </p>
              </div>
            </div>
          </section>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
          <SectionCard
            icon="user"
            title="Personal Information"
            description="Core identity and contact data for onboarding."
          >
            <DetailRow icon="user" label={t("common.full_name", "Full Name")} value={form.full_name} />
            <DetailRow icon="user" label={t("common.username", "Username")} value={form.username} />
            <DetailRow icon="phone" label={t("common.phone_number", "Phone Number")} value={form.phone} />
            <DetailRow icon="mail" label={t("common.email", "Email")} value={user?.email} />
            {isDriver ? (
              <>
                <DetailRow icon="calendar" label={t("driver.onboarding.date_of_birth", "Date of Birth")} value={formatDateLabel(form.date_of_birth)} />
                <DetailRow icon="pin" label="Address" value={fullAddress} />
                <DetailRow
                  icon="phone"
                  label="Emergency Contact"
                  value={
                    form.emergency_contact_name && form.emergency_contact_phone
                      ? `${form.emergency_contact_name} • ${form.emergency_contact_phone}`
                      : "-"
                  }
                />
              </>
            ) : (
              <DetailRow icon="shield" label="Department" value={siteLabel} />
            )}
            <DetailRow icon="calendar" label="Join Date" value={formatDateLabel(user?.created_at)} />
            {isDriver ? <DetailRow icon="shield" label="Site" value={siteLabel} /> : null}
          </SectionCard>

          {(
            <SectionCard
              icon="shield"
              title="Account Status"
              description="Current onboarding identity verification status."
            >
              {showStatusField ? (
                <DetailRow icon="shield" label={statusFieldLabel} value={statusFieldValue} />
              ) : null}
              <DetailRow icon="clipboard" label="Review Status" value={formatStatusLabel(user?.status, false)} />
              <DetailRow icon="info" label="Required Document" value={documents[0]?.label || "-"} />
            </SectionCard>
          )}
        </div>

        <SectionCard
          icon="shield"
          title="Verification Status"
          description={verificationSectionDescription}
        >
          <div className="mb-6 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            {progress.completedDocumentCount}/{progress.totalDocumentCount} required files uploaded
          </div>
          <div className={`grid gap-4 ${isDriver ? "md:grid-cols-2 xl:grid-cols-5" : "md:grid-cols-2"}`}>
            {documents.filter((item) => item.required).map((document) => {
              const uploaded = Boolean(localProfileSnapshot?.[document.column])
              return (
                <DocumentStatusCard
                  key={document.column}
                  label={document.label}
                  uploaded={uploaded}
                  onOpen={
                    user?.[document.column]
                      ? () => openDocument(user[document.column])
                      : null
                  }
                />
              )
            })}
          </div>
        </SectionCard>

        <section className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-2xl font-semibold text-slate-900 dark:text-white">
                {isPendingWorkspace ? "Onboarding Actions" : "Profile Actions"}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {isPendingWorkspace
                  ? "Reopen edit mode whenever you need to complete, update, or upload onboarding data."
                  : "Open edit mode whenever you need to update profile details or supporting documents."}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  if (canEditPendingProfile) {
                    setEditMode(true)
                  }
                }}
                disabled={!canEditPendingProfile}
                className={`rounded-2xl px-5 py-3 text-sm font-semibold transition ${
                  canEditPendingProfile
                    ? "border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-white/5"
                    : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-500"
                }`}
              >
                {isPendingWorkspace
                  ? canEditPendingProfile
                    ? "Reopen Edit"
                    : "Waiting Admin Review"
                  : "Edit Profile"}
              </button>
              {isPendingWorkspace && user?.status !== APPROVAL_STATUS.SUBMITTED ? (
                <button
                  type="button"
                  onClick={() => saveProfile({ submitForReview: true })}
                  disabled={
                    saving
                    || isDriverOutOfScope
                    || hasFieldErrors
                    || Boolean(missingRequiredDocument)
                  }
                  className={`rounded-2xl px-5 py-3 text-sm font-semibold transition ${
                    saving || isDriverOutOfScope || hasFieldErrors || missingRequiredDocument
                      ? "cursor-not-allowed border border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-transparent dark:text-slate-500"
                      : "border border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10"
                  }`}
                >
                  {t("driver.onboarding.submit_for_review", "Submit for Review")}
                </button>
              ) : null}
            </div>
          </div>
        </section>
        </div>
    </div>
  )

  if (isPendingWorkspace) {
    return (
      <PendingWorkspaceLayout>
        {viewContent}
        <ConfirmDialog
          open={verificationDialogOpen}
          title="Your account is under verification"
          message="Your onboarding submission is being reviewed by admin. Verification usually takes up to 2 working days."
          confirmLabel="Understood"
          cancelLabel="Close"
          onConfirm={() => setVerificationDialogOpen(false)}
          onClose={() => setVerificationDialogOpen(false)}
          tone="teal"
        />
      </PendingWorkspaceLayout>
    )
  }

  return viewContent
}

export default function CompleteProfile() {
  return <DriverProfileWorkspace workspace="pending" />
}

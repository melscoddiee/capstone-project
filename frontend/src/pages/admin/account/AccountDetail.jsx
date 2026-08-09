import { useCallback, useEffect, useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import AdminLayout from "../../../components/layout/AdminLayout"
import DriverApprovalDetailWorkspace from "../../../components/admin/DriverApprovalDetailWorkspace"
import Input from "../../../components/ui/Input"
import Button from "../../../components/ui/Button"
import { openSignedDocument } from "../../../lib/storage"
import AccountActionMenu from "../../../components/admin/AccountActionMenu"
import { useAuth } from "../../../context/AuthContext"
import {
  applyAccountAction,
  getAccountDetail as getAccountDetailApi,
  updateAccountDetail as updateAccountDetailApi,
} from "../../../lib/adminApi"
import { getEffectiveRole } from "../../../utils/authFlow"
import { sanitizeFullName, validateFullName } from "../../../utils/authValidation"
import { getPendingDocumentDefinitions } from "../../../utils/pendingAccess"
import { usePreferences } from "../../../hooks/usePreferences"

const DRIVER_VEHICLE_PROFILE_FIELDS = [
  "plate",
  "vehicle_type",
  "fuel_type",
  "capacity_bag",
  "fuel_efficiency_kmpl",
]

function StatusBadge({ status }) {
  const { t } = usePreferences()
  const styles = {
    draft: "bg-amber-100 text-amber-700",
    submitted: "bg-sky-100 text-sky-700",
    send_back: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-700",
    on_hold: "bg-violet-100 text-violet-700",
    rejected: "bg-rose-100 text-rose-700",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        styles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      {status ? t(`status.${status}`, String(status).replace(/_/g, " ")) : "-"}
    </span>
  )
}

function normalizeStoragePath(filePath) {
  if (!filePath) return ""
  return decodeURIComponent(filePath.replace(/^documents\//, "").replace(/^\/+/, ""))
}

function getFileName(filePath) {
  const normalizedPath = normalizeStoragePath(filePath)
  if (!normalizedPath) return ""
  const parts = normalizedPath.split("/")
  return parts[parts.length - 1] || ""
}

function getDocumentCandidates(filePath, folder) {
  const normalizedPath = normalizeStoragePath(filePath)
  const fileName = getFileName(filePath)

  return [...new Set([
    normalizedPath,
    fileName && folder ? `${folder}/${fileName}` : "",
    fileName,
  ])].filter(Boolean)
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

export default function AccountDetail({
  LayoutComponent = AccountManagementLayout,
  backPathBase = "/admin/account",
}) {
  const { user } = useAuth()
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-GB"
  const currentRole = getEffectiveRole(user)
  const navigate = useNavigate()
  const { role, id } = useParams()
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState("")
  const [feedback, setFeedback] = useState({ tone: "", message: "" })

  const documents = useMemo(() => {
    if (role === "driver") {
      return getPendingDocumentDefinitions("driver")
    }
    if (role === "vendor") {
      return [
        { label: t("account.business_license", "Business License"), column: "license_url", folder: "vendor" },
        { label: t("account.environmental_permit", "Environmental Permit"), column: "env_url", folder: "vendor" },
        { label: t("account.safety_certification", "Safety Certification"), column: "safety_url", folder: "vendor" },
      ]
    }
    if (role === "procurement_staff") {
      return [{ label: t("account.employee_id", "Employee ID"), column: "employee_card_url", folder: "procurement" }]
    }
    return []
  }, [role, t])

  const fetchProfile = useCallback(async ({ showLoading = false } = {}) => {
    if (showLoading) setLoading(true)
    setError("")

    try {
      const data = await getAccountDetailApi(id)
      setProfile(data)
      setForm({
        id: data.id || "",
        driver_code: data.driver_code || "",
        driver_master_id: data.driver_master_id || "",
        username: data.username || "",
        full_name: data.full_name || "",
        email: data.email || "",
        phone: data.phone || "",
        site: data.site || "",
        date_of_birth: data.date_of_birth || "",
        address: data.address || "",
        address_province: data.address_province || "",
        address_city_regency: data.address_city_regency || "",
        address_district: data.address_district || "",
        address_detail: data.address_detail || "",
        emergency_contact_name: data.emergency_contact_name || "",
        emergency_contact_phone: data.emergency_contact_phone || "",
        plate: data.plate || "",
        vehicle_type: data.vehicle_type || "",
        fuel_type: data.fuel_type || "",
        capacity_bag: data.capacity_bag ? String(data.capacity_bag) : "",
        fuel_efficiency_kmpl: data.fuel_efficiency_kmpl
          ? String(data.fuel_efficiency_kmpl)
          : "",
        company_name: data.company_name || "",
        nib: data.nib || "",
        fleet_size: data.fleet_size || "",
        capacity: data.capacity || "",
      })
    } catch (err) {
      setError(err.message)
    } finally {
      if (showLoading) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void fetchProfile({ showLoading: true })
  }, [fetchProfile])

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: field === "full_name" ? sanitizeFullName(value) : value,
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    setError("")
    setFeedback({ tone: "", message: "" })

    try {
      const fullNameError = validateFullName(form.full_name, t)
      if (fullNameError) {
        throw new Error(fullNameError)
      }

      const {
        id: _ignoredId,
        driver_code: _ignoredDriverCode,
        driver_master_id: _ignoredDriverMasterId,
        ...payload
      } = form

      if (role === "driver") {
        DRIVER_VEHICLE_PROFILE_FIELDS.forEach((field) => {
          delete payload[field]
        })
      }

      await updateAccountDetailApi(id, payload)
      await fetchProfile()
      setFeedback({
        tone: "success",
        message: t("account.profile_updated", "Account profile detail has been updated successfully."),
      })
    } catch (err) {
      setError(err.message)
      setFeedback({ tone: "", message: "" })
    } finally {
      setSaving(false)
    }
  }

  const handleAccountAction = async (payload) => {
    setActionLoading(true)
    setError("")
    setFeedback({ tone: "", message: "" })

    try {
      await applyAccountAction(id, payload)
      await fetchProfile()

      const actionMessages = {
        accept: t("account.driver_approved", "Driver account approved successfully."),
        send_back: t("account.driver_sent_back", "Driver account has been sent back with a revision note."),
        reject: t("account.driver_rejected", "Driver account has been rejected and the message has been saved."),
        hold: t("account.driver_on_hold", "Driver account has been placed on hold and the message has been saved."),
      }

      setFeedback({
        tone: payload.action === "accept" ? "success" : "info",
        message: actionMessages[payload.action] || t("account.action_success", "Driver review action applied successfully."),
      })
    } catch (err) {
      setError(err.message)
      setFeedback({ tone: "", message: "" })
      throw err
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenDocument = async (filePath, folder) => {
    const candidates = getDocumentCandidates(filePath, folder)

    for (const candidate of candidates) {
      try {
        const signedUrl = await openSignedDocument(candidate, { bucketName: "documents" })
        if (signedUrl) {
          return
        }
      } catch {
        // Try the next historical path shape before surfacing a failure.
      }
    }

    setFeedback({
      tone: "error",
      message: t("account.open_document_failed", "Failed to open document."),
    })
  }

  const commonFields = [
    { key: "id", label: t("account.user_id", "User ID"), readOnly: true },
    { key: "username", label: t("common.username", "Username") },
    { key: "full_name", label: t("common.full_name", "Full Name") },
    { key: "email", label: t("common.email", "Email") },
    { key: "phone", label: t("common.phone_number", "Phone Number") },
    { key: "site", label: t("common.site", "Site") },
    { key: "date_of_birth", label: t("account.date_of_birth", "Date of Birth") },
    { key: "address", label: t("common.address", "Address") },
    { key: "address_province", label: t("account.province", "Province") },
    { key: "address_city_regency", label: t("account.city_regency", "City / Regency") },
    { key: "address_district", label: t("account.district", "District") },
    { key: "address_detail", label: t("account.address_detail", "Address Detail") },
    { key: "emergency_contact_name", label: t("account.emergency_name", "Emergency Contact Name") },
    { key: "emergency_contact_phone", label: t("account.emergency_phone", "Emergency Contact Phone") },
  ]

  const extraFields =
    role === "driver"
      ? []
      : role === "vendor"
      ? [
          { key: "company_name", label: t("vendor.profile.company_name", "Company Name") },
          { key: "nib", label: "NIB" },
          { key: "fleet_size", label: t("account.fleet_size", "Fleet Size") },
          { key: "capacity", label: t("common.capacity", "Capacity") },
        ]
      : []

  const documentStats = useMemo(() => {
    const uploaded = documents.filter((document) => profile?.[document.column]).length
    return {
      uploaded,
      total: documents.length,
    }
  }, [documents, profile])

  const timeline = useMemo(() => {
    if (!profile) return []

    const items = [
      {
        title: t("account.created", "Account created"),
        time: profile.created_at,
        description: t("account.created_desc", "The account was created and entered the onboarding process."),
      },
    ]

    if (documents.some((document) => profile?.[document.column])) {
      items.push({
        title: t("account.documents_uploaded", "Documents uploaded"),
        time: profile.reviewed_at || profile.created_at,
        description: t("account.documents_uploaded_desc", "Account documents are available for admin verification."),
      })
    }

    if (profile.reviewed_at) {
      const reviewerName = getReviewerDisplayName(profile)
      items.push({
        title: t("account.review_status", "Review status: {status}", { status: t(`status.${profile.status}`, String(profile.status || "-").replace("_", " ")) }),
        time: profile.reviewed_at,
        description: profile.review_note || t("account.latest_decision_by", "{reviewer} made the latest decision for this account.", { reviewer: reviewerName }),
      })
    }

    return items
  }, [documents, profile, t])

  const infoCards = [
    {
      label: t("account.requested_role", "Requested Role"),
      value: profile?.requested_role || profile?.role || "-",
    },
    {
      label: t("account.current_status", "Current Status"),
      value: profile?.status || "-",
      badge: true,
    },
    {
      label: t("common.site", "Site"),
      value: profile?.site || "-",
    },
    {
      label: t("common.documents", "Documents"),
      value: t("account.uploaded_count", "{uploaded}/{total} uploaded", { uploaded: documentStats.uploaded, total: documentStats.total }),
    },
  ]

  const ResolvedLayout =
    currentRole === "admin_operational" && role === "driver" ? AdminLayout : LayoutComponent

  return (
    <ResolvedLayout>
      <div>
        {loading ? (
          <div className="mt-8 rounded-2xl bg-white p-10 text-center text-gray-400 shadow-sm ring-1 ring-gray-100">
            {t("account.loading_detail", "Loading account detail...")}
          </div>
        ) : role === "driver" ? (
          <div className="space-y-6">
            {error ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}
            <DriverApprovalDetailWorkspace
              role={role}
              profile={profile}
              form={form}
              documents={documents}
              documentStats={documentStats}
              timeline={timeline}
              saving={saving}
              actionLoading={actionLoading}
              feedback={feedback}
              onBack={() => navigate(`${backPathBase}/${role}`)}
              onSave={handleSave}
              onChange={handleChange}
              onOpenDocument={handleOpenDocument}
              onAction={handleAccountAction}
              onRefresh={fetchProfile}
            />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => navigate(`${backPathBase}/${role}`)}
                  className="text-sm text-teal-600 hover:underline"
                >
                  ← {t("account.back_to_accounts", "Back to {role} accounts", { role: t(`role.${role}`, role) })}
                </button>
                <h1 className="mt-3 text-3xl font-semibold text-gray-900">
                  {t("account.detail", "Account Detail")}
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  {t("account.detail_desc", "Review documents, inspect profile data, and update the account when needed.")}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-36">
                  <Button onClick={handleSave} loading={saving}>
                    {t("common.save_changes", "Save Changes")}
                  </Button>
                </div>
                <AccountActionMenu
                  disabled={actionLoading}
                  role={role}
                  onAction={handleAccountAction}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid gap-4 xl:grid-cols-4">
              {infoCards.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-100"
                >
                  <p className="text-sm text-gray-500">{item.label}</p>
                  <div className="mt-2">
                    {item.badge ? (
                      <StatusBadge status={item.value} />
                    ) : (
                      <p className="text-lg font-semibold capitalize text-gray-900">
                        {item.value}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-6">
                <div className="rounded-3xl bg-gradient-to-r from-teal-700 to-[#2A7C88] p-6 text-white shadow-sm">
                  <p className="text-sm text-white/70">{t("account.profile_summary", "Profile Summary")}</p>
                  <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h2 className="text-2xl font-semibold">
                        {profile?.full_name || profile?.username || t("account.unnamed_user", "Unnamed User")}
                      </h2>
                      <p className="mt-1 text-sm text-white/80">
                        @{profile?.username || "-"} - {(profile?.requested_role || profile?.role || "-").replace("_", " ")}
                      </p>
                    </div>

                    <div className="grid gap-3 text-sm text-white/85 md:grid-cols-2">
                      <p>{t("common.email", "Email")}: {profile?.email || "-"}</p>
                      <p>{t("common.phone", "Phone")}: {profile?.phone || "-"}</p>
                      <p>{t("common.site", "Site")}: {profile?.site || "-"}</p>
                      <p>{t("account.user_id", "User ID")}: {profile?.id || "-"}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    {t("account.information", "Account Information")}
                  </h2>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    {[...commonFields, ...extraFields].map((field) => (
                      <div key={field.key}>
                        <label className="mb-2 block text-sm font-medium text-gray-600">
                          {field.label}
                        </label>
                        <Input
                          value={form[field.key] || ""}
                          onChange={(e) => handleChange(field.key, e.target.value)}
                          disabled={field.readOnly}
                          className={field.readOnly ? "border-gray-200 bg-gray-50 text-gray-500" : "border-gray-200"}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-xl font-semibold text-gray-900">
                      {t("account.review_summary", "Review Summary")}
                    </h2>
                    <StatusBadge status={profile?.status} />
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-sm text-gray-500">{t("account.current_role", "Current Role")}</p>
                      <p className="mt-1 font-semibold capitalize text-gray-900">
                        {profile?.role || profile?.requested_role || "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">{t("account.reviewed_by", "Reviewed By")}</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {getReviewerDisplayName(profile)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">{t("common.created_at", "Created At")}</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.created_at
                          ? new Date(profile.created_at).toLocaleString(locale)
                          : "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">{t("account.reviewed_at", "Reviewed At")}</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.reviewed_at
                          ? new Date(profile.reviewed_at).toLocaleString(locale)
                          : "-"}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-sm text-gray-500">{t("account.review_note", "Review Note")}</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.review_note || "-"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-xl font-semibold text-gray-900">
                      {t("common.documents", "Documents")}
                    </h2>
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                      {t("account.ready_count", "{uploaded}/{total} ready", { uploaded: documentStats.uploaded, total: documentStats.total })}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4">
                    {documents.length === 0 && (
                      <p className="text-sm text-gray-400">
                        {t("account.no_documents_configured", "No document is configured for this account type.")}
                      </p>
                    )}

                    {documents.map((document) => {
                      const value = profile?.[document.column]

                      return (
                        <div
                          key={document.column}
                          className="rounded-2xl border border-gray-100 bg-gray-50 p-4"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="font-medium text-gray-800">{document.label}</p>
                              <p className="text-xs text-gray-400">
                                {value || t("account.document_not_uploaded", "Document not uploaded")}
                              </p>
                              <p className="mt-2 inline-flex rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-600 ring-1 ring-gray-100">
                                {value ? t("status.uploaded", "Uploaded") : t("status.pending", "Pending")}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={!value}
                              onClick={() => handleOpenDocument(value, document.folder)}
                              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                                value
                                  ? "bg-teal-600 text-white hover:bg-teal-700"
                                  : "bg-gray-200 text-gray-400 cursor-not-allowed"
                              }`}
                            >
                              {t("common.view_document", "View Document")}
                            </button>
                          </div>

                          <div className="mt-4 rounded-xl bg-white p-3 text-sm text-gray-600 ring-1 ring-gray-100">
                            {t("account.document_check_desc", "Check if the document is clear, complete, and matches the account role requirements before taking action.")}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    {t("account.review_timeline", "Review Timeline")}
                  </h2>

                  <div className="mt-5 space-y-4">
                    {timeline.map((item, index) => (
                      <div key={`${item.title}-${index}`} className="flex gap-4">
                        <div className="flex flex-col items-center">
                          <div className="h-3 w-3 rounded-full bg-teal-600" />
                          {index < timeline.length - 1 && (
                            <div className="mt-2 h-full min-h-10 w-px bg-teal-100" />
                          )}
                        </div>

                        <div className="pb-3">
                          <p className="font-medium text-gray-900">{item.title}</p>
                          <p className="mt-1 text-xs text-gray-400">
                            {item.time ? new Date(item.time).toLocaleString(locale) : "-"}
                          </p>
                          <p className="mt-2 text-sm text-gray-600">{item.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    {t("account.admin_activity", "Admin Activity")}
                  </h2>

                  <div className="mt-4 space-y-3">
                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        {t("account.latest_decision", "Latest decision")}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {t("account.current_status_sentence", "The current account status is {status}.", { status: t(`status.${profile?.status}`, String(profile?.status || "-").replace("_", " ")) })}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        {t("account.admin_note", "Admin note")}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {profile?.review_note || t("account.no_admin_note", "No admin review note yet.")}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        {t("account.last_updated_admin", "Last updated by admin")}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {getReviewerDisplayName(profile)} -{" "}
                        {profile?.reviewed_at
                          ? new Date(profile.reviewed_at).toLocaleString(locale)
                          : t("account.not_reviewed", "Not reviewed yet")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ResolvedLayout>
  )
}

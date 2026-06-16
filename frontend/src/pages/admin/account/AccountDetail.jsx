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

function StatusBadge({ status }) {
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
      {status ? String(status).replace(/_/g, " ") : "-"}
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
      return [
        { label: "KTP", column: "ktp_url", folder: "ktp" },
        { label: "SIM", column: "sim_url", folder: "sim" },
        { label: "STNK", column: "stnk_url", folder: "stnk" },
        { label: "Vehicle Photo", column: "vehicle_photo_url", folder: "vehicle-photo" },
        { label: "Photo", column: "photo_url", folder: "profile-photo" },
      ]
    }
    if (role === "vendor") {
      return [
        { label: "Business License", column: "license_url", folder: "vendor" },
        { label: "Environmental Permit", column: "env_url", folder: "vendor" },
        { label: "Safety Certification", column: "safety_url", folder: "vendor" },
      ]
    }
    if (role === "procurement_staff") {
      return [{ label: "Employee ID", column: "employee_card_url", folder: "procurement" }]
    }
    return []
  }, [role])

  const fetchProfile = useCallback(async () => {
    setLoading(true)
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
        vehicle_name: data.vehicle_name || "",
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
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void fetchProfile()
  }, [fetchProfile])

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    setError("")
    setFeedback({ tone: "", message: "" })

    try {
      const {
        id: _ignoredId,
        driver_code: _ignoredDriverCode,
        driver_master_id: _ignoredDriverMasterId,
        ...payload
      } = form

      if (role === "driver") {
        payload.capacity_bag = payload.capacity_bag ? Number(payload.capacity_bag) : null
        payload.fuel_efficiency_kmpl = payload.fuel_efficiency_kmpl
          ? Number(payload.fuel_efficiency_kmpl)
          : null
      }

      await updateAccountDetailApi(id, payload)
      await fetchProfile()
      setFeedback({
        tone: "success",
        message: "Driver profile detail has been updated successfully.",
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
        accept: "Driver account approved successfully.",
        send_back: "Driver account has been sent back with a revision note.",
        reject: "Driver account has been rejected and the message has been saved.",
        hold: "Driver account has been placed on hold and the message has been saved.",
      }

      setFeedback({
        tone: payload.action === "accept" ? "success" : "info",
        message: actionMessages[payload.action] || "Driver review action applied successfully.",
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
      message: "Failed to open document.",
    })
  }

  const commonFields = [
    { key: "id", label: "User ID", readOnly: true },
    { key: "username", label: "Username" },
    { key: "full_name", label: "Full Name" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone Number" },
    { key: "site", label: "Site" },
    { key: "date_of_birth", label: "Date of Birth" },
    { key: "address", label: "Address" },
    { key: "address_province", label: "Province" },
    { key: "address_city_regency", label: "City / Regency" },
    { key: "address_district", label: "District" },
    { key: "address_detail", label: "Address Detail" },
    { key: "emergency_contact_name", label: "Emergency Contact Name" },
    { key: "emergency_contact_phone", label: "Emergency Contact Phone" },
  ]

  const extraFields =
    role === "driver"
      ? [
          // { key: "vehicle_name", label: "Vehicle Name" },
          { key: "plate", label: "Plate Number" },
          { key: "vehicle_type", label: "Vehicle Type" },
          { key: "fuel_type", label: "Fuel Type" },
          { key: "capacity_bag", label: "Capacity (Bags)" },
          { key: "fuel_efficiency_kmpl", label: "Fuel Efficiency (km/L)" },
        ]
      : role === "vendor"
      ? [
          { key: "company_name", label: "Company Name" },
          { key: "nib", label: "NIB" },
          { key: "fleet_size", label: "Fleet Size" },
          { key: "capacity", label: "Capacity" },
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
        title: "Account created",
        time: profile.created_at,
        description: "Akun berhasil dibuat dan masuk ke proses onboarding.",
      },
    ]

    if (documents.some((document) => profile?.[document.column])) {
      items.push({
        title: "Documents uploaded",
        time: profile.reviewed_at || profile.created_at,
        description: "Dokumen akun telah tersedia untuk diverifikasi oleh admin.",
      })
    }

    if (profile.reviewed_at) {
      const reviewerName = getReviewerDisplayName(profile)
      items.push({
        title: `Review status: ${String(profile.status || "-").replace("_", " ")}`,
        time: profile.reviewed_at,
        description: profile.review_note || `${reviewerName} made the latest decision for this account.`,
      })
    }

    return items
  }, [documents, profile])

  const infoCards = [
    {
      label: "Requested Role",
      value: profile?.requested_role || profile?.role || "-",
    },
    {
      label: "Current Status",
      value: profile?.status || "-",
      badge: true,
    },
    {
      label: "Site",
      value: profile?.site || "-",
    },
    {
      label: "Documents",
      value: `${documentStats.uploaded}/${documentStats.total} uploaded`,
    },
  ]

  const ResolvedLayout =
    currentRole === "admin_operational" && role === "driver" ? AdminLayout : LayoutComponent

  return (
    <ResolvedLayout>
      <div>
        {loading ? (
          <div className="mt-8 rounded-2xl bg-white p-10 text-center text-gray-400 shadow-sm ring-1 ring-gray-100">
            Loading account detail...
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
                  ← Back to {role} accounts
                </button>
                <h1 className="mt-3 text-3xl font-semibold text-gray-900">
                  Account Detail
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Review documents, inspect profile data, and update the account when needed.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-36">
                  <Button onClick={handleSave} loading={saving}>
                    Save Changes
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
                  <p className="text-sm text-white/70">Profile Summary</p>
                  <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h2 className="text-2xl font-semibold">
                        {profile?.full_name || profile?.username || "Unnamed User"}
                      </h2>
                      <p className="mt-1 text-sm text-white/80">
                        @{profile?.username || "-"} - {(profile?.requested_role || profile?.role || "-").replace("_", " ")}
                      </p>
                    </div>

                    <div className="grid gap-3 text-sm text-white/85 md:grid-cols-2">
                      <p>Email: {profile?.email || "-"}</p>
                      <p>Phone: {profile?.phone || "-"}</p>
                      <p>Site: {profile?.site || "-"}</p>
                      <p>User ID: {profile?.id || "-"}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    Account Information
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
                      Review Summary
                    </h2>
                    <StatusBadge status={profile?.status} />
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-sm text-gray-500">Current Role</p>
                      <p className="mt-1 font-semibold capitalize text-gray-900">
                        {profile?.role || profile?.requested_role || "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Reviewed By</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {getReviewerDisplayName(profile)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Created At</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.created_at
                          ? new Date(profile.created_at).toLocaleString("id-ID")
                          : "-"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Reviewed At</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.reviewed_at
                          ? new Date(profile.reviewed_at).toLocaleString("id-ID")
                          : "-"}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-sm text-gray-500">Review Note</p>
                      <p className="mt-1 text-sm text-gray-700">
                        {profile?.review_note || "-"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-xl font-semibold text-gray-900">
                      Documents
                    </h2>
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                      {documentStats.uploaded}/{documentStats.total} ready
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4">
                    {documents.length === 0 && (
                      <p className="text-sm text-gray-400">
                        No document is configured for this account type.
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
                                {value || "Document not uploaded"}
                              </p>
                              <p className="mt-2 inline-flex rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-600 ring-1 ring-gray-100">
                                {value ? "Uploaded" : "Pending"}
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
                              View Document
                            </button>
                          </div>

                          <div className="mt-4 rounded-xl bg-white p-3 text-sm text-gray-600 ring-1 ring-gray-100">
                            Check if the document is clear, complete, and matches the account role requirements before taking action.
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    Review Timeline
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
                            {item.time ? new Date(item.time).toLocaleString("id-ID") : "-"}
                          </p>
                          <p className="mt-2 text-sm text-gray-600">{item.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                  <h2 className="text-xl font-semibold text-gray-900">
                    Admin Activity
                  </h2>

                  <div className="mt-4 space-y-3">
                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        Latest decision
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        Status akun saat ini adalah <span className="font-medium capitalize">{String(profile?.status || "-").replace("_", " ")}</span>.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        Admin note
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {profile?.review_note || "Belum ada catatan review dari admin."}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                      <p className="text-sm font-medium text-gray-900">
                        Last updated by admin
                      </p>
                      <p className="mt-1 text-sm text-gray-600">
                        {getReviewerDisplayName(profile)} -{" "}
                        {profile?.reviewed_at
                          ? new Date(profile.reviewed_at).toLocaleString("id-ID")
                          : "Belum direview"}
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

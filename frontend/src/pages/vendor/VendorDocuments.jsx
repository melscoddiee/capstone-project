import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import PendingWorkspaceLayout from "../../components/layout/PendingWorkspaceLayout"
import PortalLayout from "../../components/layout/PortalLayout"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import {
  ALL_VENDOR_DOCUMENTS,
  REQUIRED_VENDOR_DOCUMENTS,
  VENDOR_DOCUMENT_DEFINITIONS,
  getVendorDocumentDefinition,
  getVendorDocumentLabel,
  getVendorDocumentRequirementLabel,
} from "../../lib/vendorDocuments"
import {
  getMyVendorProfile,
  uploadVendorDocumentFile,
  uploadVendorDocumentRecord,
} from "../../lib/vendorsApi"
import { openSignedDocument } from "../../lib/storage"
import { APPROVAL_STATUS, getApprovedRoute, getEffectiveRole } from "../../utils/authFlow"
import { getVendorMenu } from "./vendorNavigation"

const MAX_FILE_SIZE = 5 * 1024 * 1024
const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"]
const JOURNEY_STEPS = [
  ["profile", "Qualification Setup"],
  ["documents", "Documents"],
  ["review", "Qualification Review"],
  ["selection", "Selection"],
  ["result", "Monitoring"],
]

function formatDate(value, language = "en") {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleDateString(language === "id" ? "id-ID" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function getFileName(fileUrl) {
  if (!fileUrl) {
    return "No file uploaded"
  }

  const cleanUrl = fileUrl.split("?")[0]
  const filename = cleanUrl.split("/").pop()
  return decodeURIComponent(filename || "Uploaded document")
}

function StatusBadge({ status }) {
  const normalized = status === "approved" ? "verified" : status
  const styles = {
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    rejected: "bg-rose-50 text-rose-700 ring-rose-200",
    missing: "bg-slate-50 text-slate-600 ring-slate-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ${styles[normalized] || styles.missing}`}>
      {normalized || "missing"}
    </span>
  )
}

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
                ? "border-teal-200 bg-teal-50 dark:bg-transparent"
                : isDone
                  ? "border-emerald-200 bg-emerald-50 dark:bg-transparent"
                  : "border-slate-200 bg-white dark:border-slate-700/70 dark:bg-slate-950"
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

function formatLabel(value) {
  if (!value) {
    return "-"
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function DocumentCard({
  documentType,
  existingDocument,
  selectedFile,
  uploading,
  uploadProgress,
  onSelectFile,
  language,
}) {
  const status = existingDocument?.status || "missing"
  const hasSelectedFile = Boolean(selectedFile)
  const definition = getVendorDocumentDefinition(documentType)

  return (
    <div className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none dark:hover:border-teal-400/50">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:border dark:border-teal-300/50 dark:bg-transparent dark:text-teal-100">
              <DashboardIcon name="file" className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">{definition.label}</p>
              <p className="mt-1 text-xs uppercase text-slate-400">
                {getVendorDocumentRequirementLabel(documentType)}
              </p>
            </div>
            <StatusBadge status={status} />
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">{definition.description}</p>

          <div className="mt-4 grid gap-3 text-sm text-slate-500 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Filename</p>
              <p className="mt-1 truncate font-medium text-slate-700">
                {selectedFile?.name || getFileName(existingDocument?.file_url)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Upload Date</p>
              <p className="mt-1 font-medium text-slate-700">
                {formatDate(existingDocument?.updated_at || existingDocument?.created_at, language)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Verification</p>
              <div className="mt-1">
                <StatusBadge status={status} />
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-3 text-sm text-slate-500 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Expiry Date</p>
              <p className="mt-1 font-medium text-slate-700">{formatDate(existingDocument?.expiry_date, language)}</p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Evidence Status</p>
              <p className="mt-1 font-medium text-slate-700">
                {formatLabel(existingDocument?.evidence_status)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-700/70 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Resubmissions</p>
              <p className="mt-1 font-medium text-slate-700">{existingDocument?.resubmission_count ?? 0}</p>
            </div>
          </div>

          <div className="mt-4 text-sm text-slate-500">
            {existingDocument?.file_url ? (
              <button
                type="button"
                onClick={() => openSignedDocument(existingDocument.file_url)}
                className="inline-flex items-center gap-2 font-semibold text-teal-700 underline"
              >
                Preview uploaded file
                <DashboardIcon name="chevronRight" className="h-4 w-4" />
              </button>
            ) : (
              "No file uploaded yet."
            )}
          </div>

          {existingDocument?.status === "rejected" ? (
            <p className="mt-3 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {existingDocument?.reject_reason || "Please replace this file with the corrected document for admin re-verification."}
            </p>
          ) : null}

          {existingDocument?.reviewed_by || existingDocument?.reviewed_at ? (
            <p className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-400">
              Reviewed by {existingDocument?.reviewed_by || "Admin"} on {formatDate(existingDocument?.reviewed_at, language)}
            </p>
          ) : null}

          {uploading || uploadProgress ? (
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
                <span>{uploading ? "Uploading" : "Upload complete"}</span>
                <span>{uploadProgress || 0}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-teal-600 transition-all duration-300"
                  style={{ width: `${uploadProgress || 0}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex w-full flex-col gap-3 xl:w-[360px]">
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(event) => onSelectFile(documentType, event.target.files?.[0] || null)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-teal-700 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-200 dark:file:bg-transparent dark:file:text-teal-100"
          />
          {selectedFile ? (
            <div className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2 dark:border-teal-300/70 dark:bg-transparent">
              <p className="truncate text-xs font-semibold text-teal-700">
                Ready to save: {selectedFile.name}
              </p>
            </div>
          ) : null}
          {!hasSelectedFile && !uploading ? (
            <p className="text-xs leading-5 text-slate-400">
              Choose a file here, then use the Save / Upload button at the bottom.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default function VendorDocuments() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { language, t } = usePreferences()
  const [vendor, setVendor] = useState(null)
  const [selectedFiles, setSelectedFiles] = useState({})
  const [uploadingDocument, setUploadingDocument] = useState("")
  const [uploadProgress, setUploadProgress] = useState({})
  const [savingAll, setSavingAll] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const effectiveRole = getEffectiveRole(user)
  const redirectPath = getApprovedRoute(user)
  const isApprovedVendor = user?.status === APPROVAL_STATUS.APPROVED
  const userId = user?.id || ""

  useEffect(() => {
    if (!effectiveRole) {
      return
    }

    if (effectiveRole !== "vendor") {
      navigate(redirectPath)
      return
    }

    if (!isApprovedVendor) {
      navigate("/vendor/setup", { replace: true })
      return
    }

    void loadProfile()
  }, [effectiveRole, isApprovedVendor, navigate, redirectPath, userId])

  async function loadProfile() {
    setLoading(true)
    setError("")

    try {
      const data = await getMyVendorProfile()
      setVendor(data)
    } catch (nextError) {
      if (nextError.message.toLowerCase().includes("not found")) {
        setNotice("Save your vendor profile before uploading verification documents.")
      } else {
        setError(nextError.message)
      }
      setVendor(null)
    } finally {
      setLoading(false)
    }
  }

  const documentsByType = useMemo(() => {
    return (vendor?.documents || []).reduce((accumulator, document) => {
      accumulator[document.document_type] = document
      return accumulator
    }, {})
  }, [vendor])

  function handleSelectFile(documentType, file) {
    setError("")
    setNotice("")

    if (!file) {
      setSelectedFiles((current) => ({
        ...current,
        [documentType]: null,
      }))
      return
    }

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Only PDF, JPG, and PNG files are supported.")
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("File size must be 5MB or smaller.")
      return
    }

    setSelectedFiles((current) => ({
      ...current,
      [documentType]: file,
    }))
  }

  async function uploadDocument(documentType, quiet = false) {
    const file = selectedFiles[documentType]
    if (!file) {
      setError(`Select a file for ${getVendorDocumentLabel(documentType)} first.`)
      return
    }

    if (!vendor?.id) {
      setError("Save your vendor profile before uploading documents.")
      return
    }

    setUploadingDocument(documentType)
    setUploadProgress((current) => ({ ...current, [documentType]: 12 }))
    setError("")
    if (!quiet) {
      setNotice("")
    }

    try {
      const fileUrl = await uploadVendorDocumentFile(file, vendor.id, documentType)
      setUploadProgress((current) => ({ ...current, [documentType]: 68 }))
      await uploadVendorDocumentRecord(vendor.id, {
        document_type: documentType,
        file_url: fileUrl,
      })
      setUploadProgress((current) => ({ ...current, [documentType]: 92 }))

      const refreshedVendor = await getMyVendorProfile()
      setVendor(refreshedVendor)
      setSelectedFiles((current) => ({
        ...current,
        [documentType]: null,
      }))
      setUploadProgress((current) => ({ ...current, [documentType]: 100 }))
      window.setTimeout(() => {
        setUploadProgress((current) => ({ ...current, [documentType]: 0 }))
      }, 1200)
      if (!quiet) {
        setNotice(`${getVendorDocumentLabel(documentType)} uploaded successfully and is now pending admin verification.`)
      }
    } catch (nextError) {
      setError(nextError.message)
      throw nextError
    } finally {
      setUploadingDocument("")
    }
  }

  async function handleSaveAll() {
    const selectedDocumentTypes = ALL_VENDOR_DOCUMENTS.filter((documentType) => selectedFiles[documentType])

    if (!vendor?.id) {
      setError("Save your vendor profile before uploading documents.")
      return
    }

    if (!selectedDocumentTypes.length) {
      setError("Select at least one document before saving updates.")
      return
    }

    setSavingAll(true)
    setError("")
    setNotice("")

    try {
      for (const documentType of selectedDocumentTypes) {
        await uploadDocument(documentType, true)
      }
      setNotice(`${selectedDocumentTypes.length} document update${selectedDocumentTypes.length > 1 ? "s" : ""} saved and sent for verification.`)
    } catch {
      setNotice("")
    } finally {
      setSavingAll(false)
    }
  }

  const verifiedCount = (vendor?.documents || []).filter((item) => ["verified", "approved"].includes(item.status)).length
  const pendingCount = (vendor?.documents || []).filter((item) => item.status === "pending").length
  const rejectedCount = (vendor?.documents || []).filter((item) => item.status === "rejected").length
  const selectedCount = ALL_VENDOR_DOCUMENTS.filter((documentType) => selectedFiles[documentType]).length

  const pageContent = (
    <div className="space-y-6">
        <section className="rounded-lg border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-teal-600">Qualification Documents</p>
              <h1 className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">Qualification files</h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500 dark:text-slate-400">
                Upload the core qualification files used during procurement approval and vendor selection preparation, then track verification status in one place.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(isApprovedVendor ? "/vendor/profile" : "/vendor/setup")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700/80 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
            >
              <DashboardIcon name="building" className="h-4 w-4" />
              Edit Profile
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-lg border border-slate-200/80 bg-white p-8 text-slate-400 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-500 dark:shadow-none">
            Loading document status...
          </div>
        ) : (
          <>
            <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase text-slate-400">Qualification Journey</p>
                  <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                    Current step: {vendor?.current_journey_step || "documents"}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                    This document page follows the same qualification state used by the waiting approval dashboard and procurement review queue.
                  </p>
                </div>
                {vendor?.review_note ? (
                  <div className="max-w-xl rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
                    <span className="font-semibold text-slate-900">Latest review note:</span> {vendor.review_note}
                  </div>
                ) : null}
              </div>
              <div className="mt-5">
                <JourneySteps currentStep={vendor?.current_journey_step} />
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-4">
              {[
                ["Verified", verifiedCount, "verified"],
                ["Pending", pendingCount, "pending"],
                ["Rejected", rejectedCount, "rejected"],
                ["Required Uploaded", REQUIRED_VENDOR_DOCUMENTS.filter((item) => documentsByType[item]).length, "verified"],
              ].map(([label, value, status]) => (
                <div key={label} className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                  <p className="text-sm font-semibold uppercase text-slate-400">{label}</p>
                  <p className="mt-4 text-3xl font-semibold text-slate-900">{value}</p>
                  <div className="mt-3">
                    <StatusBadge status={status} />
                  </div>
                </div>
              ))}
            </div>

            {vendor?.review_history?.length ? (
            <section className="rounded-lg border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
                <div className="flex items-center gap-3">
                  <DashboardIcon name="bell" className="h-5 w-5 text-teal-700" />
                  <p className="text-xl font-semibold text-slate-900">Recent Audit Trail</p>
                </div>
                <div className="mt-5 space-y-3">
                  {vendor.review_history.slice(0, 4).map((item) => (
                    <div key={item.review_id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">
                          {formatLabel(item.entity_type)} • {formatLabel(item.action)}
                        </p>
                        <p className="text-xs uppercase text-slate-400">
                          {formatDate(item.created_at, language)}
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

            <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <div>
                <p className="font-semibold text-slate-900">Document categories</p>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Required files block qualification approval. Conditional and optional files support the review when relevant.
                </p>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {VENDOR_DOCUMENT_DEFINITIONS.map((item) => (
                  <div key={item.type} className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="mt-1 text-xs uppercase tracking-wide text-slate-400">
                      {getVendorDocumentRequirementLabel(item.type)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-4">
              {ALL_VENDOR_DOCUMENTS.map((documentType) => (
                <DocumentCard
                  key={documentType}
                  documentType={documentType}
                  existingDocument={documentsByType[documentType]}
                  selectedFile={selectedFiles[documentType]}
                  uploading={uploadingDocument === documentType}
                  uploadProgress={uploadProgress[documentType] || 0}
                  onSelectFile={handleSelectFile}
                  language={language}
                />
              ))}
            </section>

            <section className="rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="font-semibold text-slate-900">Save document updates</p>
                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    {selectedCount
                      ? `${selectedCount} selected file${selectedCount > 1 ? "s are" : " is"} ready to upload and send for verification.`
                      : "Select one or more files above, then save them here."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={!selectedCount || savingAll || Boolean(uploadingDocument)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500"
                >
                  <DashboardIcon name="upload" className="h-4 w-4" />
                  {savingAll || uploadingDocument
                    ? "Uploading Documents..."
                    : `Save / Upload${selectedCount ? ` (${selectedCount})` : ""}`}
                </button>
              </div>
            </section>
          </>
        )}
      </div>
  )

  if (isApprovedVendor) {
    return (
      <PortalLayout
        brand={t("vendor.workspace.brand", "Vendor Workspace")}
        accountLabel={t("vendor.documents.account_label", "Document Upload")}
        menu={getVendorMenu(t)}
        mobileTitle={t("vendor.profile.documents", "Documents")}
        mobileSubtitle={vendor?.company_name || user?.company_name || "Vendor"}
      >
        {pageContent}
      </PortalLayout>
    )
  }

  return <PendingWorkspaceLayout>{pageContent}</PendingWorkspaceLayout>
}

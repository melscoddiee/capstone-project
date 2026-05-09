import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import { useAuth } from "../../hooks/useAuth"
import UploadBox from "../../components/ui/UploadBox"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import PortalLayout from "../../components/layout/PortalLayout"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import routeImage from "../../assets/images/route.jpg"
import truckImage from "../../assets/images/truck.jpg"
import {
  APPROVAL_STATUS,
  getEffectiveRole,
  getRoleLabel,
} from "../../utils/authFlow"

const DRIVER_MENU = [
  { label: "Dashboard", path: "/driver/dashboard" },
  { label: "Route" },
  { label: "History" },
  { label: "Notifications" },
  { label: "Profile" },
]

const VENDOR_MENU = [
  { label: "Dashboard", path: "/vendor/dashboard" },
  { label: "Vendor Profile" },
  { label: "Document Upload" },
  { label: "Evaluation Results" },
  { label: "Analytics" },
  { label: "Notifications" },
]

export default function CompleteProfile() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [files, setFiles] = useState({
    simFile: null,
    licenseFile: null,
    envFile: null,
    safetyFile: null,
    employeeCardFile: null,
  })

  const currentRole = getEffectiveRole(user)

  useEffect(() => {
    if (currentRole === "admin") {
      navigate("/admin")
    }
  }, [currentRole, navigate])

  const requiredDocuments = useMemo(() => {
    if (currentRole === "driver") {
      return [
        {
          key: "simFile",
          folder: "sim",
          column: "sim_url",
          label: "Upload SIM",
        },
      ]
    }

    if (currentRole === "vendor") {
      return [
        {
          key: "licenseFile",
          folder: "vendor",
          column: "license_url",
          label: "Business License",
        },
        {
          key: "envFile",
          folder: "vendor",
          column: "env_url",
          label: "Environmental Permit",
        },
        {
          key: "safetyFile",
          folder: "vendor",
          column: "safety_url",
          label: "Safety Certification",
        },
      ]
    }

    if (currentRole !== "procurement") {
      return []
    }

    return [
      {
        key: "employeeCardFile",
        folder: "procurement",
        column: "employee_card_url",
        label: "Employee ID / Assignment Letter",
      },
    ]
  }, [currentRole])

  const handleFileChange = (field, file) => {
    setFiles((prev) => ({
      ...prev,
      [field]: file,
    }))
  }

  const uploadFile = async (file, folder) => {
    const filePath = `${folder}/${Date.now()}_${file.name}`

    const { error } = await supabase.storage
      .from("documents")
      .upload(filePath, file)

    if (error) throw error

    return filePath
  }

  const handleSubmit = async () => {
    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      const missingFile = requiredDocuments.find(({ key }) => !files[key])

      if (missingFile) {
        throw new Error("Please upload all required documents first")
      }

      if (!currentRole || currentRole === "admin") {
        throw new Error("This account does not require onboarding documents")
      }

      if (requiredDocuments.length === 0) {
        throw new Error("No document configuration found for this role")
      }

      const { data } = await supabase.auth.getUser()
      const userId = data.user.id

      const uploadedEntries = await Promise.all(
        requiredDocuments.map(async ({ key, folder, column }) => {
          const path = await uploadFile(files[key], folder)
          return [column, path]
        })
      )

      const payload = Object.fromEntries(uploadedEntries)

      const { error } = await supabase
        .from("profiles")
        .update({
          ...payload,
          status: APPROVAL_STATUS.SUBMITTED,
        })
        .eq("id", userId)

      if (error) throw error

      await refreshUser()
      navigate("/waiting-approval")
    } catch (err) {
      setFeedback({
        tone: "error",
        message: err.message || "Failed to submit onboarding documents.",
      })
    } finally {
      setLoading(false)
    }
  }

  const uploadGrid = (
    <div className="mt-6 grid gap-4">
      {requiredDocuments.map(({ key, label }) => (
        <UploadBox
          key={key}
          label={label}
          file={files[key]}
          onChange={(file) => handleFileChange(key, file)}
        />
      ))}
    </div>
  )

  if (currentRole === "procurement") {
    return (
      <ProcurementLayout>
        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
              Procurement Onboarding
            </p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight text-slate-900">
              Welcome, {getRoleLabel(currentRole)}.
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-slate-500">
              Upload your account verification document so your workspace can be activated for procurement operations.
            </p>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-700">
                Account created
              </div>
              <div className="rounded-2xl bg-sky-50 p-4 text-sm text-sky-700">
                Upload required document
              </div>
              <div className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-500">
                Waiting approval
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-xl font-semibold text-slate-900">Required Document</p>
            <p className="mt-2 text-sm text-slate-500">
              Submit your employee ID or assignment letter to unlock the procurement portal.
            </p>
            <NoticeBanner
              message={feedback.message}
              tone={feedback.tone || "info"}
              onClose={() => setFeedback({ tone: "", message: "" })}
              className="mt-4"
            />
            {uploadGrid}
            <div className="mt-6 max-w-xs">
              <Button onClick={handleSubmit} loading={loading}>
                Submit Documents
              </Button>
            </div>
          </div>
        </div>
      </ProcurementLayout>
    )
  }

  const isVendor = currentRole === "vendor"

  return (
    <PortalLayout
      brand={isVendor ? "Vendor Workspace" : "Driver Workspace"}
      accountLabel="Onboarding"
      menu={isVendor ? VENDOR_MENU : DRIVER_MENU}
    >
      <div className="space-y-6">
        <div className="overflow-hidden rounded-[32px] bg-white shadow-sm ring-1 ring-slate-100">
          <div
            className="relative min-h-[220px] bg-cover bg-center"
            style={{ backgroundImage: `url(${isVendor ? truckImage : routeImage})` }}
          >
            <div className="absolute inset-0 bg-slate-900/35" />
            <div className="relative p-6 lg:p-8">
              <div className="max-w-2xl rounded-[28px] bg-white/95 p-6 shadow-xl backdrop-blur">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
                  Onboarding
                </p>
                <p className="mt-3 text-3xl font-semibold text-slate-900 lg:text-4xl">
                  Welcome {getRoleLabel(currentRole)}
                </p>
                <p className="mt-3 text-sm text-slate-500 lg:text-base">
                  Complete your required documents to continue to the full workspace.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
            <p className="text-2xl font-semibold text-slate-800">
            {isVendor ? "Vendor Account Setup" : "Driver Account Setup"}
            </p>
            <p className="mt-3 text-sm text-slate-500 lg:text-base">
              {isVendor
                ? "Upload compliance documents so your vendor workspace can be reviewed."
                : "Upload your SIM so your driver account can be reviewed and activated."}
            </p>

            <div className="mt-6 grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-2xl bg-emerald-50 px-4 py-4 font-medium text-emerald-700">
                1. Account created
              </div>
              <div className="rounded-2xl bg-sky-50 px-4 py-4 font-medium text-sky-700">
                2. Upload required documents
              </div>
              <div className="rounded-2xl bg-slate-100 px-4 py-4 font-medium text-slate-500">
                3. Waiting approval
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-lg font-semibold text-slate-800">Required Documents</p>
            <NoticeBanner
              message={feedback.message}
              tone={feedback.tone || "info"}
              onClose={() => setFeedback({ tone: "", message: "" })}
              className="mt-4"
            />
            {uploadGrid}
            <div className="mt-6 max-w-xs">
              <Button onClick={handleSubmit} loading={loading}>
                Submit Documents
              </Button>
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  )
}

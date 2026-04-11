import { useNavigate } from "react-router-dom"
import { useAuth } from "../../context/AuthContext"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import PortalLayout from "../../components/layout/PortalLayout"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import routeImage from "../../assets/images/route.jpg"
import truckImage from "../../assets/images/truck.jpg"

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

export default function WaitingApproval() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const role = getEffectiveRole(user)
  const isVendor = role === "vendor"
  const isProcurement = role === "procurement"

  if (isProcurement) {
    return (
      <ProcurementLayout>
        <div className="mx-auto max-w-4xl rounded-[32px] bg-white p-8 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            Waiting Approval
          </p>
          <h1 className="mt-4 text-4xl font-semibold text-slate-900">
            Welcome {getRoleLabel(role)}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-500">
            Your verification document has been submitted successfully. The admin team will review it before your procurement workspace is activated.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
              Account created
            </div>
            <div className="rounded-2xl bg-sky-50 p-4 text-sm font-medium text-sky-700">
              Document submitted
            </div>
            <div className="rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-700">
              Pending admin review
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="mt-8 rounded-2xl border border-teal-200 px-6 py-3 text-sm font-semibold text-teal-700 hover:bg-teal-50"
          >
            Back to Login
          </button>
        </div>
      </ProcurementLayout>
    )
  }

  return (
    <PortalLayout
      brand={isVendor ? "Vendor Workspace" : "Driver Workspace"}
      accountLabel="Pending Review"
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
                  Waiting Approval
                </p>
                <p className="mt-3 text-3xl font-semibold text-slate-900 lg:text-4xl">
                  Welcome {getRoleLabel(role)}
                </p>
                <p className="mt-3 text-sm leading-6 text-slate-500 lg:text-base">
                  Your documents have been submitted and are currently under review by the admin team.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
            <p className="text-xl font-semibold text-slate-900">Review Progress</p>
            <div className="mt-6 grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-2xl bg-emerald-50 px-4 py-4 font-medium text-emerald-700">
                Account created
              </div>
              <div className="rounded-2xl bg-sky-50 px-4 py-4 font-medium text-sky-700">
                Documents submitted
              </div>
              <div className="rounded-2xl bg-amber-50 px-4 py-4 font-medium text-amber-700">
                Pending admin review
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-lg font-semibold text-slate-800">What happens next?</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 p-4">
                The admin will verify your submitted documents against your role requirements.
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                Once approved, you&apos;ll automatically access your full {getRoleLabel(role).toLowerCase()} workspace.
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="mt-6 w-full rounded-2xl border border-teal-200 px-4 py-3 text-sm font-semibold text-teal-700 hover:bg-teal-50"
            >
              Back to Login
            </button>
          </div>
        </div>
      </div>
    </PortalLayout>
  )
}

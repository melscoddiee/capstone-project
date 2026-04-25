import { useNavigate } from "react-router-dom"
import { useAuth } from "../../context/AuthContext"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import PortalLayout from "../../components/layout/PortalLayout"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { usePreferences } from "../../hooks/usePreferences"
import routeImage from "../../assets/images/route.jpg"
import truckImage from "../../assets/images/truck.jpg"

export default function WaitingApproval() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = usePreferences()
  const role = getEffectiveRole(user)
  const isVendor = role === "vendor"
  const isProcurement = role === "procurement"
  const roleLabel = t(`role.${role || "user"}`, getRoleLabel(role))
  const driverMenu = [
    {
      labelKey: "common.dashboard",
      label: "Dashboard",
      path: "/driver/dashboard",
    },
    { labelKey: "common.route", label: "Route" },
    { labelKey: "common.history", label: "History" },
    { labelKey: "common.notifications", label: "Notifications" },
    { labelKey: "common.profile", label: "Profile" },
  ]
  const vendorMenu = [
    {
      labelKey: "common.dashboard",
      label: "Dashboard",
      path: "/vendor/dashboard",
    },
    { labelKey: "waiting.vendor_profile", label: "Vendor Profile" },
    { labelKey: "waiting.document_upload", label: "Document Upload" },
    { labelKey: "waiting.evaluation_results", label: "Evaluation Results" },
    { labelKey: "waiting.analytics", label: "Analytics" },
    { labelKey: "common.notifications", label: "Notifications" },
  ]

  if (isProcurement) {
    return (
      <ProcurementLayout>
        <div className="mx-auto max-w-4xl rounded-[32px] bg-white p-8 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            {t("waiting.title", "Waiting Approval")}
          </p>
          <h1 className="mt-4 text-4xl font-semibold text-slate-900">
            {t("waiting.welcome", "Welcome {role}", { role: roleLabel })}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-500">
            {t(
              "waiting.procurement_message",
              "Your verification document has been submitted successfully. The admin team will review it before your procurement workspace is activated."
            )}
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
              {t("waiting.account_created", "Account created")}
            </div>
            <div className="rounded-2xl bg-sky-50 p-4 text-sm font-medium text-sky-700">
              {t("waiting.document_submitted", "Document submitted")}
            </div>
            <div className="rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-700">
              {t("waiting.pending_admin_review", "Pending admin review")}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="mt-8 rounded-2xl border border-teal-200 px-6 py-3 text-sm font-semibold text-teal-700 hover:bg-teal-50"
          >
            {t("waiting.back_to_login", "Back to Login")}
          </button>
        </div>
      </ProcurementLayout>
    )
  }

  return (
    <PortalLayout
      brand={t(
        isVendor ? "portal.vendor_workspace" : "portal.driver_workspace",
        isVendor ? "Vendor Workspace" : "Driver Workspace"
      )}
      accountLabel={t("common.pending_review", "Pending Review")}
      menu={isVendor ? vendorMenu : driverMenu}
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
                  {t("waiting.title", "Waiting Approval")}
                </p>
                <p className="mt-3 text-3xl font-semibold text-slate-900 lg:text-4xl">
                  {t("waiting.welcome", "Welcome {role}", { role: roleLabel })}
                </p>
                <p className="mt-3 text-sm leading-6 text-slate-500 lg:text-base">
                  {t(
                    "waiting.portal_message",
                    "Your documents have been submitted and are currently under review by the admin team."
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
            <p className="text-xl font-semibold text-slate-900">
              {t("waiting.review_progress", "Review Progress")}
            </p>
            <div className="mt-6 grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-2xl bg-emerald-50 px-4 py-4 font-medium text-emerald-700">
                {t("waiting.account_created", "Account created")}
              </div>
              <div className="rounded-2xl bg-sky-50 px-4 py-4 font-medium text-sky-700">
                {t("waiting.documents_submitted", "Documents submitted")}
              </div>
              <div className="rounded-2xl bg-amber-50 px-4 py-4 font-medium text-amber-700">
                {t("waiting.pending_admin_review", "Pending admin review")}
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <p className="text-lg font-semibold text-slate-800">
              {t("waiting.next_steps", "What happens next?")}
            </p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 p-4">
                {t(
                  "waiting.verify_documents",
                  "The admin will verify your submitted documents against your role requirements."
                )}
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                {t(
                  "waiting.access_workspace",
                  "Once approved, you'll automatically access your full {role} workspace.",
                  { role: roleLabel.toLowerCase() }
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="mt-6 w-full rounded-2xl border border-teal-200 px-4 py-3 text-sm font-semibold text-teal-700 hover:bg-teal-50"
            >
              {t("waiting.back_to_login", "Back to Login")}
            </button>
          </div>
        </div>
      </div>
    </PortalLayout>
  )
}

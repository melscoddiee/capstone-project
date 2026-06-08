import { useAuth } from "../../hooks/useAuth"
import PortalLayout from "../../components/layout/PortalLayout"

const VENDOR_MENU = [
  { label: "Dashboard", path: "/vendor/dashboard" },
  { label: "Vendor Profile" },
  { label: "Document Upload" },
  { label: "Evaluation Results" },
  { label: "Analytics" },
  { label: "Notifications" },
]

function MetricCard({ title, value, badge, accent }) {
  return (
    <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
        <div className="flex items-start justify-between gap-4">
        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-semibold ${accent}`}>
          +
        </div>
        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-600">
          {badge}
        </span>
      </div>
      <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{title}</p>
      <p className="mt-3 text-4xl font-semibold text-slate-900 dark:text-white">{value}</p>
    </div>
  )
}

export default function VendorDashboard() {
  const { user } = useAuth()

  return (
    <PortalLayout
      brand="Waste4Change Operations"
      accountLabel="Manager Account"
      menu={VENDOR_MENU}
    >
      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-8 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Vendor Portal
                </p>
                <h1 className="mt-3 text-4xl font-semibold leading-tight text-slate-900 dark:text-white">
                  Welcome back,
                  <br />
                  {user?.company_name || user?.full_name || "Vendor Partner"}!
                </h1>
                <p className="mt-4 max-w-xl text-lg text-slate-500 dark:text-slate-400">
                  Here&apos;s an overview of your vendor account, document submission progress, and recent evaluation readiness.
                </p>
              </div>

              <div className="rounded-[28px] border border-emerald-100 bg-emerald-50 px-6 py-5 text-center dark:border-emerald-300/70 dark:bg-transparent">
                <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
                  Account
                </p>
                <p className="mt-1 text-2xl font-semibold text-emerald-700">Verified</p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <MetricCard
              title="Documents Submitted"
              value="8 / 10"
              badge="Pending Review"
              accent="bg-teal-50 text-teal-600"
            />
            <MetricCard
              title="Compliance Score"
              value="94 / 100"
              badge="Verified"
              accent="bg-lime-50 text-lime-600"
            />
            <MetricCard
              title="Latest Evaluation"
              value="Grade A"
              badge="Excellent"
              accent="bg-blue-50 text-blue-600"
            />
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">Account Snapshot</p>
            <div className="mt-5 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Company Name</span>
                <span className="font-medium text-slate-900">{user?.company_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Username</span>
                <span className="font-medium text-slate-900">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700/70 dark:bg-slate-950">
                <span>Site Coverage</span>
                <span className="font-medium capitalize text-slate-900">{user?.site || "-"}</span>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-200/80 bg-white p-6 shadow-sm ring-0 dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <p className="text-lg font-semibold text-slate-900 dark:text-white">Next Steps</p>
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
                Complete any missing company compliance documents before the next evaluation cycle.
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-700/70 dark:bg-slate-950 dark:text-slate-400">
                Review the evaluation summary and prepare updated supporting documents for procurement review.
              </div>
            </div>
          </div>
        </div>
      </div>
    </PortalLayout>
  )
}

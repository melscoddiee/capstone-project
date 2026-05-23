import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import AdminLayout from "../../components/layout/AdminLayout"

export default function AdminOperationalPage({
  eyebrow = "Operations",
  title,
  description,
  icon = "dashboard",
  primaryAction,
  secondaryAction,
  focusItems = [],
}) {
  const navigate = useNavigate()

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase text-teal-600">{eyebrow}</p>
              <h1 className="mt-3 text-3xl font-semibold text-slate-900">{title}</h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                {description}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <DashboardIcon name={icon} className="h-6 w-6" />
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm font-semibold uppercase text-slate-400">Role Scope</p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Admin manages operational readiness, user coordination, document verification, and logistics workflow access.
            </p>
          </div>
          <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm font-semibold uppercase text-slate-400">Procurement Boundary</p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Advanced vendor evaluation intelligence remains in the procurement workspace.
            </p>
          </div>
          <div className="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm font-semibold uppercase text-slate-400">Workflow State</p>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Use the action buttons below to continue with the relevant operational module.
            </p>
          </div>
        </div>

        <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <p className="text-xl font-semibold text-slate-900">Operational Focus</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {focusItems.map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50 p-4">
                <DashboardIcon name="check" className="mt-0.5 h-5 w-5 text-teal-700" />
                <p className="text-sm leading-6 text-slate-600">{item}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {primaryAction ? (
              <button
                type="button"
                onClick={() => navigate(primaryAction.path)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <DashboardIcon name={primaryAction.icon || "chevronRight"} className="h-4 w-4" />
                {primaryAction.label}
              </button>
            ) : null}
            {secondaryAction ? (
              <button
                type="button"
                onClick={() => navigate(secondaryAction.path)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                <DashboardIcon name={secondaryAction.icon || "chevronRight"} className="h-4 w-4" />
                {secondaryAction.label}
              </button>
            ) : null}
          </div>
        </section>
      </div>
    </AdminLayout>
  )
}

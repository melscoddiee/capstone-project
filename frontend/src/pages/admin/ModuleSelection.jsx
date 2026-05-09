import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import AdminLayout from "../../components/layout/AdminLayout"
import routeImage from "../../assets/images/route.jpg"

function ModuleCard({ eyebrow, title, description, icon, image, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-lg bg-white p-6 text-left shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-teal-200"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase text-teal-600">{eyebrow}</p>
          <h2 className="mt-3 text-2xl font-semibold text-slate-900">{title}</h2>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
      {image ? (
        <img
          src={image}
          alt={title}
          className="mt-6 h-44 w-full rounded-lg object-cover transition group-hover:scale-[1.01]"
        />
      ) : null}
    </button>
  )
}


export default function ModuleSelection() {
  const navigate = useNavigate()

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Admin Control Center</h1>
          <p className="mt-2 max-w-2xl text-slate-500">
            Admin is the centralized operational role for user governance, vendor verification, driver coordination, pickup operations, and route workflow access.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <ModuleCard
            eyebrow="Operations"
            title="Route Workflow"
            description="Access route planning, monitoring, pickup coordination, and operational reports."
            icon="activity"
            image={routeImage}
            onClick={() => navigate("/admin/dashboard")}
          />
          <ModuleCard
            eyebrow="Verification"
            title="Vendor Verification"
            description="Review vendor submissions, legal readiness, and document verification status."
            icon="building"
            onClick={() => navigate("/admin/account/vendor")}
          />
          <ModuleCard
            eyebrow="Governance"
            title="Account Management"
            description="Approve and coordinate admin, driver, and procurement staff accounts."
            icon="users"
            onClick={() => navigate("/admin/account/driver")}
          />
        </div>

        <section className="rounded-lg border border-sky-100 bg-sky-50 p-5 text-sm leading-6 text-sky-700">
          <p className="font-semibold text-sky-900">Procurement Boundary</p>
          <p className="mt-2">
            Advanced vendor evaluation intelligence is intentionally reserved for procurement.
          </p>
        </section>
      </div>
    </AdminLayout>
  )
}

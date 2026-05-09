import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import AdminLayout from "../../components/layout/AdminLayout"
import truckImage from "../../assets/images/truck.jpg"

function ActionCard({ icon, title, description, action, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-white p-5 text-left shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-teal-200"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
        <DashboardIcon name={icon} className="h-5 w-5" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
      <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-teal-700">
        {action}
        <DashboardIcon name="chevronRight" className="h-4 w-4" />
      </p>
    </button>
  )
}

export default function AdminDashboard() {
  const navigate = useNavigate()

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-100">
          <div className="grid gap-0 lg:grid-cols-[1fr_380px]">
            <div className="p-8">
              <p className="text-sm font-semibold uppercase text-teal-600">Admin Operations</p>
              <h1 className="mt-3 text-4xl font-semibold leading-tight text-slate-900">
                Centralized operational management
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Manage users, drivers, vendor verification, pickup operations, and logistics workflows. Procurement remains the dedicated role for advanced vendor evaluation.
              </p>
            </div>
            <img src={truckImage} alt="Logistics operations" className="h-full min-h-64 w-full object-cover" />
          </div>
        </section>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          <ActionCard
            icon="building"
            title="Vendor Verification"
            description="Review vendor submissions and approval status without exposing procurement scoring."
            action="Open verification"
            onClick={() => navigate("/admin/account/vendor")}
          />
          <ActionCard
            icon="users"
            title="Driver Coordination"
            description="Manage driver account readiness and operational coordination."
            action="Open drivers"
            onClick={() => navigate("/admin/driver")}
          />
          <ActionCard
            icon="clipboard"
            title="Pickup Operations"
            description="Coordinate pickup workflow and operational follow-up."
            action="Open pickups"
            onClick={() => navigate("/admin/pickup")}
          />
          <ActionCard
            icon="activity"
            title="Route Workflow"
            description="Access route planning, monitoring, and operational summaries."
            action="Open routes"
            onClick={() => navigate("/admin/route")}
          />
        </div>

        <section className="rounded-lg border border-sky-100 bg-sky-50 p-5 text-sm leading-6 text-sky-700">
          <p className="font-semibold text-sky-900">Role Boundary</p>
          <p className="mt-2">
            Admin is intentionally lightweight and operational. Advanced vendor evaluation intelligence belongs only to procurement.
          </p>
        </section>
      </div>
    </AdminLayout>
  )
}

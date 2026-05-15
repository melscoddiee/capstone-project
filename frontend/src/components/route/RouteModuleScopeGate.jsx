import { useNavigate } from "react-router-dom"

import AdminLayout from "../layout/AdminLayout"
import {
  canAccessEcoBaliRouteModule,
  formatSiteLabel,
} from "../../utils/authFlow"

export default function RouteModuleScopeGate({ user, children }) {
  const navigate = useNavigate()

  if (canAccessEcoBaliRouteModule(user)) {
    return children
  }

  return (
    <AdminLayout>
      <section className="mx-auto max-w-4xl rounded-[32px] border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-white p-8 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-amber-100">
        <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
          EcoBali Pilot Scope
        </span>
        <h1 className="mt-4 text-3xl font-semibold text-slate-900">
          Route optimization is currently limited to EcoBali.
        </h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600">
          This operational route module is intentionally scoped to the EcoBali business site for
          the current implementation and evaluation. Your account is assigned to{" "}
          <span className="font-semibold text-slate-900">{formatSiteLabel(user?.site)}</span>, so
          optimization, monitoring, and route reporting are disabled here to avoid cross-site
          assumptions and misleading output.
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
          The multi-site account structure remains available at the system level, but the route
          workflow, seeded data, and validation scope in this project are only prepared for
          EcoBali.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/admin", { replace: true })}
            className="inline-flex items-center justify-center rounded-2xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
          >
            Back to Modules
          </button>
          <button
            type="button"
            onClick={() => navigate("/admin/profile")}
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            Open Profile
          </button>
        </div>
      </section>
    </AdminLayout>
  )
}

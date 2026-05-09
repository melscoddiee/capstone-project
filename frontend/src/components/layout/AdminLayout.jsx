import { useLocation, useNavigate } from "react-router-dom"

import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import DashboardIcon from "./DashboardIcon"
import Sidebar, { ADMIN_MENU, isActivePath } from "./Sidebar"

export default function AdminLayout({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const role = getEffectiveRole(user)
  const displayName = user?.full_name || user?.username || "Admin User"

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />

      <div className="min-w-0 flex-1">
        <div className="border-b border-slate-200 bg-white px-4 py-4 shadow-sm lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              aria-label="Go back"
            >
              <DashboardIcon name="arrowLeft" className="h-4 w-4" />
            </button>
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              <p className="text-xs font-semibold uppercase text-teal-700">{getRoleLabel(role)}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white"
              aria-label="Logout"
            >
              <DashboardIcon name="logout" className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {ADMIN_MENU.filter((item) => item.path).map((item) => {
              const active = isActivePath(location.pathname, item.path)

              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-teal-600 text-white"
                      : "bg-teal-50 text-teal-700 hover:bg-teal-100"
                  }`}
                >
                  <DashboardIcon name={item.icon} className="h-4 w-4" />
                  {item.title}
                </button>
              )
            })}
          </div>
        </div>

        <main className="p-5 lg:p-6 xl:p-7">{children}</main>
      </div>
    </div>
  )
}

import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import DashboardIcon from "./DashboardIcon"

const MENU = [
  { title: "Dashboard", path: "/procurement/dashboard", icon: "dashboard", match: ["/procurement/dashboard"] },
  { title: "Vendor Registry", path: "/procurement/vendors", icon: "building", match: ["/procurement/vendors"] },
  {
    title: "Vendor Evaluation",
    path: "/procurement/evaluation",
    icon: "clipboard",
    match: ["/procurement/evaluation", "/procurement/evaluations"],
  },
  {
    title: "Analytics",
    path: "/procurement/analytics",
    icon: "barChart",
    match: ["/procurement/analytics", "/procurement/ranking", "/procurement/recommendations", "/procurement/history"],
  },
  {
    title: "Criteria",
    path: "/procurement/evaluation-criteria",
    icon: "shield",
    match: ["/procurement/evaluation-criteria"],
  },
  { title: "Profile", path: "/procurement/profile", icon: "user", match: ["/procurement/profile"] },
]

export default function ProcurementLayout({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [hovering, setHovering] = useState(false)
  const role = getEffectiveRole(user)
  const displayName = user?.full_name || user?.username || "Procurement Team"
  const expanded = !collapsed || hovering
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((item) => item.charAt(0))
    .join("")
    .toUpperCase()

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900 lg:flex">
      <aside
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        className={`hidden border-r border-teal-700/20 bg-[#1F6F78] px-4 py-5 text-white shadow-xl shadow-slate-200/70 transition-all duration-300 ease-out lg:flex lg:min-h-screen lg:flex-col ${
          expanded ? "w-72" : "w-20"
        }`}
      >
        <div className={`flex items-center gap-3 ${expanded ? "justify-between" : "justify-center"}`}>
          <div className="flex min-w-0 items-center gap-3">
            <img src={logo} alt="Waste4Change" className="h-11 w-11 rounded-lg object-cover" />
            {expanded ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Vendor DSS</p>
                <p className="text-xs text-white/65">Procurement workspace</p>
              </div>
            ) : null}
          </div>

          {expanded ? (
            <button
              type="button"
              onClick={() => setCollapsed((current) => !current)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/80 transition hover:bg-white/10 hover:text-white"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <DashboardIcon name={collapsed ? "chevronRight" : "menu"} className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="sr-only"
            >
              Expand sidebar
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(-1)}
          className={`mt-6 inline-flex items-center rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white ${
            expanded ? "w-full justify-start gap-3" : "w-11 justify-center"
          }`}
          title="Back"
        >
          <DashboardIcon name="arrowLeft" className="h-4 w-4" />
          {expanded ? <span>Back</span> : null}
        </button>

        <div className="mt-8 flex-1 space-y-2">
          {expanded ? (
            <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-white/55">
              Procurement
            </p>
          ) : null}

          {MENU.map((item) => {
            const active = (item.match || [item.path]).some((path) => location.pathname.startsWith(path))

            return (
              <button
                key={item.title}
                type="button"
                onClick={() => navigate(item.path)}
                title={item.title}
                className={`group flex w-full items-center rounded-lg px-3 py-3 text-left text-[15px] font-medium transition ${
                  expanded ? "gap-3" : "justify-center"
                } ${
                  active
                    ? "bg-white text-[#1F6F78] shadow-lg shadow-black/10"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <DashboardIcon name={item.icon} className="h-5 w-5" />
                {expanded ? <span className="truncate">{item.title}</span> : null}
              </button>
            )
          })}
        </div>

        <div className={`mt-6 rounded-lg border border-white/15 bg-white/10 ${expanded ? "p-4" : "p-2"}`}>
          <div className={`flex items-center ${expanded ? "gap-3" : "justify-center"}`}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#1F6F78]">
              {initials || "P"}
            </div>
            {expanded ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{displayName}</p>
                <p className="mt-1 text-xs font-semibold uppercase text-white/70">
                  {getRoleLabel(role)}
                </p>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className={`mt-4 inline-flex items-center justify-center rounded-lg bg-white px-3 py-2 text-sm font-semibold text-[#1F6F78] transition hover:bg-teal-50 ${
              expanded ? "w-full gap-2" : "w-full"
            }`}
            title="Logout"
          >
            <DashboardIcon name="logout" className="h-4 w-4" />
            {expanded ? <span>Logout</span> : null}
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="border-b border-slate-200 bg-white px-4 py-4 shadow-sm lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src={logo} alt="Waste4Change" className="h-10 w-20 object-contain" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Procurement Workspace</p>
                <p className="text-xs text-slate-400">{displayName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              aria-label="Go back"
            >
              <DashboardIcon name="arrowLeft" className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {MENU.map((item) => {
              const active = (item.match || [item.path]).some((path) => location.pathname.startsWith(path))

              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${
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
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              <DashboardIcon name="logout" className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  )
}

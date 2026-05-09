import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import DashboardIcon from "./DashboardIcon"

export const ADMIN_MENU = [
  { section: "Workspace" },
  { title: "Control Center", path: "/admin", icon: "dashboard" },
  { title: "Operations Dashboard", path: "/admin/dashboard", icon: "activity" },
  { title: "Profile", path: "/admin/profile", icon: "user" },
  { section: "Operations" },
  { title: "Pickup Operations", path: "/admin/pickup", icon: "clipboard" },
  { title: "Route Optimization", path: "/admin/route", icon: "activity" },
  { title: "Route Monitoring", path: "/admin/monitoring", icon: "barChart" },
  { title: "Route Summary", path: "/admin/report-route", icon: "file" },
  { title: "Issue Summary", path: "/admin/report-issue", icon: "alert" },
  { section: "Resources" },
  { title: "Driver Management", path: "/admin/driver", icon: "users" },
  { title: "Vehicle Management", path: "/admin/vehicle", icon: "shield" },
  { section: "Account Management" },
  { title: "Vendor Verification", path: "/admin/account/vendor", icon: "building" },
  { title: "Admin Accounts", path: "/admin/account/admin", icon: "shield" },
  { title: "Driver Accounts", path: "/admin/account/driver", icon: "users" },
  { title: "Procurement Staff", path: "/admin/account/procurement", icon: "clipboard" },
]

export function isActivePath(currentPath, itemPath) {
  if (!itemPath) {
    return false
  }

  if (itemPath === "/admin") {
    return currentPath === itemPath
  }

  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`)
}

export default function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [hovering, setHovering] = useState(false)
  const expanded = !collapsed || hovering
  const role = getEffectiveRole(user)
  const displayName = user?.full_name || user?.username || "Admin User"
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
    <aside
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      className={`hidden min-h-screen flex-col border-r border-teal-700/20 bg-[#1F6F78] px-4 py-5 text-white shadow-xl shadow-slate-200/70 transition-all duration-300 ease-out lg:flex ${
        expanded ? "w-72" : "w-20"
      }`}
    >
      <div className={`flex items-center gap-3 ${expanded ? "justify-between" : "justify-center"}`}>
        <div className="flex min-w-0 items-center gap-3">
          <img src={logo} alt="Waste4Change" className="h-11 w-11 rounded-lg object-cover" />
          {expanded ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Operations Hub</p>
              <p className="text-xs text-white/65">Admin workspace</p>
            </div>
          ) : null}
        </div>

        {expanded ? (
          <button
            type="button"
            onClick={() => setCollapsed((current) => !current)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/85 transition hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <DashboardIcon name={collapsed ? "chevronRight" : "menu"} className="h-4 w-4" />
          </button>
        ) : null}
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

      <div className="mt-8 flex-1 overflow-y-auto">
        {ADMIN_MENU.map((item, index) => {
          if (item.section) {
            if (!expanded) {
              return <div key={`${item.section}-${index}`} className="my-4 border-t border-white/10" />
            }

            return (
              <p
                key={`${item.section}-${index}`}
                className="mb-2 mt-6 px-3 text-xs font-semibold uppercase tracking-wide text-white/55 first:mt-0"
              >
                {item.section}
              </p>
            )
          }

          const active = isActivePath(location.pathname, item.path)

          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              title={item.title}
              className={`mb-2 flex w-full items-center rounded-lg px-3 py-3 text-left text-[15px] font-medium transition ${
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
            {initials || "A"}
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
          className={`mt-4 inline-flex w-full items-center justify-center rounded-lg bg-white px-3 py-2 text-sm font-semibold text-[#1F6F78] transition hover:bg-teal-50 ${
            expanded ? "gap-2" : ""
          }`}
          title="Logout"
        >
          <DashboardIcon name="logout" className="h-4 w-4" />
          {expanded ? <span>Logout</span> : null}
        </button>
      </div>
    </aside>
  )
}

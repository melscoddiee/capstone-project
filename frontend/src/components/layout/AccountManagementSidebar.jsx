import { useEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"

import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { getEffectiveRole } from "../../utils/authFlow"

function SidebarToggleIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4">
      <path
        d="M3.5 5.25A.75.75 0 0 1 4.25 4.5h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25A.75.75 0 0 1 3.5 10Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Z"
        fill="currentColor"
      />
    </svg>
  )
}

function buildMenu(role) {
  const baseMenu = [
    {
      title: "Dashboard",
      path: "/admin/account",
      isActive: (pathname) => pathname === "/admin/account",
    },
    { section: "Account Management" },
  ]

  if (role === "admin_operational") {
    return [
      ...baseMenu,
      {
        title: "Driver",
        path: "/admin/account/driver",
        isActive: (pathname) => pathname.startsWith("/admin/account/driver"),
      },
    ]
  }

  return [
    ...baseMenu,
    {
      title: "Super Admin",
      path: "/admin/account/super_admin",
      isActive: (pathname) => pathname.startsWith("/admin/account/super_admin"),
    },
    {
      title: "Admin Operational",
      path: "/admin/account/admin_operational",
      isActive: (pathname) => pathname.startsWith("/admin/account/admin_operational"),
    },
    {
      title: "Driver",
      path: "/admin/account/driver",
      isActive: (pathname) => pathname.startsWith("/admin/account/driver"),
    },
    {
      title: "Vendor",
      path: "/admin/account/vendor",
      isActive: (pathname) => pathname.startsWith("/admin/account/vendor"),
    },
    {
      title: "Procurement Staff",
      path: "/admin/account/procurement_staff",
      isActive: (pathname) => pathname.startsWith("/admin/account/procurement_staff"),
    },
  ]
}

export function AccountSidebarOpenButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
      aria-label="Open Sidebar"
      title="Open Sidebar"
    >
      <SidebarToggleIcon />
    </button>
  )
}

export default function AccountManagementSidebar({ collapsed = false, onToggle }) {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)
  const { user } = useAuth()
  const role = getEffectiveRole(user)
  const menu = buildMenu(role)
  const [hoverOpen, setHoverOpen] = useState(false)
  const isExpanded = !collapsed || hoverOpen

  useEffect(() => {
    const container = menuRef.current
    if (!container || !isExpanded) return

    const savedPosition = window.sessionStorage.getItem("account-sidebar-scroll")
    if (savedPosition) {
      container.scrollTop = Number(savedPosition)
    }

    const handleScroll = () => {
      window.sessionStorage.setItem("account-sidebar-scroll", String(container.scrollTop))
    }

    container.addEventListener("scroll", handleScroll)
    return () => {
      container.removeEventListener("scroll", handleScroll)
    }
  }, [isExpanded])

  return (
    <aside
      onMouseEnter={() => {
        if (collapsed) setHoverOpen(true)
      }}
      onMouseLeave={() => {
        if (collapsed) setHoverOpen(false)
      }}
      className={`sticky top-0 hidden h-screen shrink-0 overflow-hidden bg-[#1f6c78] text-white transition-all duration-300 lg:flex lg:flex-col ${
        isExpanded ? "w-60 border-r border-black/5" : "w-6 border-r border-black/5"
      }`}
    >
      {!isExpanded && (
        <div className="flex h-full w-6 items-center justify-center">
          <div
            className="h-16 w-1.5 rounded-full bg-white/35 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
            aria-hidden="true"
          />
        </div>
      )}

      <div
        className={`flex h-full min-w-[240px] flex-col transition-opacity duration-200 ${
          isExpanded ? "opacity-100" : "pointer-events-none opacity-0"
        } px-4 py-5`}
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex-1">
            <img src={logo} alt="logo" className="h-14 w-24 object-contain" />
          </div>
          <button
            type="button"
            onClick={() => {
              setHoverOpen(false)
              onToggle()
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
            aria-label={collapsed ? "Open Sidebar" : "Hide Sidebar"}
            title={collapsed ? "Open Sidebar" : "Hide Sidebar"}
          >
            <SidebarToggleIcon />
          </button>
        </div>

        <div ref={menuRef} className="flex-1 overflow-y-auto pr-1">
          {menu.map((item, index) => {
            if (item.section) {
              return (
                <p
                  key={`${item.section}-${index}`}
                  className="mb-2 mt-5 px-2 text-[11px] uppercase tracking-[0.2em] text-white/55 first:mt-0"
                >
                  {item.section}
                </p>
              )
            }

            const isActive = item.isActive(location.pathname)

            return (
              <div
                key={item.title}
                onClick={() => navigate(item.path)}
                className={`group mb-1 flex cursor-pointer items-center rounded-2xl px-3 py-2.5 transition-all duration-200 ${
                  isActive
                    ? "bg-white text-[#1f6c78] shadow-lg shadow-black/10"
                    : "text-white/90 hover:bg-white/10"
                }`}
              >
                <span className="text-sm font-medium leading-5 tracking-wide">
                  {item.title}
                </span>
              </div>
            )
          })}
        </div>

        <div className="mt-4 px-2 text-xs uppercase tracking-[0.2em] text-white/45">
          @waste2026
        </div>
      </div>
    </aside>
  )
}

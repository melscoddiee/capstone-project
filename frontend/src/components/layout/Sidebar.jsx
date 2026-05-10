import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import { getEffectiveRole } from "../../utils/authFlow"

const SECTION_STORAGE_KEY = "admin-sidebar-sections"

function SidebarCollapseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4">
      <path
        d="M3.5 5.25A.75.75 0 0 1 4.25 4.5h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25A.75.75 0 0 1 3.5 10Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Z"
        fill="currentColor"
      />
    </svg>
  )
}

function SidebarOpenIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4">
      <path
        d="M3.5 5.25A.75.75 0 0 1 4.25 4.5h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25A.75.75 0 0 1 3.5 10Zm0 4.75a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 0 1.5H4.25a.75.75 0 0 1-.75-.75Z"
        fill="currentColor"
      />
    </svg>
  )
}

function ChevronIcon({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.12l3.71-3.9a.75.75 0 1 1 1.08 1.04l-4.25 4.47a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06"
        fill="currentColor"
      />
    </svg>
  )
}

function buildDefaultSections() {
  return {
    operations: true,
    resources: true,
    reports: true,
    settings: true,
  }
}

export default function Sidebar({ collapsed = false, onToggle }) {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)
  const { t } = usePreferences()
  const { user } = useAuth()
  const [hoverOpen, setHoverOpen] = useState(false)
  const isExpanded = !collapsed || hoverOpen
  const role = getEffectiveRole(user)
  const isSuperAdmin = role === "super_admin"

  const standaloneItems = useMemo(
    () =>
      [
        isSuperAdmin ? { title: "Module Options", path: "/admin" } : null,
        { title: t("admin.menu_dashboard", "Dashboard"), path: "/admin/dashboard" },
        !isSuperAdmin ? { title: "Account Management", path: "/admin/account" } : null,
      ].filter(Boolean),
    [isSuperAdmin, t]
  )

  const sections = useMemo(
    () => [
      {
        key: "operations",
        title: t("admin.section_operations", "Operations"),
        items: [
          { title: t("admin.menu_pickup_data", "Pickup Data"), path: "/admin/pickup" },
          { title: t("admin.menu_route_optimization", "Route Optimization"), path: "/admin/route" },
          { title: t("admin.menu_route_monitoring", "Route Monitoring"), path: "/admin/monitoring" },
          { title: t("admin.menu_route_history", "Route History"), path: "/admin/history" },
        ],
      },
      {
        key: "resources",
        title: t("admin.section_resources", "Resources"),
        items: [
          { title: t("admin.menu_driver_management", "Driver Management"), path: "/admin/driver" },
          { title: t("admin.menu_vehicle_management", "Vehicle Management"), path: "/admin/vehicle" },
          { title: t("admin.menu_pickup_nodes", "Pickup Nodes"), path: "/admin/pickup-nodes" },
          { title: t("admin.menu_pickup_schedules", "Pickup Schedules"), path: "/admin/pickup-schedules" },
          { title: t("admin.menu_depot_management", "Depot Management"), path: "/admin/depots" },
        ],
      },
      {
        key: "reports",
        title: t("admin.section_reports", "Reports"),
        items: [
          { title: t("admin.menu_route_summary", "Route Summary"), path: "/admin/report-route" },
          { title: t("admin.menu_issue_summary", "Issue Summary"), path: "/admin/report-issue" },
        ],
      },
      {
        key: "settings",
        title: t("admin.section_settings", "Settings"),
        items: [
          { title: t("admin.menu_profile", "Profile"), path: "/admin/profile" },
        ],
      },
    ],
    [t]
  )

  const visibleSections = useMemo(() => sections, [sections])

  const [sectionState, setSectionState] = useState(() => {
    if (typeof window === "undefined") return buildDefaultSections()

    const saved = window.localStorage.getItem(SECTION_STORAGE_KEY)
    if (!saved) return buildDefaultSections()

    try {
      return { ...buildDefaultSections(), ...JSON.parse(saved) }
    } catch {
      return buildDefaultSections()
    }
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem(SECTION_STORAGE_KEY, JSON.stringify(sectionState))
  }, [sectionState])

  useEffect(() => {
    const container = menuRef.current
    if (!container || !isExpanded) return

    const savedPosition = window.sessionStorage.getItem("admin-sidebar-scroll")
    if (savedPosition) {
      container.scrollTop = Number(savedPosition)
    }

    const handleScroll = () => {
      window.sessionStorage.setItem("admin-sidebar-scroll", String(container.scrollTop))
    }

    container.addEventListener("scroll", handleScroll)
    return () => {
      container.removeEventListener("scroll", handleScroll)
    }
  }, [isExpanded])

  function toggleSection(sectionKey) {
    setSectionState((current) => ({
      ...current,
      [sectionKey]: !current[sectionKey],
    }))
  }

  function renderMenuItem(item) {
    const isActive = location.pathname === item.path

    return (
      <div
        key={item.path}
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
  }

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
            aria-label={
              collapsed
                ? t("admin.sidebar_show", "Open Sidebar")
                : t("admin.sidebar_hide", "Hide Sidebar")
            }
            title={
              collapsed
                ? t("admin.sidebar_show", "Open Sidebar")
                : t("admin.sidebar_hide", "Hide Sidebar")
            }
          >
            <SidebarCollapseIcon />
          </button>
        </div>

        <div ref={menuRef} className="flex-1 overflow-y-auto pr-1">
          <div className="mb-4">
            {standaloneItems.map(renderMenuItem)}
          </div>

          {visibleSections.map((section) => {
            const isOpen = sectionState[section.key]

            return (
              <div key={section.key} className="mb-3">
                <button
                  type="button"
                  onClick={() => toggleSection(section.key)}
                  className="mb-2 flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-[11px] uppercase tracking-[0.2em] text-white/55 transition hover:bg-white/10 hover:text-white/80"
                  aria-label={
                    isOpen
                      ? `${t("admin.section_collapse", "Collapse section")}: ${section.title}`
                      : `${t("admin.section_expand", "Expand section")}: ${section.title}`
                  }
                >
                  <span>{section.title}</span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white/80">
                    <ChevronIcon open={isOpen} />
                  </span>
                </button>

                {isOpen && (
                  <div>
                    {section.items.map(renderMenuItem)}
                  </div>
                )}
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

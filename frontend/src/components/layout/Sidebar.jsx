import { useEffect, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"
import { usePreferences } from "../../hooks/usePreferences"

export default function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)
  const { t } = usePreferences()

  const menu = [
    { title: t("admin.menu_dashboard", "Dashboard"), path: "/admin/dashboard-view" },

    { section: t("admin.section_operations", "Operations") },
    { title: t("admin.menu_pickup_data", "Pickup Data"), path: "/admin/pickup" },
    { title: t("admin.menu_route_optimization", "Route Optimization"), path: "/admin/route" },
    { title: t("admin.menu_route_monitoring", "Route Monitoring"), path: "/admin/monitoring" },
    { title: t("admin.menu_route_history", "Route History"), path: "/admin/history" },

    { section: t("admin.section_resources", "Resources") },
    { title: t("admin.menu_driver_management", "Driver Management"), path: "/admin/driver" },
    { title: t("admin.menu_vehicle_management", "Vehicle Management"), path: "/admin/vehicle" },
    { title: t("admin.menu_pickup_nodes", "Pickup Nodes"), path: "/admin/pickup-nodes" },
    { title: t("admin.menu_pickup_schedules", "Pickup Schedules"), path: "/admin/pickup-schedules" },
    { title: t("admin.menu_depot_management", "Depot Management"), path: "/admin/depots" },

    { section: t("admin.section_reports", "Reports") },
    { title: t("admin.menu_route_summary", "Route Summary"), path: "/admin/report-route" },
    { title: t("admin.menu_issue_summary", "Issue Summary"), path: "/admin/report-issue" },

    { section: t("admin.section_account_management", "Account Management") },
    { title: t("admin.menu_admin", "Admin"), path: "/admin/account/admin" },
    { title: t("admin.menu_driver", "Driver"), path: "/admin/account/driver" },
    { title: t("admin.menu_vendor", "Vendor"), path: "/admin/account/vendor" },
    { title: t("admin.menu_procurement_staff", "Procurement Staff"), path: "/admin/account/procurement" },

    { section: t("admin.section_settings", "Settings") },
    { title: t("admin.menu_profile", "Profile"), path: "/admin/settings/profile" },
  ]

  useEffect(() => {
    const container = menuRef.current
    if (!container) return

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
  }, [])

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-black/5 bg-[#1f6c78] text-white lg:flex lg:flex-col">
      <div className="flex h-full flex-col px-4 py-5">
        <div className="mb-7 flex justify-center">
          <img src={logo} alt="logo" className="h-14 w-24 object-contain" />
        </div>

        <div ref={menuRef} className="flex-1 overflow-y-auto pr-1">
          {menu.map((item, index) => {
            if (item.section) {
              return (
                <p
                  key={index}
                  className="mb-2 mt-5 px-2 text-[11px] uppercase tracking-[0.2em] text-white/55 first:mt-0"
                >
                  {item.section}
                </p>
              )
            }

            const isActive = location.pathname === item.path

            return (
              <div
                key={index}
                onClick={() => navigate(item.path)}
                className={`
                group mb-1 flex cursor-pointer items-center rounded-2xl px-3 py-2.5
                transition-all duration-200

                ${
                  isActive
                    ? "bg-white text-[#1f6c78] shadow-lg shadow-black/10"
                    : "text-white/90 hover:bg-white/10"
                }
              `}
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

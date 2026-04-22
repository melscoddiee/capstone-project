import { useEffect, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"

export default function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)

  const menu = [
    { title: "Dashboard", path: "/admin/dashboard-view" },

    { section: "Operations" },
    { title: "Pickup Data", path: "/admin/pickup" },
    { title: "Route Optimization", path: "/admin/route" },
    { title: "Route Monitoring", path: "/admin/monitoring" },
    { title: "Route History", path: "/admin/history" },

    { section: "Resources" },
    { title: "Driver Management", path: "/admin/driver" },
    { title: "Vehicle Management", path: "/admin/vehicle" },
    { title: "Pickup Nodes", path: "/admin/pickup-nodes" },
    { title: "Pickup Schedules", path: "/admin/pickup-schedules" },
    { title: "Depot Management", path: "/admin/depots" },

    { section: "Reports" },
    { title: "Route Summary", path: "/admin/report-route" },
    { title: "Issue Summary", path: "/admin/report-issue" },

    { section: "Account Management" },
    { title: "Admin", path: "/admin/account/admin" },
    { title: "Driver", path: "/admin/account/driver" },
    { title: "Vendor", path: "/admin/account/vendor" },
    { title: "Procurement Staff", path: "/admin/account/procurement" },

    { section: "Settings" },
    { title: "Profile", path: "/admin/settings/profile" },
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

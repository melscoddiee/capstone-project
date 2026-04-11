import { useNavigate, useLocation } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"

export default function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()

  const menu = [
    { title: "Dashboard", path: "/admin/dashboard-view" },

    { section: "Operations" },
    { title: "Pick Up Data", path: "/admin/pickup" },
    { title: "Route Optimization", path: "/admin/route" },
    { title: "Route Monitoring", path: "/admin/monitoring" },
    { title: "Route History", path: "/admin/history" },

    { section: "Resources" },
    { title: "Driver Management", path: "/admin/driver" },
    { title: "Vehicle Management", path: "/admin/vehicle" },

    { section: "Report" },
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

  return (
    <div className="w-56 bg-[#2A7C88] text-white min-h-screen px-4 py-6 flex flex-col">

      {/* 🔥 LOGO */}
      <div className="mb-8 flex items-center gap-3">
        <img src={logo} alt="logo" className="h-14 w-24 object-contain" />
    
      </div>

      {/* MENU */}
      <div className="flex-1 overflow-y-auto space-y-1">

        {menu.map((item, index) => {
          if (item.section) {
            return (
              <p
                key={index}
                className="text-xs text-white/60 mt-6 mb-2 uppercase tracking-wider"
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
                group cursor-pointer px-3 py-2 rounded-xl
                transition-all duration-300
                flex items-center

                ${
                  isActive
                    ? "bg-white text-[#2A7C88] shadow-md"
                    : "text-white/90 hover:bg-white/10 hover:translate-x-1"
                }
              `}
            >
              <span className="text-[15px] font-medium leading-5 tracking-wide">
                {item.title}
              </span>
            </div>
          )
        })}
      </div>

      {/* OPTIONAL FOOTER */}
      <div className="mt-6 text-xs text-white/50">
        © 2026 Waste4Change
      </div>
    </div>
  )
}

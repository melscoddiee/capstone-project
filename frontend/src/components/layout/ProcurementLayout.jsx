import { useLocation, useNavigate } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"
import { usePreferences } from "../../hooks/usePreferences"

export default function ProcurementLayout({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = usePreferences()
  const menu = [
    {
      title: t("procurement.menu_dashboard", "Dashboard"),
      path: "/procurement/dashboard",
      isActive: (pathname) => pathname === "/procurement/dashboard",
    },
    { section: t("procurement.section_vendor_management", "Vendor Management") },
    {
      title: t("procurement.menu_registry", "Vendor Registry"),
      path: "/procurement/vendors",
      isActive: (pathname) => pathname.startsWith("/procurement/vendors"),
    },
    {
      title: t("procurement.menu_criteria", "Evaluation Criteria"),
      path: "/procurement/evaluation-criteria",
      isActive: (pathname) => pathname.startsWith("/procurement/evaluation-criteria"),
    },
    {
      title: t("procurement.menu_evaluation", "Vendor Evaluation"),
      path: "/procurement/evaluations",
      isActive: (pathname) => pathname.startsWith("/procurement/evaluations"),
    },
    {
      title: t("procurement.menu_recommendations", "Recommendations"),
      path: "/procurement/recommendations",
      isActive: (pathname) => pathname.startsWith("/procurement/recommendations"),
    },
    {
      title: t("procurement.menu_history", "Performance History"),
      path: "/procurement/history",
      isActive: (pathname) => pathname.startsWith("/procurement/history"),
    },
    { section: t("procurement.section_settings", "Settings") },
    {
      title: t("procurement.menu_profile", "Profile"),
      path: "/procurement/profile",
      isActive: (pathname) => pathname.startsWith("/procurement/profile"),
    },
  ]

  return (
    <div className="min-h-screen bg-gray-100 lg:flex">
      <aside className="hidden w-56 bg-[#2A7C88] px-4 py-6 text-white lg:flex lg:min-h-screen lg:flex-col">
        <div className="mb-8 flex items-center gap-3">
          <img src={logo} alt="logo" className="h-14 w-24 object-contain" />
        </div>

        <div className="flex-1 space-y-1">
          {menu.map((item) => {
            if (item.section) {
              return (
                <p
                  key={item.section}
                  className="mb-2 mt-5 px-2 text-[11px] uppercase tracking-[0.2em] text-white/55 first:mt-0"
                >
                  {item.section}
                </p>
              )
            }

            const active = item.isActive(location.pathname)

            return (
              <button
                key={item.title}
                type="button"
                onClick={() => navigate(item.path)}
                className={`flex w-full items-center rounded-2xl px-3 py-2.5 text-left text-[15px] font-medium transition ${
                  active
                    ? "bg-white text-[#2A7C88] shadow-md"
                    : "text-white/90 hover:bg-white/10 hover:translate-x-1"
                }`}
              >
                {item.title}
              </button>
            )
          })}
        </div>

        <div className="mt-6 text-xs text-white/50">© 2026 Waste4Change</div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="border-b border-slate-200 bg-white px-4 py-4 shadow-sm lg:hidden">
          <div className="flex items-center gap-3">
            <img src={logo} alt="logo" className="h-10 w-20 object-contain" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {t("procurement.workspace", "Procurement Workspace")}
              </p>
              <p className="text-xs text-slate-400">
                {t("portal.responsive_access_panel", "Responsive access panel")}
              </p>
            </div>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {menu.map((item) => {
              if (item.section) return null

              const active = item.isActive(location.pathname)

              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`whitespace-nowrap rounded-2xl px-4 py-2 text-sm font-medium ${
                    active
                      ? "bg-teal-600 text-white"
                      : "bg-teal-50 text-teal-700"
                  }`}
                >
                  {item.title}
                </button>
              )
            })}
          </div>
        </div>

        <div className="p-4 lg:p-7">{children}</div>
      </main>
    </div>
  )
}

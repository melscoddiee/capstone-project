import { useEffect, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"

const MENU = [
  {
    title: "Dashboard",
    path: "/admin/vendor",
    isActive: (pathname) => pathname === "/admin/vendor",
  },
  { section: "Account Management" },
  {
    title: "Vendor",
    path: "/admin/vendor/account/vendor",
    isActive: (pathname) => pathname.startsWith("/admin/vendor/account/vendor"),
  },
  {
    title: "Procurement Staff",
    path: "/admin/vendor/account/procurement_staff",
    isActive: (pathname) => pathname.startsWith("/admin/vendor/account/procurement_staff"),
  },
]

export default function VendorSelectionSidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)

  useEffect(() => {
    const container = menuRef.current
    if (!container) return

    const savedPosition = window.sessionStorage.getItem("vendor-sidebar-scroll")
    if (savedPosition) {
      container.scrollTop = Number(savedPosition)
    }

    const handleScroll = () => {
      window.sessionStorage.setItem("vendor-sidebar-scroll", String(container.scrollTop))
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
          {MENU.map((item, index) => {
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

import { useLocation, useNavigate } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"

const MENU = [
  { title: "Dashboard", path: "/procurement/dashboard" },
  { title: "Vendor Access", path: "/procurement/vendors" },
  { title: "Document Review" },
  { title: "Analytics" },
  { title: "Profile" },
]

export default function ProcurementLayout({ children }) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <div className="min-h-screen bg-gray-100 lg:flex">
      <aside className="hidden w-56 bg-[#2A7C88] px-4 py-6 text-white lg:flex lg:min-h-screen lg:flex-col">
        <div className="mb-8 flex items-center gap-3">
          <img src={logo} alt="logo" className="h-14 w-24 object-contain" />
        </div>

        <div className="flex-1 space-y-1">
          <p className="mb-2 text-xs uppercase tracking-wider text-white/60">
            Procurement
          </p>

          {MENU.map((item) => {
            const active = item.path && location.pathname === item.path

            return (
              <button
                key={item.title}
                type="button"
                disabled={!item.path}
                onClick={() => item.path && navigate(item.path)}
                className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-[15px] font-medium transition ${
                  active
                    ? "bg-white text-[#2A7C88] shadow-md"
                    : item.path
                    ? "text-white/90 hover:bg-white/10 hover:translate-x-1"
                    : "cursor-not-allowed text-white/40"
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
              <p className="text-sm font-semibold text-slate-900">Procurement Workspace</p>
              <p className="text-xs text-slate-400">Responsive access panel</p>
            </div>
          </div>

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {MENU.map((item) => {
              const active = item.path && location.pathname === item.path

              return (
                <button
                  key={item.title}
                  type="button"
                  disabled={!item.path}
                  onClick={() => item.path && navigate(item.path)}
                  className={`whitespace-nowrap rounded-2xl px-4 py-2 text-sm font-medium ${
                    active
                      ? "bg-teal-600 text-white"
                      : item.path
                      ? "bg-teal-50 text-teal-700"
                      : "bg-slate-100 text-slate-400"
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

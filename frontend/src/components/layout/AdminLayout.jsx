import { useEffect, useState } from "react"
import Sidebar from "./Sidebar"
import { usePreferences } from "../../hooks/usePreferences"

const SIDEBAR_STORAGE_KEY = "admin-sidebar-collapsed"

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

export default function AdminLayout({ children }) {
  const { t } = usePreferences()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed))
  }, [sidebarCollapsed])

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <div className="min-w-0 flex-1">
        <main className="min-h-screen p-4 lg:p-6 xl:p-7">
          {sidebarCollapsed && (
            <div className="mb-4 hidden lg:flex">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
                aria-label={t("admin.sidebar_show", "Open Sidebar")}
                title={t("admin.sidebar_show", "Open Sidebar")}
              >
                <SidebarOpenIcon />
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  )
}

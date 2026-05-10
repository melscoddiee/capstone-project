import { useEffect, useState } from "react"
import AccountManagementSidebar, { AccountSidebarOpenButton } from "./AccountManagementSidebar"

const SIDEBAR_STORAGE_KEY = "account-sidebar-collapsed"

export default function AccountManagementLayout({ children }) {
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
      <AccountManagementSidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <div className="min-w-0 flex-1">
        <main className="min-h-screen p-4 pb-28 lg:p-6 lg:pb-8 xl:p-7 xl:pb-8">
          {sidebarCollapsed ? (
            <div className="mb-4 hidden lg:flex">
              <AccountSidebarOpenButton onClick={() => setSidebarCollapsed(false)} />
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  )
}

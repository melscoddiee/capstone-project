import { useEffect, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { usePreferences } from "../../hooks/usePreferences"
import ConfirmDialog from "../ui/ConfirmDialog"
import DashboardIcon from "./DashboardIcon"
import {
  WorkspaceActionButton,
  WorkspaceActionGroup,
  WorkspaceSidebarToggleButton,
} from "./WorkspaceLayoutShell"

const DRIVER_SIDEBAR_STORAGE_KEY = "driver-sidebar-collapsed"

function SidebarIcon({ collapsed }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4">
      <path
        d={
          collapsed
            ? "M4 4.75A1.75 1.75 0 0 1 5.75 3h8.5A1.75 1.75 0 0 1 16 4.75v10.5A1.75 1.75 0 0 1 14.25 17h-8.5A1.75 1.75 0 0 1 4 15.25zm1.5 0v10.5c0 .138.112.25.25.25h2a.25.25 0 0 0 .25-.25V4.5h-2.25a.25.25 0 0 0-.25.25m5.03 5.78H8.75a.75.75 0 0 1 0-1.5h1.78L8.81 7.31a.75.75 0 0 1 1.06-1.06l2.25 2.25a.75.75 0 0 1 0 1.06l-2.25 2.25a.75.75 0 1 1-1.06-1.06z"
            : "M4 4.75A1.75 1.75 0 0 1 5.75 3h8.5A1.75 1.75 0 0 1 16 4.75v10.5A1.75 1.75 0 0 1 14.25 17h-8.5A1.75 1.75 0 0 1 4 15.25zm4 0a.25.25 0 0 0-.25-.25h-2a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2a.25.25 0 0 0 .25-.25zm4.78 5.78 1.72-1.72a.75.75 0 1 0-1.06-1.06l-2.25 2.25a.75.75 0 0 0 0 1.06l2.25 2.25a.75.75 0 1 0 1.06-1.06l-1.72-1.72h-2.03a.75.75 0 0 1 0-1.5z"
        }
        fill="currentColor"
      />
    </svg>
  )
}

function MobileNavIcon({ icon, active }) {
  return (
    <span
      className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
        active
          ? "border border-teal-300/60 bg-teal-400/10 text-teal-100"
          : "border border-slate-700/70 bg-slate-900 text-slate-400"
      }`}
    >
      <DashboardIcon name={icon || "dashboard"} className="h-4 w-4" />
    </span>
  )
}

export default function DriverLayout({
  brand,
  accountLabel,
  menu = [],
  children,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { t } = usePreferences()
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false
    return window.localStorage.getItem(DRIVER_SIDEBAR_STORAGE_KEY) === "true"
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem(DRIVER_SIDEBAR_STORAGE_KEY, String(collapsed))
  }, [collapsed])

  const expanded = !collapsed

  async function confirmLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1)
      return
    }

    navigate("/driver/dashboard", { replace: false })
  }

  function getLabel(item) {
    return item.labelKey ? t(item.labelKey, item.label || item.labelKey) : item.label
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        <aside
          className={`sticky top-0 hidden h-screen shrink-0 overflow-hidden bg-[#1f6c78] text-white transition-all duration-300 lg:flex lg:flex-col ${
            expanded ? "w-64" : "w-7"
          }`}
        >
          {!expanded && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex h-full w-7 items-center justify-center"
              aria-label={t("admin.sidebar_show", "Open Sidebar")}
              title={t("admin.sidebar_show", "Open Sidebar")}
            >
              <span className="h-16 w-1.5 rounded-full bg-white/35" />
            </button>
          )}

          <div
            className={`flex h-full min-w-[256px] flex-col px-4 py-5 transition-opacity duration-200 ${
              expanded ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            <div className="mb-8 flex items-center justify-between gap-3">
              <img src={logo} alt="Waste4Change" className="h-14 w-28 object-contain" />
              <WorkspaceSidebarToggleButton
                collapsed={false}
                onClick={() => setCollapsed(true)}
                className="h-10 w-10 rounded-xl border-white/10 bg-white/10 text-white hover:bg-white/20"
              />
            </div>

            <div className="mb-6 rounded-2xl bg-white/10 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
                {accountLabel}
              </p>
              <p className="mt-2 text-lg font-semibold leading-6">{brand}</p>
            </div>

            <nav className="space-y-2">
              {menu.map((item) => {
                const active = item.path && location.pathname === item.path
                const label = getLabel(item)

                return (
                  <button
                    key={item.path || item.labelKey || item.label}
                    type="button"
                    disabled={!item.path}
                    onClick={() => item.path && navigate(item.path)}
                    className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${
                      active
                        ? "bg-white text-[#1f6c78] shadow-lg shadow-black/10"
                        : item.path
                        ? "text-white/90 hover:bg-white/10"
                        : "cursor-not-allowed text-white/45"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-2xl ${
                          active ? "bg-[#1f6c78]/10 text-[#1f6c78]" : "bg-white/10 text-white/90"
                        }`}
                      >
                        <DashboardIcon name={item.icon || "dashboard"} className="h-4 w-4" />
                      </span>
                      <span>{label}</span>
                    </span>
                    {!item.path && (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">
                        {t("common.soon", "Soon")}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>

            <div className="mt-auto px-2 text-xs uppercase tracking-[0.2em] text-white/45">
              @waste2026
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-[#1f6c78]/10 bg-[#1f6c78] px-4 py-2.5 text-white shadow-sm sm:px-5 lg:px-7 lg:py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {collapsed && (
                  <WorkspaceSidebarToggleButton
                    collapsed
                    onClick={() => setCollapsed(false)}
                    className="hidden rounded-xl border-white/10 bg-white/10 text-white hover:bg-white/20 lg:inline-flex"
                  />
                )}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
                    {accountLabel}
                  </p>
                  <h1 className="mt-0.5 text-lg font-semibold leading-tight sm:text-xl">{brand}</h1>
                </div>
              </div>

              <WorkspaceActionGroup className="ml-auto bg-white/10 px-2 py-2">
                <WorkspaceActionButton
                  onClick={handleBack}
                  icon="arrowLeft"
                  title="Go back"
                  ariaLabel="Go back"
                  className="border-white/10 bg-white/10 text-white hover:bg-white/20"
                />
                <WorkspaceActionButton
                  onClick={() => setLogoutDialogOpen(true)}
                  icon="logout"
                  tone="rose"
                  title="Logout"
                  ariaLabel="Logout"
                />
              </WorkspaceActionGroup>
            </div>
          </header>

          <div className="px-3 pb-36 pt-3 sm:p-4 sm:pb-36 lg:p-5">{children}</div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-[12000] border-t border-slate-700/80 bg-slate-950 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1.5 shadow-[0_-18px_45px_rgba(0,0,0,0.42)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
          {menu.map((item) => {
            const active = item.path && location.pathname === item.path
            const label = getLabel(item)

            return (
              <button
                key={item.path || item.labelKey || item.label}
                type="button"
                disabled={!item.path}
                onClick={() => item.path && navigate(item.path)}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition ${
                  active
                    ? "border border-teal-300/70 bg-teal-500/20 text-teal-100 ring-1 ring-teal-300/50"
                    : item.path
                    ? "border border-transparent text-slate-400 active:bg-slate-800"
                    : "cursor-not-allowed border border-transparent text-slate-700"
                }`}
              >
                <MobileNavIcon icon={item.icon} active={active} />
                <span className="max-w-full truncate">{label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      <ConfirmDialog
        open={logoutDialogOpen}
        title="Logout now?"
        message={`You will end the current session for ${user?.full_name || "this driver account"} and return to the login page.`}
        confirmLabel="Logout"
        cancelLabel="Cancel"
        onConfirm={() => void confirmLogout()}
        onClose={() => setLogoutDialogOpen(false)}
        tone="slate"
      />
    </div>
  )
}

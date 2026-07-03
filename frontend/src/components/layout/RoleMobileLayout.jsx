import { useEffect, useRef, useState } from "react"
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

function getStorageKey(brand, storageKey) {
  if (storageKey) return storageKey
  return `role-mobile-sidebar-${String(brand || "workspace").toLowerCase().replace(/\s+/g, "-")}`
}

function buildMobileMenu(menu, orderedPaths = []) {
  const orderedItems = orderedPaths
    .map((path) => menu.find((item) => item.path === path))
    .filter(Boolean)

  const leftovers = menu.filter((item) => !orderedItems.includes(item))
  return [...orderedItems, ...leftovers]
}

export default function RoleMobileLayout({
  brand,
  accountLabel,
  menu = [],
  children,
  mobileTitle,
  mobileSubtitle,
  homePath,
  fallbackBackPath,
  storageKey,
  shellClassName = "",
  mobileMenuPaths = [],
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { t } = usePreferences()
  const navSequenceRef = useRef(0)
  const resolvedStorageKey = getStorageKey(brand, storageKey)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false
    return window.localStorage.getItem(resolvedStorageKey) === "true"
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem(resolvedStorageKey, String(collapsed))
  }, [collapsed, resolvedStorageKey])

  const expanded = !collapsed

  function getLabel(item) {
    return item.labelKey ? t(item.labelKey, item.label || item.labelKey) : item.label
  }

  function isMenuItemActive(item) {
    const candidates = item.match || (item.path ? [item.path] : [])
    return candidates.some((candidate) => (
      location.pathname === candidate || location.pathname.startsWith(`${candidate}/`)
    ))
  }

  const activeMenuItem = menu.find((item) => isMenuItemActive(item))
  const resolvedHomePath = homePath || menu[0]?.path || "/"
  const resolvedBackPath = fallbackBackPath || resolvedHomePath
  const resolvedMobileTitle = mobileTitle || (activeMenuItem ? getLabel(activeMenuItem) : brand)
  const resolvedMobileSubtitle = mobileSubtitle || accountLabel
  const mobileMenu = buildMobileMenu(menu, mobileMenuPaths)

  async function confirmLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1)
      return
    }

    navigate(resolvedBackPath, { replace: false })
  }

  function handleMenuNavigate(path) {
    if (!path || path === location.pathname) return
    navSequenceRef.current += 1
    navigate(path, { replace: false, state: { roleMobileNavSeq: navSequenceRef.current } })
  }

  return (
    <div className={`role-mobile-shell min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100 ${shellClassName}`.trim()}>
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
                const active = isMenuItemActive(item)
                const label = getLabel(item)

                return (
                  <button
                    key={item.path || item.labelKey || item.label}
                    type="button"
                    disabled={!item.path}
                    onClick={() => handleMenuNavigate(item.path)}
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
                    {!item.path ? (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">
                        {t("common.soon", "Soon")}
                      </span>
                    ) : null}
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
          <header className="role-mobile-header sticky top-0 z-30 border-b border-[#1f6c78]/10 bg-[#1f6c78] px-4 py-2.5 text-white shadow-sm sm:px-5 lg:px-7 lg:py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {collapsed ? (
                  <WorkspaceSidebarToggleButton
                    collapsed
                    onClick={() => setCollapsed(false)}
                    className="hidden rounded-xl border-white/10 bg-white/10 text-white hover:bg-white/20 lg:inline-flex"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="role-mobile-header-subtitle text-xs font-semibold uppercase tracking-[0.2em] text-white/60">
                    <span className="role-mobile-desktop-copy">{accountLabel}</span>
                    <span className="role-mobile-only-copy hidden">{resolvedMobileSubtitle}</span>
                  </p>
                  <h1 className="role-mobile-header-title mt-0.5 text-lg font-semibold leading-tight sm:text-xl">
                    <span className="role-mobile-desktop-copy">{brand}</span>
                    <span className="role-mobile-only-copy hidden">{resolvedMobileTitle}</span>
                  </h1>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLogoutDialogOpen(true)}
                aria-label="Logout"
                title="Logout"
                className="role-mobile-header-logout hidden"
              >
                <DashboardIcon name="logout" className="h-6 w-6" />
              </button>

              <WorkspaceActionGroup className="role-mobile-header-actions ml-auto bg-white/10 px-2 py-2">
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

          <div className="role-mobile-content px-3 pb-24 pt-3 sm:p-4 sm:pb-24 lg:p-5">{children}</div>
        </main>
      </div>

      <nav className="role-mobile-bottom-nav fixed inset-x-0 bottom-0 z-50 border-t border-slate-700/80 bg-slate-950/96 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1.5 shadow-[0_-18px_45px_rgba(0,0,0,0.36)] backdrop-blur lg:hidden">
        <div
          className="mx-auto grid max-w-lg gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.max(mobileMenu.length, 1)}, minmax(0, 1fr))` }}
        >
          {mobileMenu.map((item) => {
            const active = isMenuItemActive(item)
            const label = getLabel(item)

            return (
              <button
                key={item.path || item.labelKey || item.label}
                type="button"
                disabled={!item.path}
                onClick={() => handleMenuNavigate(item.path)}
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
        title={t("common.logout_title", "Logout now?")}
        message={t("common.logout_message", "You will end the current session for {name} and return to the login page.").replace("{name}", user?.full_name || t("common.this_account", "this account"))}
        confirmLabel={t("common.logout", "Logout")}
        cancelLabel={t("common.cancel", "Cancel")}
        onConfirm={() => void confirmLogout()}
        onClose={() => setLogoutDialogOpen(false)}
        tone="slate"
      />
    </div>
  )
}

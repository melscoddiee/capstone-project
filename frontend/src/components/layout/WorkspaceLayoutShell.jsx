import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useLocation, useNavigate } from "react-router-dom"

import logo from "../../assets/images/logo.jpg"
import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { getEffectiveRole } from "../../utils/authFlow"
import ConfirmDialog from "../ui/ConfirmDialog"
import DashboardIcon from "./DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"

function SidebarToggleIcon() {
  return <DashboardIcon name="menu" className="h-4 w-4" />
}

function ChevronIcon({ open }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.12l3.71-3.9a.75.75 0 1 1 1.08 1.04l-4.25 4.47a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06"
        fill="currentColor"
      />
    </svg>
  )
}

export function WorkspaceSidebarOpenButton({ onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-teal-700 bg-teal-700 text-white shadow-sm transition hover:bg-teal-600 ${className}`}
      aria-label="Open Sidebar"
      title="Open Sidebar"
    >
      <SidebarToggleIcon />
    </button>
  )
}

export function WorkspaceSidebarToggleButton({ collapsed, onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-teal-700 bg-teal-700 text-white shadow-sm transition hover:bg-teal-600 ${className}`}
      aria-label={collapsed ? "Open Sidebar" : "Hide Sidebar"}
      title={collapsed ? "Open Sidebar" : "Hide Sidebar"}
    >
      <SidebarToggleIcon />
    </button>
  )
}

export function WorkspaceActionButton({
  onClick,
  icon,
  tone = "teal",
  title,
  ariaLabel,
  className = "",
}) {
  const toneClasses =
    tone === "rose"
      ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-500"
      : "border-teal-700 bg-teal-700 text-white hover:bg-teal-600"

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border shadow-sm transition ${toneClasses} ${className}`}
      title={title}
      aria-label={ariaLabel || title}
    >
      <DashboardIcon name={icon} className="h-5 w-5" />
    </button>
  )
}

export function WorkspaceActionGroup({ children, className = "" }) {
  return (
    <div className={`flex items-center gap-2 rounded-[28px] bg-slate-100/92 px-2 py-2 shadow-sm backdrop-blur-md dark:bg-slate-950/80 dark:ring-1 dark:ring-white/10 ${className}`}>
      {children}
    </div>
  )
}

function isActiveMenuItem(item, pathname) {
  if (typeof item?.isActive === "function") {
    return item.isActive(pathname)
  }

  const candidates = item?.match || (item?.path ? [item.path] : [])
  return candidates.some((path) => pathname === path || pathname.startsWith(`${path}/`) || pathname.startsWith(path))
}

function buildDefaultSectionState(sections) {
  return Object.fromEntries((sections || []).map((section) => [section.key, true]))
}

function MenuButton({ item, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-center gap-1 rounded-2xl px-3 py-2 text-left transition-all duration-200 ${
        active
          ? "bg-white text-[#2f727d] shadow-lg shadow-black/10"
          : "text-white/88 hover:bg-white/10"
      }`}
      title={item.label || item.title}
    >
      <span
        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition ${
          active ? "bg-[#2f727d]/10" : "bg-white/8 text-white/90 group-hover:bg-white/14"
        }`}
      >
        <DashboardIcon name={item.icon || "dashboard"} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1 text-[17px] font-semibold leading-5 tracking-wide">
        {item.label || item.title}
      </span>
    </button>
  )
}

function WorkspaceSidebar({
  standaloneItems,
  sections,
  sectionLabel,
  collapsed,
  sectionStorageKey,
  homePath,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const menuRef = useRef(null)
  const [hoverOpen, setHoverOpen] = useState(false)
  const isExpanded = !collapsed || hoverOpen
  const normalizedSections = sections || []
  const hasSections = normalizedSections.length > 0
  const [sectionState, setSectionState] = useState(() => {
    if (typeof window === "undefined") {
      return buildDefaultSectionState(normalizedSections)
    }

    if (!sectionStorageKey) {
      return buildDefaultSectionState(normalizedSections)
    }

    const saved = window.localStorage.getItem(sectionStorageKey)
    if (!saved) {
      return buildDefaultSectionState(normalizedSections)
    }

    try {
      return {
        ...buildDefaultSectionState(normalizedSections),
        ...JSON.parse(saved),
      }
    } catch {
      return buildDefaultSectionState(normalizedSections)
    }
  })

  useEffect(() => {
    if (typeof window === "undefined" || !sectionStorageKey || !hasSections) {
      return
    }

    window.localStorage.setItem(sectionStorageKey, JSON.stringify(sectionState))
  }, [hasSections, sectionState, sectionStorageKey])

  useEffect(() => {
    const container = menuRef.current
    if (!container || !isExpanded) {
      return
    }

    const savedPosition = window.sessionStorage.getItem("workspace-sidebar-scroll")
    if (savedPosition) {
      container.scrollTop = Number(savedPosition)
    }

    const handleScroll = () => {
      window.sessionStorage.setItem("workspace-sidebar-scroll", String(container.scrollTop))
    }

    container.addEventListener("scroll", handleScroll)
    return () => {
      container.removeEventListener("scroll", handleScroll)
    }
  }, [isExpanded])

  function toggleSection(sectionKey) {
    setSectionState((current) => ({
      ...current,
      [sectionKey]: !current[sectionKey],
    }))
  }

  return (
    <aside
      onMouseEnter={() => {
        if (collapsed) {
          setHoverOpen(true)
        }
      }}
      onMouseLeave={() => {
        if (collapsed) {
          setHoverOpen(false)
        }
      }}
      className={`sticky top-0 hidden h-screen shrink-0 overflow-hidden bg-[#2f727d] text-white transition-all duration-300 lg:flex lg:flex-col ${
        isExpanded ? "w-[268px] border-r border-black/5" : "w-6 border-r border-black/5"
      }`}
    >
      {!isExpanded ? (
        <div className="flex h-full w-6 items-center justify-center">
          <div
            className="h-16 w-1.5 rounded-full bg-white/35 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
            aria-hidden="true"
          />
        </div>
      ) : null}

      <div
        className={`flex h-full min-w-[268px] flex-col px-4 py-5 transition-opacity duration-200 ${
          isExpanded ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="mb-7 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(homePath || "/")}
            className="flex h-12 min-w-0 items-center justify-center rounded-2xl bg-white/12 px-3 transition hover:bg-white/18"
            title="Go to dashboard"
            aria-label="Go to dashboard"
          >
            <img src={logo} alt="Waste4Change" className="h-9 w-auto max-w-[200px] object-contain" />
          </button>
        </div>

        <div ref={menuRef} className="flex-1 overflow-y-auto pr-1">
          {sectionLabel ? (
            <div className="mb-4 px-2 text-[11px] uppercase tracking-[0.24em] text-white/55">
              {sectionLabel}
            </div>
          ) : null}

          <div className="space-y-1">
            {(standaloneItems || []).map((item) => (
              <MenuButton
                key={item.label || item.title}
                item={item}
                active={isActiveMenuItem(item, location.pathname)}
                onClick={() => navigate(item.path)}
              />
            ))}
          </div>

          {hasSections ? (
            <div className="mt-5 space-y-3">
              {normalizedSections.map((section) => {
                const isOpen = sectionState[section.key] ?? true

                return (
                  <div key={section.key}>
                    <button
                      type="button"
                      onClick={() => toggleSection(section.key)}
                      className="mb-2 flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-[11px] uppercase tracking-[0.2em] text-white/55 transition hover:bg-white/8 hover:text-white/80"
                    >
                      <span>{section.title}</span>
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/8 text-white/80">
                        <ChevronIcon open={isOpen} />
                      </span>
                    </button>

                    {isOpen ? (
                      <div className="space-y-1">
                        {(section.items || []).map((item) => (
                          <MenuButton
                            key={item.label || item.title}
                            item={item}
                            active={isActiveMenuItem(item, location.pathname)}
                            onClick={() => navigate(item.path)}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  )
}

// Tombol logout khusus untuk header mobile (mis. pending workspace vendor/driver),
// menggantikan ikon lonceng yang selama ini hanya hiasan tanpa aksi.
function WorkspaceMobileHeaderLogout() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)

  async function confirmLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  const dialog = (
    <ConfirmDialog
      open={logoutDialogOpen}
      title={t("common.logout_title", "Logout now?")}
      message={t("common.logout_message_generic", "You will end the current session and return to the login page.")}
      confirmLabel={t("common.logout", "Logout")}
      cancelLabel={t("common.cancel", "Cancel")}
      onConfirm={() => void confirmLogout()}
      onClose={() => setLogoutDialogOpen(false)}
      tone="slate"
    />
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setLogoutDialogOpen(true)}
        title={t("common.logout", "Logout")}
        aria-label={t("common.logout", "Logout")}
        className="role-mobile-header-logout"
      >
        <DashboardIcon name="logout" className="h-6 w-6" />
      </button>

      {/* Header mobile punya backdrop-filter, yang bikin containing block untuk
          position:fixed. Portal ke body supaya dialog benar-benar center di viewport,
          bukan nyangkut di dalam header. */}
      {typeof document !== "undefined"
        ? createPortal(dialog, document.body)
        : dialog}
    </>
  )
}

function WorkspaceActions({ homePath, sidebarCollapsed, onToggleSidebar, extraActions = null }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { t } = usePreferences()
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const role = getEffectiveRole(user)
  const showModuleSelection = role === "super_admin" || role === "admin_operational"
  const isMapHeavyRoute =
    location.pathname === "/admin/dashboard" ||
    location.pathname.startsWith("/admin/route") ||
    location.pathname.startsWith("/admin/monitoring")

  async function confirmLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1)
      return
    }

    navigate(homePath || "/", { replace: false })
  }

  return (
    <>
      <div className={`workspace-actions-bar ${isMapHeavyRoute ? "relative" : "sticky top-4 z-30"} mb-6 py-1`}>
        <div className="flex items-start justify-between gap-3">
          <div className="hidden lg:flex pt-1">
            <WorkspaceSidebarToggleButton
              collapsed={sidebarCollapsed}
              onClick={onToggleSidebar}
            />
          </div>

          <WorkspaceActionGroup className="ml-auto">
            {extraActions ? <div className="flex items-center gap-2">{extraActions}</div> : null}
            {extraActions ? <div className="mx-1 h-7 w-px bg-slate-300/80" /> : null}
            <div className="flex items-center gap-2">
              {showModuleSelection ? (
                <WorkspaceActionButton
                  onClick={() => navigate("/admin")}
                  title={t("common.module_selection", "Module selection")}
                  aria-label={t("common.module_selection", "Module selection")}
                  icon="home"
                />
              ) : null}
              <WorkspaceActionButton
                onClick={handleBack}
                title={t("common.go_back", "Go back")}
                aria-label={t("common.go_back", "Go back")}
                icon="arrowLeft"
              />
              <WorkspaceActionButton
                onClick={() => setLogoutDialogOpen(true)}
                title={t("common.logout", "Logout")}
                aria-label={t("common.logout", "Logout")}
                icon="logout"
                tone="rose"
              />
            </div>
          </WorkspaceActionGroup>
        </div>
      </div>

      <ConfirmDialog
        open={logoutDialogOpen}
        title={t("common.logout_title", "Logout now?")}
        message={t("common.logout_message_generic", "You will end the current session and return to the login page.")}
        confirmLabel={t("common.logout", "Logout")}
        cancelLabel={t("common.cancel", "Cancel")}
        onConfirm={() => void confirmLogout()}
        onClose={() => setLogoutDialogOpen(false)}
        tone="slate"
      />
    </>
  )
}

function WorkspaceMobileMenu({ items }) {
  const navigate = useNavigate()
  const location = useLocation()

  if (!items.length) {
    return null
  }

  return (
    <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-slate-950 lg:hidden">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {items.map((item) => {
          const active = isActiveMenuItem(item, location.pathname)

          return (
            <button
              key={item.label || item.title}
              type="button"
              onClick={() => navigate(item.path)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                active ? "bg-teal-600 text-white" : "bg-teal-50 text-teal-700 hover:bg-teal-100 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/16"
              }`}
            >
              <DashboardIcon name={item.icon || "dashboard"} className="h-4 w-4" />
              {item.label || item.title}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function WorkspaceMobileBottomNav({ items }) {
  const navigate = useNavigate()
  const location = useLocation()

  if (!items.length) {
    return null
  }

  return (
    <nav className="role-mobile-bottom-nav fixed inset-x-0 bottom-0 z-50 border-t border-slate-300 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1.5 shadow-[0_-10px_30px_rgba(15,23,42,0.12)] backdrop-blur dark:border-white/10 dark:bg-slate-950/92 lg:hidden">
      <div
        className="mx-auto grid max-w-lg gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const active = isActiveMenuItem(item, location.pathname)

          return (
            <button
              key={item.label || item.title}
              type="button"
              onClick={() => navigate(item.path)}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-teal-700 text-white"
                  : "text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-white/10"
              }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                  active ? "bg-white/18" : "bg-current/10"
                }`}
              >
                <DashboardIcon name={item.icon || "dashboard"} className="h-4 w-4" />
              </span>
              <span className="max-w-full truncate">{item.label || item.title}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export default function WorkspaceLayoutShell({
  menu = [],
  standaloneItems,
  sections = [],
  sectionLabel = "Workspace",
  brand = "Workspace",
  accountLabel = "Workspace",
  storageKey = "workspace-sidebar-collapsed",
  sectionStorageKey,
  homePath,
  headerActions,
  mobileNavVariant = "chips",
  mobileHeaderAction = "bell",
  children,
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") {
      return false
    }

    return window.localStorage.getItem(storageKey) === "true"
  })

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    window.localStorage.setItem(storageKey, String(sidebarCollapsed))
  }, [sidebarCollapsed, storageKey])

  const navItems = useMemo(() => {
    const flatItems = standaloneItems || menu
    const sectionItems = sections.flatMap((section) => section.items || [])
    return [...flatItems, ...sectionItems].filter((item) => item?.path)
  }, [menu, sections, standaloneItems])

  return (
    <div className="role-mobile-shell flex min-h-screen bg-slate-100 text-slate-900 dark:bg-[#071321] dark:text-slate-100">
      <WorkspaceSidebar
        standaloneItems={standaloneItems || menu}
        sections={sections}
        sectionLabel={sectionLabel}
        collapsed={sidebarCollapsed}
        sectionStorageKey={sectionStorageKey}
        homePath={homePath || navItems[0]?.path || "/"}
      />

      <div className="relative min-w-0 flex-1">
        <header className="role-mobile-header sticky top-0 z-40 hidden border-b border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-white/10 dark:bg-[#111a2a] lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="role-mobile-header-title text-xl font-bold leading-tight text-slate-950 dark:text-white">
                {brand}
              </p>
              <p className="role-mobile-header-subtitle mt-0.5 text-sm font-semibold text-slate-500 dark:text-slate-400">
                {accountLabel}
              </p>
            </div>
            {mobileHeaderAction === "logout" ? (
              <WorkspaceMobileHeaderLogout />
            ) : (
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-400 dark:text-slate-300">
                <DashboardIcon name="bell" className="h-7 w-7" />
              </span>
            )}
          </div>
        </header>
        {mobileNavVariant === "bottom" ? (
          <WorkspaceMobileBottomNav items={navItems} />
        ) : (
          <WorkspaceMobileMenu items={navItems} />
        )}
        <main className="role-mobile-content min-h-screen px-4 py-6 pb-28 lg:px-5 lg:py-7 lg:pb-24 xl:px-5 xl:py-8 xl:pb-24 2xl:px-6">
          <WorkspaceActions
            homePath={homePath || navItems[0]?.path || "/"}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
            extraActions={headerActions}
          />
          {children}
        </main>
      </div>
    </div>
  )
}

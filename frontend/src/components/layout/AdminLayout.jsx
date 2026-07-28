import WorkspaceLayoutShell from "./WorkspaceLayoutShell"
import NoticeBanner from "../ui/NoticeBanner"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import {
  canAccessEcoBaliRouteModule,
  formatSiteLabel,
  getEffectiveRole,
} from "../../utils/authFlow"
import { useLocation } from "react-router-dom"

export default function AdminLayout({ children }) {
  const { t } = usePreferences()
  const { user } = useAuth()
  const location = useLocation()
  const currentRole = getEffectiveRole(user)
  const routeScopedPaths = [
    "/admin/dashboard",
    "/admin/pickup",
    "/admin/route",
    "/admin/monitoring",
    "/admin/history",
    "/admin/report-route",
    "/admin/report-issue",
  ]
  const showRouteScopeNotice = routeScopedPaths.some(
    (path) => location.pathname === path || location.pathname.startsWith(`${path}/`)
  )
  const routeScopeMessage = canAccessEcoBaliRouteModule(user)
    ? t("admin.route_scope_notice_allowed")
    : t("admin.route_scope_notice_restricted", undefined, {
        site: formatSiteLabel(user?.site),
      })

  const standaloneItems = [
    { title: t("admin.menu_dashboard", "Dashboard"), path: "/admin/dashboard", icon: "dashboard" },
  ]

  const sections = [
    {
      key: "account-management",
      title: "Account Management",
      items: [
        { title: "Customer Applications", path: "/admin/customer-applications", icon: "clipboard" },
        ...(currentRole === "admin_operational"
          ? [
              {
                title: "Driver",
                path: "/admin/account/driver",
                icon: "user",
                isActive: (pathname) => pathname.startsWith("/admin/account/driver"),
              },
            ]
          : []),
      ],
    },
    {
      key: "operations",
      title: t("admin.section_operations", "Operations"),
      items: [
        { title: t("admin.menu_pickup_data", "Pickup Data"), path: "/admin/pickup", icon: "clipboard" },
        { title: t("admin.menu_route_optimization", "Route Optimization"), path: "/admin/route", icon: "route" },
        { title: t("admin.menu_route_monitoring", "Route Monitoring"), path: "/admin/monitoring", icon: "activity" },
      ],
    },
    {
      key: "resources",
      title: t("admin.section_resources", "Resources"),
      items: [
        { title: t("admin.menu_driver_management", "Driver Management"), path: "/admin/driver", icon: "user" },
        { title: t("admin.menu_vehicle_management", "Vehicle Management"), path: "/admin/vehicle", icon: "truck" },
        { title: t("admin.menu_pickup_nodes", "Pickup Nodes"), path: "/admin/pickup-nodes", icon: "pin" },
        { title: t("admin.menu_pickup_schedules", "Pickup Schedules"), path: "/admin/pickup-schedules", icon: "calendar" },
        { title: t("admin.menu_depot_management", "Depot Management"), path: "/admin/depots", icon: "building" },
      ],
    },
    {
      key: "reports",
      title: t("admin.section_reports", "Reports"),
      items: [
        { title: t("admin.menu_route_summary", "Route Summary"), path: "/admin/report-route", icon: "clock" },
        { title: t("admin.menu_issue_summary", "Issue Summary"), path: "/admin/report-issue", icon: "alert" },
      ],
    },
    {
      key: "settings",
      title: t("admin.section_settings", "Settings"),
      items: [{ title: t("admin.menu_profile", "Profile"), path: "/admin/profile", icon: "user" }],
    },
  ]

  return (
    <WorkspaceLayoutShell
      brand="Route DSS"
      accountLabel="Operations workspace"
      standaloneItems={standaloneItems}
      sections={sections}
      sectionLabel=""
      storageKey="admin-sidebar-collapsed"
      sectionStorageKey="admin-sidebar-sections"
      homePath="/admin/dashboard"
    >
      <div className="space-y-6">
        {showRouteScopeNotice ? (
          <NoticeBanner
            message={routeScopeMessage}
            tone="info"
          />
        ) : null}
        {children}
      </div>
    </WorkspaceLayoutShell>
  )
}

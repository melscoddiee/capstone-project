import WorkspaceLayoutShell from "./WorkspaceLayoutShell"
import { useAuth } from "../../context/AuthContext"
import { getEffectiveRole } from "../../utils/authFlow"

function buildAccountMenu(role) {
  const standaloneItems = [
    {
      title: "Dashboard",
      path: "/admin/account",
      icon: "dashboard",
      isActive: (pathname) => pathname === "/admin/account",
    },
  ]

  const roleItems = role === "admin_operational"
    ? [
        {
          title: "Driver",
          path: "/admin/account/driver",
          icon: "user",
          isActive: (pathname) => pathname.startsWith("/admin/account/driver"),
        },
      ]
    : [
        {
          title: "Super Admin",
          path: "/admin/account/super_admin",
          icon: "shield",
          isActive: (pathname) => pathname.startsWith("/admin/account/super_admin"),
        },
        {
          title: "Admin Operational",
          path: "/admin/account/admin_operational",
          icon: "users",
          isActive: (pathname) => pathname.startsWith("/admin/account/admin_operational"),
        },
        {
          title: "Driver",
          path: "/admin/account/driver",
          icon: "user",
          isActive: (pathname) => pathname.startsWith("/admin/account/driver"),
        },
        {
          title: "Vendor",
          path: "/admin/account/vendor",
          icon: "building",
          isActive: (pathname) => pathname.startsWith("/admin/account/vendor"),
        },
        {
          title: "Procurement Staff",
          path: "/admin/account/procurement_staff",
          icon: "clipboard",
          isActive: (pathname) => pathname.startsWith("/admin/account/procurement_staff"),
        },
      ]

  return {
    standaloneItems,
    sections: [
      {
        key: "accounts",
        title: "Account Management",
        items: roleItems,
      },
    ],
  }
}

export default function AccountManagementLayout({ children }) {
  const { user } = useAuth()
  const role = getEffectiveRole(user)
  const { standaloneItems, sections } = buildAccountMenu(role)

  return (
    <WorkspaceLayoutShell
      brand="Route DSS"
      accountLabel="Account management"
      standaloneItems={standaloneItems}
      sections={sections}
      sectionLabel="Admin"
      storageKey="account-sidebar-collapsed"
      sectionStorageKey="account-sidebar-sections"
      homePath="/admin/account"
    >
      {children}
    </WorkspaceLayoutShell>
  )
}

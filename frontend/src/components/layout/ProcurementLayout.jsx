import WorkspaceLayoutShell from "./WorkspaceLayoutShell"

const MENU = [
  { title: "Dashboard", path: "/procurement/dashboard", icon: "dashboard", match: ["/procurement/dashboard"] },
  { title: "Vendor Qualification", path: "/procurement/vendors", icon: "building", match: ["/procurement/vendors"] },
  {
    title: "Vendor Selection",
    path: "/procurement/recommendations",
    icon: "clipboard",
    match: ["/procurement/recommendations", "/procurement/ranking"],
  },
  {
    title: "Monthly Monitoring",
    path: "/procurement/evaluation",
    icon: "clipboard",
    match: ["/procurement/evaluation", "/procurement/evaluations"],
  },
  {
    title: "Vendor Analytics",
    path: "/procurement/analytics",
    icon: "barChart",
    match: ["/procurement/analytics", "/procurement/history"],
  },
  {
    title: "Criteria",
    path: "/procurement/evaluation-criteria",
    icon: "shield",
    match: ["/procurement/evaluation-criteria"],
  },
  { title: "Profile", path: "/procurement/profile", icon: "user", match: ["/procurement/profile"] },
]

export default function ProcurementLayout({ children }) {
  return (
    <WorkspaceLayoutShell
      brand="Vendor DSS"
      accountLabel="Procurement workspace"
      menu={MENU}
      sectionLabel="Procurement"
      storageKey="procurement-sidebar-collapsed"
      homePath="/procurement/dashboard"
    >
      {children}
    </WorkspaceLayoutShell>
  )
}

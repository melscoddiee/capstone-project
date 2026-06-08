import WorkspaceLayoutShell from "./WorkspaceLayoutShell"

const MENU = [
  { title: "Home", path: "/procurement/dashboard", icon: "dashboard", match: ["/procurement/dashboard"] },
  { title: "Vendor Review", path: "/procurement/vendors", icon: "building", match: ["/procurement/vendors"] },
  {
    title: "Ranking & Recommendation",
    path: "/procurement/recommendations",
    icon: "clipboard",
    match: ["/procurement/recommendations", "/procurement/ranking"],
  },
  {
    title: "Evaluation",
    path: "/procurement/evaluation",
    icon: "clipboard",
    match: ["/procurement/evaluation", "/procurement/evaluations"],
  },
  {
    title: "Analytics",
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

import WorkspaceLayoutShell from "./WorkspaceLayoutShell"
import { usePreferences } from "../../hooks/usePreferences"

export default function ProcurementLayout({ children }) {
  const { t } = usePreferences()
  const menu = [
    { title: t("procurement.menu_home", "Home"), path: "/procurement/dashboard", icon: "dashboard", match: ["/procurement/dashboard"] },
    { title: t("procurement.menu_vendor_review", "Vendor Review"), path: "/procurement/vendors", icon: "building", match: ["/procurement/vendors"] },
    {
      title: t("procurement.menu_ranking", "Ranking & Recommendation"),
      path: "/procurement/recommendations",
      icon: "clipboard",
      match: ["/procurement/recommendations", "/procurement/ranking"],
    },
    {
      title: t("procurement.menu_evaluation", "Evaluation"),
      path: "/procurement/evaluation",
      icon: "clipboard",
      match: ["/procurement/evaluation", "/procurement/evaluations"],
    },
    { title: t("procurement.menu_profile", "Profile"), path: "/procurement/profile", icon: "user", match: ["/procurement/profile"] },
  ]

  return (
    <WorkspaceLayoutShell
      brand="Vendor DSS"
      accountLabel={t("procurement.workspace_label", "Procurement workspace")}
      menu={menu}
      sectionLabel="Procurement"
      storageKey="procurement-sidebar-collapsed"
      homePath="/procurement/dashboard"
    >
      {children}
    </WorkspaceLayoutShell>
  )
}

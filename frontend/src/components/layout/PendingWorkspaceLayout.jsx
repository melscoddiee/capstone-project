import WorkspaceLayoutShell from "./WorkspaceLayoutShell"
import NoticeBanner from "../ui/NoticeBanner"

import { useAuth } from "../../hooks/useAuth"
import { usePreferences } from "../../hooks/usePreferences"
import { getPendingRoute, getRoleLabel, getEffectiveRole } from "../../utils/authFlow"

export default function PendingWorkspaceLayout({ children, headerActions = null }) {
  const { user, authIssue, clearAuthIssue } = useAuth()
  const { t } = usePreferences()
  const role = getEffectiveRole(user)
  const roleLabel = getRoleLabel(role)
  const profilePath = role === "vendor" ? "/vendor/setup" : "/onboarding"

  const menu = [
    {
      title: t("common.dashboard", "Dashboard"),
      path: "/waiting-approval",
      icon: "dashboard",
      match: ["/waiting-approval"],
    },
    {
      title: t("common.profile", "Profile"),
      path: profilePath,
      icon: "user",
      match: [profilePath],
    },
  ]

  return (
    <WorkspaceLayoutShell
      brand={t("workspace.access_suffix", "{role} Access", { role: roleLabel })}
      accountLabel={t("workspace.pending", "Pending workspace")}
      menu={menu}
      sectionLabel={t("workspace.onboarding", "Onboarding")}
      storageKey="pending-workspace-sidebar-collapsed"
      homePath={getPendingRoute(user)}
      headerActions={headerActions}
      mobileNavVariant="bottom"
      mobileHeaderAction="logout"
    >
      <div className="space-y-6">
        {authIssue?.message ? (
          <NoticeBanner
            message={authIssue.message}
            tone={authIssue.tone || "error"}
            onClose={clearAuthIssue}
          />
        ) : null}
        {children}
      </div>
    </WorkspaceLayoutShell>
  )
}

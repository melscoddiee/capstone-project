import WorkspaceLayoutShell from "./WorkspaceLayoutShell"
import NoticeBanner from "../ui/NoticeBanner"

import { useAuth } from "../../hooks/useAuth"
import { getPendingRoute, getRoleLabel, getEffectiveRole } from "../../utils/authFlow"

export default function PendingWorkspaceLayout({ children, headerActions = null }) {
  const { user, authIssue, clearAuthIssue } = useAuth()
  const role = getEffectiveRole(user)
  const roleLabel = getRoleLabel(role)
  const profilePath = role === "vendor" ? "/vendor/setup" : "/onboarding"

  const menu = [
    {
      title: "Dashboard",
      path: "/waiting-approval",
      icon: "dashboard",
      match: ["/waiting-approval"],
    },
    {
      title: "Profile",
      path: profilePath,
      icon: "user",
      match: [profilePath],
    },
  ]

  return (
    <WorkspaceLayoutShell
      brand={`${roleLabel} Access`}
      accountLabel="Pending workspace"
      menu={menu}
      sectionLabel="Onboarding"
      storageKey="pending-workspace-sidebar-collapsed"
      homePath={getPendingRoute(user)}
      headerActions={headerActions}
      mobileNavVariant="bottom"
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

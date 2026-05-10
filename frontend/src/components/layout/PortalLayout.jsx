import WorkspaceLayoutShell from "./WorkspaceLayoutShell"

export default function PortalLayout({
  brand = "Waste4Change",
  accountLabel = "Operations Account",
  menu = [],
  children,
}) {
  return (
    <WorkspaceLayoutShell
      brand={brand}
      accountLabel={accountLabel}
      menu={menu}
      sectionLabel="Workspace"
      storageKey={`portal-sidebar-${brand.toLowerCase().replace(/\s+/g, "-")}`}
      homePath={menu[0]?.path || "/"}
    >
      {children}
    </WorkspaceLayoutShell>
  )
}

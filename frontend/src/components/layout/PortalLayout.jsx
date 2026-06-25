import RoleMobileLayout from "./RoleMobileLayout"

export default function PortalLayout({
  brand = "Waste4Change",
  accountLabel = "Operations Account",
  menu = [],
  children,
  mobileTitle,
  mobileSubtitle,
  mobileMenuPaths,
  shellClassName = "vendor-role-mobile-shell",
}) {
  const resolvedMobileMenuPaths = mobileMenuPaths || (
    menu.some((item) => String(item.path || "").startsWith("/vendor/"))
      ? ["/vendor/notifications", "/vendor/dashboard", "/vendor/feedback", "/vendor/profile"]
      : []
  )

  return (
    <RoleMobileLayout
      brand={brand}
      accountLabel={accountLabel}
      menu={menu}
      mobileTitle={mobileTitle}
      mobileSubtitle={mobileSubtitle}
      mobileMenuPaths={resolvedMobileMenuPaths}
      shellClassName={shellClassName}
      storageKey={`portal-sidebar-${brand.toLowerCase().replace(/\s+/g, "-")}`}
      homePath={menu[0]?.path || "/"}
      fallbackBackPath={menu[0]?.path || "/"}
    >
      {children}
    </RoleMobileLayout>
  )
}

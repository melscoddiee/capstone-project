import RoleMobileLayout from "./RoleMobileLayout"

export default function PortalLayout({
  brand = "Waste4Change",
  accountLabel = "Operations Account",
  menu = [],
  children,
  mobileTitle,
  mobileSubtitle,
  shellClassName = "vendor-role-mobile-shell",
}) {
  return (
    <RoleMobileLayout
      brand={brand}
      accountLabel={accountLabel}
      menu={menu}
      mobileTitle={mobileTitle}
      mobileSubtitle={mobileSubtitle}
      shellClassName={shellClassName}
      storageKey={`portal-sidebar-${brand.toLowerCase().replace(/\s+/g, "-")}`}
      homePath={menu[0]?.path || "/"}
      fallbackBackPath={menu[0]?.path || "/"}
    >
      {children}
    </RoleMobileLayout>
  )
}

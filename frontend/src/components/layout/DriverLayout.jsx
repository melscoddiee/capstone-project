import RoleMobileLayout from "./RoleMobileLayout"

const DRIVER_MOBILE_MENU_PATHS = [
  "/driver/history",
  "/driver/route",
  "/driver/dashboard",
  "/driver/notifications",
  "/driver/profile",
]

export default function DriverLayout(props) {
  return (
    <RoleMobileLayout
      storageKey="driver-sidebar-collapsed"
      fallbackBackPath="/driver/dashboard"
      mobileMenuPaths={DRIVER_MOBILE_MENU_PATHS}
      {...props}
    />
  )
}

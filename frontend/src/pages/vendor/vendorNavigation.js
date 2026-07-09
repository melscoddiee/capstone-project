export function getVendorMenu(t) {
  const translate = typeof t === "function" ? t : (_key, fallback) => fallback
  return [
    { label: translate("vendor.nav.home", "Home"), path: "/vendor/dashboard", icon: "dashboard" },
    {
      label: translate("vendor.nav.profile", "Profile"),
      path: "/vendor/profile",
      icon: "profile",
      match: ["/vendor/profile", "/vendor/setup"],
    },
    {
      label: translate("vendor.nav.notifications", "Notifications"),
      path: "/vendor/notifications",
      icon: "bell",
      match: ["/vendor/notifications"],
    },
    {
      label: translate("vendor.nav.performance", "Performance"),
      path: "/vendor/feedback",
      icon: "barChart",
      match: ["/vendor/feedback", "/vendor/analytics"],
    },
  ]
}

// Backwards-compatible static export (Indonesian defaults) for any call site
// that has not yet been migrated to the language-aware getVendorMenu(t).
export const VENDOR_MENU = getVendorMenu((_key, fallback) => {
  const idDefaults = {
    "vendor.nav.home": "Beranda",
    "vendor.nav.profile": "Profil",
    "vendor.nav.notifications": "Notifikasi",
    "vendor.nav.performance": "Performa",
  }
  return idDefaults[_key] || fallback
})

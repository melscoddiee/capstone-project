export const VENDOR_MENU = [
  { label: "Beranda", path: "/vendor/dashboard", icon: "dashboard" },
  {
    label: "Profil",
    path: "/vendor/profile",
    icon: "profile",
    match: ["/vendor/profile", "/vendor/setup"],
  },
  {
    label: "Notifikasi",
    path: "/vendor/notifications",
    icon: "bell",
    match: ["/vendor/notifications"],
  },
  {
    label: "Performa",
    path: "/vendor/feedback",
    icon: "barChart",
    match: ["/vendor/feedback", "/vendor/analytics"],
  },
]

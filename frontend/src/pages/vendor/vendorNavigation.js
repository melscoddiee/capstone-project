export const VENDOR_MENU = [
  { label: "Home", path: "/vendor/dashboard", icon: "dashboard" },
  {
    label: "Company Profile",
    path: "/vendor/profile",
    icon: "building",
    match: ["/vendor/profile", "/vendor/setup", "/vendor/documents"],
  },
  {
    label: "Performance Feedback",
    path: "/vendor/feedback",
    icon: "barChart",
    match: ["/vendor/feedback", "/vendor/analytics"],
  },
  { label: "Notifications", path: "/vendor/notifications", icon: "bell" },
]

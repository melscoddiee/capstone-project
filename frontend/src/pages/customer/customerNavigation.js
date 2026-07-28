export function getCustomerMenu(t) {
  return [
    {
      label: t("customer.nav.home", "Home"),
      path: "/customer/dashboard",
      icon: "home",
      match: ["/customer/dashboard", "/customer/service-registration"],
    },
    {
      label: t("customer.nav.schedule", "Schedule"),
      path: "/customer/pickup-status",
      icon: "calendar",
    },
    {
      label: t("customer.nav.profile", "Profile"),
      path: "/customer/profile",
      icon: "profile",
    },
  ]
}

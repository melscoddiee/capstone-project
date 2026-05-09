import AdminOperationalPage from "./AdminOperationalPage"

export default function IssueSummary() {
  return (
    <AdminOperationalPage
      eyebrow="Operational Report"
      title="Issue summary"
      description="Coordinate operational issues from pickup, driver, vehicle, and route workflows in a centralized admin view."
      icon="alert"
      primaryAction={{ label: "Open Pickup Operations", path: "/admin/pickup", icon: "clipboard" }}
      secondaryAction={{ label: "Open Driver Management", path: "/admin/driver", icon: "users" }}
      focusItems={[
        "Track operational issues that need admin follow-up.",
        "Coordinate handoffs between drivers, vehicles, and logistics workflow.",
        "Separate operational issue handling from procurement evaluation.",
        "Keep admin decisions management-focused and non-analytical.",
      ]}
    />
  )
}

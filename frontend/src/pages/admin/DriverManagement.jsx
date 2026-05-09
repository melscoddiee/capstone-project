import AdminOperationalPage from "./AdminOperationalPage"

export default function DriverManagement() {
  return (
    <AdminOperationalPage
      eyebrow="Resource Management"
      title="Driver management"
      description="Coordinate driver readiness and account-related follow-up from the admin operations workspace."
      icon="users"
      primaryAction={{ label: "Review Driver Accounts", path: "/admin/account/driver", icon: "users" }}
      secondaryAction={{ label: "Open Pickup Operations", path: "/admin/pickup", icon: "clipboard" }}
      focusItems={[
        "Manage driver coordination and operational readiness.",
        "Review driver account approvals through account governance.",
        "Support pickup and route execution with driver availability.",
        "Keep driver management separate from vendor KPI scoring.",
      ]}
    />
  )
}

import AdminOperationalPage from "./AdminOperationalPage"

export default function RouteOptimization() {
  return (
    <AdminOperationalPage
      eyebrow="Logistics Workflow"
      title="Route optimization"
      description="Access the operational route planning area without mixing route operations with procurement evaluation."
      icon="activity"
      primaryAction={{ label: "Open Route Monitoring", path: "/admin/monitoring", icon: "barChart" }}
      secondaryAction={{ label: "View Route Summary", path: "/admin/report-route", icon: "file" }}
      focusItems={[
        "Support logistics routing and operational route review.",
        "Coordinate route execution with pickup and driver activity.",
        "Keep route-related decisions outside procurement KPI scoring.",
        "Use procurement only for vendor evaluation intelligence.",
      ]}
    />
  )
}

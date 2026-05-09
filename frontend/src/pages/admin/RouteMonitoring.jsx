import AdminOperationalPage from "./AdminOperationalPage"

export default function RouteMonitoring() {
  return (
    <AdminOperationalPage
      eyebrow="Logistics Workflow"
      title="Route monitoring"
      description="Track route execution from the admin operations hub and coordinate exceptions with the relevant team."
      icon="barChart"
      primaryAction={{ label: "Review Pickup Operations", path: "/admin/pickup", icon: "clipboard" }}
      secondaryAction={{ label: "View Issue Summary", path: "/admin/report-issue", icon: "alert" }}
      focusItems={[
        "Monitor active route workflow and operational exceptions.",
        "Coordinate with drivers and vehicle resources.",
        "Keep monitoring focused on logistics execution.",
        "Keep procurement evaluation intelligence out of admin operations pages.",
      ]}
    />
  )
}

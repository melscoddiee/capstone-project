import AdminOperationalPage from "./AdminOperationalPage"

export default function RouteSummary() {
  return (
    <AdminOperationalPage
      eyebrow="Operational Report"
      title="Route summary"
      description="Review lightweight route operations summaries for management follow-up and logistics coordination."
      icon="file"
      primaryAction={{ label: "Open Route Monitoring", path: "/admin/monitoring", icon: "barChart" }}
      secondaryAction={{ label: "Open Route Optimization", path: "/admin/route", icon: "activity" }}
      focusItems={[
        "Summarize route activity for operational management.",
        "Support logistics coordination and issue follow-up.",
        "Keep route reporting separate from vendor evaluation analytics.",
        "Procurement remains responsible for vendor evaluation outputs.",
      ]}
    />
  )
}

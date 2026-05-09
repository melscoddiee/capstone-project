import AdminOperationalPage from "./AdminOperationalPage"

export default function VehicleManagement() {
  return (
    <AdminOperationalPage
      eyebrow="Resource Management"
      title="Vehicle management"
      description="Coordinate vehicle readiness and logistics resource availability for route and pickup operations."
      icon="shield"
      primaryAction={{ label: "Open Route Monitoring", path: "/admin/monitoring", icon: "barChart" }}
      secondaryAction={{ label: "Open Pickup Operations", path: "/admin/pickup", icon: "clipboard" }}
      focusItems={[
        "Support vehicle readiness for operational execution.",
        "Coordinate with drivers and route planning workflows.",
        "Keep fleet coordination centralized under admin.",
        "Avoid exposing procurement vendor intelligence in admin pages.",
      ]}
    />
  )
}

import AdminOperationalPage from "./AdminOperationalPage"

export default function PickupData() {
  return (
    <AdminOperationalPage
      eyebrow="Pickup Operations"
      title="Pickup operations"
      description="Coordinate incoming pickup activity and keep the logistics workflow visible for the operations team."
      icon="clipboard"
      primaryAction={{ label: "Open Driver Management", path: "/admin/driver", icon: "users" }}
      secondaryAction={{ label: "Review Issue Summary", path: "/admin/report-issue", icon: "alert" }}
      focusItems={[
        "Monitor pickup readiness and operational follow-up.",
        "Coordinate drivers, vehicles, and field execution.",
        "Escalate operational issues without changing procurement evaluation data.",
        "Keep pickup workflow separate from procurement scoring.",
      ]}
    />
  )
}

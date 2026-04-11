import { useMemo, useState } from "react"
import { useAuth } from "../../context/AuthContext"
import PortalLayout from "../../components/layout/PortalLayout"
import routeImage from "../../assets/images/route.jpg"

const DRIVER_MENU = [
  { label: "Dashboard", path: "/driver/dashboard" },
  { label: "Route" },
  { label: "History" },
  { label: "Notifications" },
  { label: "Profile" },
]

function ContentCard({ children, className = "" }) {
  return (
    <div className={`rounded-[28px] bg-white p-5 shadow-sm ring-1 ring-slate-100 ${className}`}>
      {children}
    </div>
  )
}

export default function DriverDashboard() {
  const { user } = useAuth()
  const [activePanel, setActivePanel] = useState("Route")

  const panelContent = useMemo(() => {
    if (activePanel === "History") {
      return (
        <div className="grid gap-4">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Route History</p>
            <div className="mt-4 grid gap-3 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="font-semibold text-slate-900">Cluster 2 Delivery</p>
                <p className="mt-1">7 stops completed - 50 km - 2h 25m</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="font-semibold text-slate-900">Denpasar Barat Pickup</p>
                <p className="mt-1">5 stops completed - 34 km - 1h 40m</p>
              </div>
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "Notifications") {
      return (
        <div className="grid gap-4">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Notifications</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                Next pickup ready at Node 5. Confirm when you arrive at the site.
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
                Vehicle inspection reminder: complete your daily checklist before 08:15.
              </div>
            </div>
          </ContentCard>
        </div>
      )
    }

    if (activePanel === "Profile") {
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Driver Profile</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Full Name</span>
                <span className="font-medium text-slate-900">{user?.full_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Username</span>
                <span className="font-medium text-slate-900">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Site</span>
                <span className="font-medium capitalize text-slate-900">{user?.site || "-"}</span>
              </div>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-xl font-semibold text-slate-900">Vehicle Snapshot</p>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Assigned Truck: Truck 3
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Cluster: Cluster 2
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                Operational Status: Ready
              </div>
            </div>
          </ContentCard>
        </div>
      )
    }

    return (
      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <ContentCard className="overflow-hidden p-0">
          <div
            className="relative min-h-[320px] bg-cover bg-center"
            style={{ backgroundImage: `url(${routeImage})` }}
          >
            <div className="absolute inset-0 bg-slate-900/15" />
            <div className="relative p-5">
              <div className="max-w-md rounded-[28px] bg-white/95 p-5 shadow-xl backdrop-blur">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-2xl font-semibold text-slate-900">Today&apos;s Route</p>
                    <div className="mt-4 space-y-2 text-[15px] text-slate-600">
                      <p>Truck 3</p>
                      <p>Cluster 2</p>
                      <p>7 Locations</p>
                      <p>50 km</p>
                      <p>Estimated 2h 25m</p>
                    </div>
                  </div>
                  <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-slate-500">
                    x
                  </button>
                </div>

                <button
                  type="button"
                  className="mt-5 w-full rounded-2xl bg-teal-700 py-3 text-base font-semibold text-white shadow-lg shadow-teal-200 transition hover:bg-teal-800"
                >
                  Start
                </button>

                <button
                  type="button"
                  className="mt-3 w-full text-sm font-medium text-slate-400"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </ContentCard>

        <div className="space-y-4">
          <ContentCard>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
              Route In Progress
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                Tracking Active
              </span>
              <span>Start Time: 8:30 AM</span>
              <span>Stops Remaining: 6</span>
            </div>
          </ContentCard>

          <ContentCard>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
              Next Stop
            </p>
            <p className="mt-3 text-2xl font-semibold text-slate-900">Node 5</p>
            <p className="text-slate-500">Denpasar Barat</p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-500">
              <span>Distance 3.2 km</span>
              <span>ETA 10 minutes</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                className="rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white"
              >
                Navigate
              </button>
              <button
                type="button"
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
              >
                Confirm Pickup
              </button>
            </div>
          </ContentCard>
        </div>
      </div>
    )
  }, [activePanel, user])

  return (
    <PortalLayout
      brand="Driver Workspace"
      accountLabel="Operational Driver"
      menu={DRIVER_MENU}
    >
      <div className="space-y-6">
        <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100 lg:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
                Daily Route Overview
              </p>
              <h1 className="mt-3 text-3xl font-semibold leading-tight text-slate-900 lg:text-4xl">
                Good Morning, {user?.full_name || "Driver"}!
              </h1>
              <p className="mt-3 max-w-2xl text-base text-slate-500 lg:text-lg">
                Check today&apos;s route, monitor active pickups, and keep your driver workflow ready from one responsive workspace.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {["Route", "History", "Notifications", "Profile"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setActivePanel(item)}
                  className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                    activePanel === item
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        {panelContent}
      </div>
    </PortalLayout>
  )
}

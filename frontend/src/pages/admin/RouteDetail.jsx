import { useEffect, useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import RouteExecutionMap from "../../components/maps/RouteExecutionMap"
import Button from "../../components/ui/Button"
import { getDrivers } from "../../lib/resourceApi"
import { assignRouteDriver, getRouteDetail } from "../../lib/routeApi"

function formatDateTime(value) {
  if (!value) return "-"
  return new Date(value).toLocaleString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  })
}

function minutesToText(value) {
  if (!value && value !== 0) return "-"
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function StatusBadge({ value }) {
  const tones = {
    optimized: "bg-emerald-100 text-emerald-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
    completed: "bg-teal-100 text-teal-700",
    cancelled: "bg-rose-100 text-rose-700",
    pending: "bg-slate-100 text-slate-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {(value || "-").replaceAll("_", " ")}
    </span>
  )
}

function StatCard({ label, value, helper }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
      {helper ? <p className="mt-2 text-xs text-slate-500">{helper}</p> : null}
    </div>
  )
}

export default function RouteDetailPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { routeId } = useParams()
  const [routeDetail, setRouteDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [drivers, setDrivers] = useState([])
  const [selectedDriverId, setSelectedDriverId] = useState("")
  const [assigning, setAssigning] = useState(false)
  const backSearch = searchParams.toString()

  useEffect(() => {
    let active = true

    async function loadRoute() {
      setLoading(true)
      setError("")

      try {
        const result = await getRouteDetail(routeId)
        if (active) setRouteDetail(result)
      } catch (err) {
        if (active) setError(err.message || "Failed to load route detail")
      } finally {
        if (active) setLoading(false)
      }
    }

    if (routeId) {
      loadRoute()
    }

    return () => {
      active = false
    }
  }, [routeId])

  useEffect(() => {
    let active = true

    async function loadDrivers() {
      try {
        const rows = await getDrivers()
        if (!active) return
        setDrivers(rows.filter((row) => row.status === "active"))
      } catch (_err) {
        if (!active) return
        setDrivers([])
      }
    }

    loadDrivers()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!routeDetail?.driver_code || !drivers.length) return
    const assigned = drivers.find((driver) => driver.driver_code === routeDetail.driver_code)
    if (assigned) {
      setSelectedDriverId(assigned.id)
    }
  }, [drivers, routeDetail?.driver_code])

  const routeMetrics = useMemo(() => {
    const stops = routeDetail?.stops || []
    const totalLegDistance = stops.reduce((sum, stop) => sum + (Number(stop.distance_from_prev_km) || 0), 0)
    const totalTravelTime = stops.reduce((sum, stop) => sum + (Number(stop.travel_time_from_prev_min) || 0), 0)
    return {
      totalStops: stops.length,
      totalLegDistance: totalLegDistance.toFixed(1),
      totalTravelTime,
    }
  }, [routeDetail])

  async function handleAssignDriver() {
    if (!selectedDriverId || !routeDetail?.route_id) return

    setAssigning(true)
    setError("")

    try {
      await assignRouteDriver(routeDetail.route_id, selectedDriverId)
      const refreshed = await getRouteDetail(routeDetail.route_id)
      setRouteDetail(refreshed)
    } catch (err) {
      setError(err.message || "Failed to assign driver")
    } finally {
      setAssigning(false)
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">Route Detail</p>
            <h1 className="mt-2 text-3xl font-semibold text-slate-900">{routeDetail?.route_code || "Route Detail"}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              Review the finalized stop order produced by the optimization engine before dispatch and map visualization.
            </p>
          </div>

          <div className="flex gap-3">
            <div className="w-40">
              <Button
                onClick={() => navigate(`/admin/route${backSearch ? `?${backSearch}` : ""}`)}
                className="bg-slate-700 hover:bg-slate-800"
              >
                Back to Route Run
              </Button>
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="xl:col-span-2 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="border-l-4 border-teal-600 pl-4">
              <h2 className="text-xl font-semibold text-slate-900">Route Map</h2>
              <p className="mt-1 text-sm text-slate-500">
                Visualize depot, route path, and stop order directly from the GA result returned by the backend.
              </p>
            </div>
            <div className="mt-5">
              {loading ? (
                <div className="flex h-[460px] items-center justify-center rounded-[28px] border border-slate-200 bg-slate-50 text-sm text-slate-400">
                  Loading route map...
                </div>
              ) : (
                <RouteExecutionMap routeDetail={routeDetail} />
              )}
            </div>
          </div>

          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Stop Sequence</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Job</th>
                    <th className="px-4 py-3 font-semibold">Node</th>
                    <th className="px-4 py-3 font-semibold">Address</th>
                    <th className="px-4 py-3 font-semibold">ETA</th>
                    <th className="px-4 py-3 font-semibold">Distance Prev</th>
                    <th className="px-4 py-3 font-semibold">Travel Time</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {loading && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Loading route detail...
                      </td>
                    </tr>
                  )}
                  {!loading && (routeDetail?.stops || []).length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        No stops found for this route.
                      </td>
                    </tr>
                  )}
                  {(routeDetail?.stops || []).map((stop) => (
                    <tr key={`${stop.job_code}-${stop.stop_order}`}>
                      <td className="px-4 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white">
                          {stop.stop_order}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{stop.job_code}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{stop.node_code}</p>
                        <p className="text-xs text-slate-500">{stop.node_name}</p>
                      </td>
                      <td className="px-4 py-3 max-w-[280px] text-slate-600">{stop.location}</td>
                      <td className="px-4 py-3">{formatDateTime(stop.arrival_eta)}</td>
                      <td className="px-4 py-3">{stop.distance_from_prev_km} km</td>
                      <td className="px-4 py-3">{minutesToText(stop.travel_time_from_prev_min)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={stop.stop_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-xl font-semibold text-slate-900">Route Summary</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <StatCard label="Route Code" value={routeDetail?.route_code || "-"} />
                <StatCard label="Cluster" value={routeDetail?.cluster_code || "-"} />
                <StatCard label="Vehicle" value={routeDetail?.vehicle_code || "-"} />
                <StatCard label="Driver" value={routeDetail?.driver_code || "Not assigned"} />
                <StatCard label="Depot" value={routeDetail?.depot_code || "-"} />
                <StatCard label="Distance" value={routeDetail ? `${routeDetail.total_distance_km} km` : "-"} />
                <StatCard label="Estimated Duration" value={minutesToText(routeDetail?.estimated_duration_min)} />
                <StatCard label="Estimated Fuel" value={routeDetail ? `${routeDetail.estimated_fuel_l} L` : "-"} />
                <StatCard label="Route Status" value={<StatusBadge value={routeDetail?.route_status || "pending"} />} />
              </div>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-xl font-semibold text-slate-900">Driver Assignment</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Assign this route to one active driver so the route becomes visible in the driver workspace prototype.
              </p>
              <div className="mt-4 space-y-4">
                <select
                  value={selectedDriverId}
                  onChange={(event) => setSelectedDriverId(event.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-teal-400"
                >
                  <option value="">Select active driver</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driver.driver_code} - {driver.full_name}
                    </option>
                  ))}
                </select>
                <div className="max-w-xs">
                  <Button onClick={handleAssignDriver} loading={assigning} disabled={!selectedDriverId}>
                    Assign Route to Driver
                  </Button>
                </div>
                {routeDetail?.driver_code ? (
                  <p className="text-sm text-emerald-700">
                    Current assignment: <span className="font-semibold">{routeDetail.driver_code}</span>
                  </p>
                ) : (
                  <p className="text-sm text-slate-500">No driver has been assigned to this route yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <h2 className="text-xl font-semibold text-slate-900">Operational Snapshot</h2>
              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Total Stops</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{routeMetrics.totalStops}</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Visible Inter-stop Distance</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{routeMetrics.totalLegDistance} km</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Travel Time Between Stops</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{minutesToText(routeMetrics.totalTravelTime)}</p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-dashed border-teal-200 bg-teal-50/60 p-5">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">Next Step</p>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Halaman ini sekarang menjadi dasar untuk visualisasi map. Setelah ini kita bisa langsung pasang Leaflet memakai
                `route_path` dan marker urutan stop yang sudah tersedia dari backend.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}

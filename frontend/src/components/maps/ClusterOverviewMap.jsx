import { CircleMarker, MapContainer, Marker, Popup, TileLayer } from "react-leaflet"
import {
  MAP_COLORS,
  createBadgeIcon,
  createDepotIcon,
  createPinIcon,
  hasValidCoordinates,
} from "./mapUtils"
import MapAutoFit from "./MapAutoFit"
import { usePreferences } from "../../hooks/usePreferences"

function buildClusterLayers(run, jobs) {
  const clusters = run?.clusters || []
  const depot = run?.depot
  const depotPoint = hasValidCoordinates(depot?.latitude, depot?.longitude)
    ? {
        key: depot.depot_code || "DEPOT",
        lat: depot.latitude,
        lng: depot.longitude,
        code: depot.depot_code || "DEPOT",
      }
    : null
  if (clusters.length === 0) {
    return {
      points: jobs
        .filter((job) => hasValidCoordinates(job.latitude, job.longitude))
        .map((job) => ({
          key: job.job_code,
          lat: job.latitude,
          lng: job.longitude,
          color: "#0f766e",
          label: job.node_code || job.job_code,
          area: job.service_area || "Unassigned",
          bags: job.estimated_bag_count,
        })),
      centroids: [],
      depot: depotPoint,
    }
  }

  const points = []
  const centroids = []

  clusters.forEach((cluster, index) => {
    const color = MAP_COLORS[index % MAP_COLORS.length]
    ;(cluster.jobs || []).forEach((job) => {
      if (!hasValidCoordinates(job.latitude, job.longitude)) return
      points.push({
        key: `${cluster.cluster_id}-${job.job_code}`,
        lat: job.latitude,
        lng: job.longitude,
        color,
        label: job.node_code || job.job_code,
        area: cluster.area_label || job.service_area || "Unassigned",
        bags: job.estimated_bag_count,
        clusterCode: cluster.cluster_code,
      })
    })

    if (hasValidCoordinates(cluster.centroid_latitude, cluster.centroid_longitude)) {
      centroids.push({
        key: cluster.cluster_id,
        lat: cluster.centroid_latitude,
        lng: cluster.centroid_longitude,
        color,
        label: cluster.cluster_code?.replace("CL-", "") || String(index + 1),
        area: cluster.area_label || "Unassigned",
        vehicleCode: cluster.vehicle_code || "-",
        totalJobs: cluster.total_jobs || 0,
      })
    }
  })

  return { points, centroids, depot: depotPoint }
}

function getRouteTone(routeStatus) {
  switch (routeStatus) {
    case "in_progress":
      return { color: "#0f766e", label: "Live" }
    case "completed":
      return { color: "#16a34a", label: "Done" }
    case "pending_driver_confirmation":
      return { color: "#d97706", label: "Pending" }
    case "confirmed":
      return { color: "#2563eb", label: "Confirmed" }
    default:
      return { color: "#64748b", label: "Route" }
  }
}

function buildRouteMarkers(routes) {
  return (routes || [])
    .filter((route) =>
      hasValidCoordinates(route.latest_location?.latitude, route.latest_location?.longitude)
    )
    .map((route, index) => {
      const tone = getRouteTone(route.route_status)
      return {
        key: route.route_id || `${route.route_code}-${index}`,
        lat: route.latest_location.latitude,
        lng: route.latest_location.longitude,
        routeCode: route.route_code || "-",
        vehicleCode: route.vehicle_code || "-",
        driverName: route.driver_name || "-",
        status: route.route_status || "-",
        completedStops: route.completed_stops || 0,
        totalStops: route.total_stops || 0,
        updatedAt: route.latest_location?.recorded_at || route.updated_at || "",
        color: tone.color,
        toneLabel: tone.label,
        label: String(route.route_code || `R${index + 1}`).replace("RTE-", ""),
      }
    })
}

export default function ClusterOverviewMap({
  jobs,
  run,
  routes = [],
  mode = "coverage",
  heightClass = "h-[500px] w-full lg:h-[620px]",
  containerClass = "",
}) {
  const { t } = usePreferences()
  const { points, centroids, depot } = buildClusterLayers(run, jobs)
  const routeMarkers = buildRouteMarkers(routes)
  const statusCounts = routeMarkers.reduce(
    (accumulator, route) => {
      if (route.status === "in_progress") accumulator.live += 1
      else if (route.status === "completed") accumulator.done += 1
      else accumulator.pending += 1
      return accumulator
    },
    { live: 0, done: 0, pending: 0 }
  )

  const showingCoverage = mode !== "activity"
  const visiblePoints = showingCoverage ? points : []
  const visibleCentroids = showingCoverage ? centroids : centroids
  const visibleRouteMarkers = showingCoverage ? [] : routeMarkers

  const boundsPoints = [
    ...visiblePoints.map((point) => [point.lat, point.lng]),
    ...visibleCentroids.map((point) => [point.lat, point.lng]),
    ...visibleRouteMarkers.map((point) => [point.lat, point.lng]),
    ...(depot ? [[depot.lat, depot.lng]] : []),
  ]

  return (
    <div className={`relative overflow-hidden rounded-[28px] border border-slate-200 ${containerClass}`}>
      <MapContainer
        center={[-8.65, 115.14]}
        zoom={12}
        scrollWheelZoom
        dragging
        touchZoom
        doubleClickZoom
        zoomControl
        className={heightClass}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapAutoFit points={boundsPoints} />

        {visiblePoints.map((point) => (
          <CircleMarker
            key={point.key}
            center={[point.lat, point.lng]}
            radius={6}
            pathOptions={{
              color: point.color,
              fillColor: point.color,
              fillOpacity: 0.75,
              weight: 1.5,
            }}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{point.label}</p>
                <p className="text-sm text-slate-600">{point.area}</p>
                {point.clusterCode ? <p className="text-sm text-slate-600">{t("map.cluster", "Cluster")}: {point.clusterCode}</p> : null}
                <p className="text-sm text-slate-600">{t("map.estimated_bags", "Estimated bags")}: {point.bags || 0}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {visibleCentroids.map((point) => (
          <Marker
            key={point.key}
            position={[point.lat, point.lng]}
            icon={createBadgeIcon(point.label, point.color, 30)}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{point.area}</p>
                <p className="text-sm text-slate-600">{t("map.cluster", "Cluster")}: {point.label}</p>
                <p className="text-sm text-slate-600">{t("map.vehicle", "Vehicle")}: {point.vehicleCode}</p>
                <p className="text-sm text-slate-600">{t("map.jobs", "Jobs")}: {point.totalJobs}</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {visibleRouteMarkers.map((route) => (
          <Marker
            key={route.key}
            position={[route.lat, route.lng]}
            icon={createPinIcon(route.label, route.color, 38)}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{route.routeCode}</p>
                <p className="text-sm text-slate-600">{t("map.vehicle", "Vehicle")}: {route.vehicleCode}</p>
                <p className="text-sm text-slate-600">{t("map.driver", "Driver")}: {route.driverName}</p>
                <p className="text-sm text-slate-600">{t("map.status", "Status")}: {t(`status.${route.status}`, route.toneLabel)}</p>
                <p className="text-sm text-slate-600">
                  {t("map.stops", "Stops")}: {route.completedStops}/{route.totalStops}
                </p>
              </div>
            </Popup>
          </Marker>
        ))}

        {depot ? (
          <Marker
            key={depot.key}
            position={[depot.lat, depot.lng]}
            icon={createDepotIcon()}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{depot.code}</p>
                <p className="text-sm text-slate-600">{t("map.primary_depot", "Primary depot for this optimization run")}</p>
              </div>
            </Popup>
          </Marker>
        ) : null}
      </MapContainer>

      <div className="pointer-events-none absolute left-4 top-4 z-[500] max-w-[220px] rounded-2xl bg-white/92 p-3 shadow-[0_12px_28px_rgba(15,23,42,0.12)] backdrop-blur">
        {showingCoverage ? (
          <div className="space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{t("map.coverage_view", "Coverage View")}</p>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
              <span>{t("map.pickup_stops", "Pickup stops")}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              <span>{t("map.cluster_centroids", "Cluster centroids")}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                DEPOT
              </span>
              <span>{t("map.primary_depot_short", "Primary depot")}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{t("map.live_route_view", "Live Route View")}</p>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
                {t("monitoring.in_progress", "Live")}
              </span>
              <span className="font-semibold text-slate-900">{statusCounts.live}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                {t("status.pending", "Pending")}
              </span>
              <span className="font-semibold text-slate-900">{statusCounts.pending}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                {t("status.completed", "Done")}
              </span>
              <span className="font-semibold text-slate-900">{statusCounts.done}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

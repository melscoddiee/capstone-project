import { CircleMarker, MapContainer, Marker, Popup, TileLayer } from "react-leaflet"
import { MAP_COLORS, createBadgeIcon, createDepotIcon, hasValidCoordinates } from "./mapUtils"
import MapAutoFit from "./MapAutoFit"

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

export default function ClusterOverviewMap({
  jobs,
  run,
  heightClass = "h-[500px] w-full lg:h-[620px]",
  containerClass = "",
}) {
  const { points, centroids, depot } = buildClusterLayers(run, jobs)
  const boundsPoints = [
    ...points.map((point) => [point.lat, point.lng]),
    ...centroids.map((point) => [point.lat, point.lng]),
    ...(depot ? [[depot.lat, depot.lng]] : []),
  ]

  return (
    <div className={`overflow-hidden rounded-[28px] border border-slate-200 ${containerClass}`}>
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

        {points.map((point) => (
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
                {point.clusterCode ? <p className="text-sm text-slate-600">Cluster: {point.clusterCode}</p> : null}
                <p className="text-sm text-slate-600">Estimated bags: {point.bags || 0}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {centroids.map((point) => (
          <Marker
            key={point.key}
            position={[point.lat, point.lng]}
            icon={createBadgeIcon(point.label, point.color, 30)}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{point.area}</p>
                <p className="text-sm text-slate-600">Cluster: {point.label}</p>
                <p className="text-sm text-slate-600">Vehicle: {point.vehicleCode}</p>
                <p className="text-sm text-slate-600">Jobs: {point.totalJobs}</p>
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
                <p className="text-sm text-slate-600">Primary depot for this optimization run</p>
              </div>
            </Popup>
          </Marker>
        ) : null}
      </MapContainer>
    </div>
  )
}

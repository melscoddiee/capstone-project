import { CircleMarker, MapContainer, Marker, Pane, Polyline, Popup, TileLayer } from "react-leaflet"
import { MAP_COLORS, createDepotIcon, createPinIcon, hasValidCoordinates } from "./mapUtils"
import MapAutoFit from "./MapAutoFit"
import { usePreferences } from "../../hooks/usePreferences"

function approximateDistanceMeters(latitudeA, longitudeA, latitudeB, longitudeB) {
  const latitudeScale = 111_320
  const longitudeScale = 111_320 * Math.cos(((latitudeA + latitudeB) / 2) * (Math.PI / 180))
  const deltaLatitude = (latitudeA - latitudeB) * latitudeScale
  const deltaLongitude = (longitudeA - longitudeB) * longitudeScale
  return Math.sqrt(deltaLatitude ** 2 + deltaLongitude ** 2)
}

function findNearestRoutePoint(stop, routePath) {
  if (!routePath.length) return null

  let nearestPoint = null
  let nearestDistanceMeters = Number.POSITIVE_INFINITY

  routePath.forEach((point) => {
    const distanceMeters = approximateDistanceMeters(
      stop.latitude,
      stop.longitude,
      point.latitude,
      point.longitude
    )

    if (distanceMeters < nearestDistanceMeters) {
      nearestDistanceMeters = distanceMeters
      nearestPoint = point
    }
  })

  if (!nearestPoint || nearestDistanceMeters < 8) {
    return null
  }

  return {
    point: nearestPoint,
    distanceMeters: nearestDistanceMeters,
  }
}

function findNearestRoutePointIndex(point, routePath) {
  if (!point || !routePath.length) return -1

  let nearestIndex = -1
  let nearestDistanceMeters = Number.POSITIVE_INFINITY

  routePath.forEach((routePoint, index) => {
    const distanceMeters = approximateDistanceMeters(
      point.latitude,
      point.longitude,
      routePoint.latitude,
      routePoint.longitude
    )

    if (distanceMeters < nearestDistanceMeters) {
      nearestDistanceMeters = distanceMeters
      nearestIndex = index
    }
  })

  return nearestIndex
}

function toLatLng(point) {
  return [point.latitude, point.longitude]
}

function offsetCoordinate(latitude, longitude, eastMeters, northMeters) {
  const latitudeOffset = northMeters / 111_320
  const longitudeScale = 111_320 * Math.cos(latitude * (Math.PI / 180))
  const longitudeOffset = longitudeScale ? eastMeters / longitudeScale : 0

  return {
    latitude: latitude + latitudeOffset,
    longitude: longitude + longitudeOffset,
  }
}

function spreadOverlappingStops(stops) {
  const collisionDistanceMeters = 280
  const clusters = []

  stops.forEach((stop) => {
    const cluster = clusters.find((item) =>
      item.some((clusterStop) =>
        approximateDistanceMeters(stop.latitude, stop.longitude, clusterStop.latitude, clusterStop.longitude) <= collisionDistanceMeters
      )
    )

    if (cluster) {
      cluster.push(stop)
    } else {
      clusters.push([stop])
    }
  })

  return clusters.flatMap((cluster) => {
    if (cluster.length === 1) {
      const [stop] = cluster
      return [{ ...stop, displayLatitude: stop.latitude, displayLongitude: stop.longitude, visuallyOffset: false }]
    }

    const centerLatitude = cluster.reduce((sum, stop) => sum + stop.latitude, 0) / cluster.length
    const centerLongitude = cluster.reduce((sum, stop) => sum + stop.longitude, 0) / cluster.length
    const offsetRadiusMeters = Math.min(145, 86 + cluster.length * 12)
    const startAngle = -Math.PI / 2

    return cluster
      .slice()
      .sort((left, right) => Number(left.stop_order || 0) - Number(right.stop_order || 0))
      .map((stop, index) => {
        const angle = startAngle + (2 * Math.PI * index) / cluster.length
        const displayPoint = offsetCoordinate(
          centerLatitude,
          centerLongitude,
          Math.cos(angle) * offsetRadiusMeters,
          Math.sin(angle) * offsetRadiusMeters
        )

        return {
          ...stop,
          displayLatitude: displayPoint.latitude,
          displayLongitude: displayPoint.longitude,
          visuallyOffset: true,
        }
      })
  })
}

function buildRouteSegment(routePath, fromPoint, toPoint) {
  if (!hasValidCoordinates(fromPoint?.latitude, fromPoint?.longitude) || !hasValidCoordinates(toPoint?.latitude, toPoint?.longitude)) {
    return []
  }

  const fallbackSegment = [toLatLng(fromPoint), toLatLng(toPoint)]
  if (!routePath.length) return fallbackSegment

  const fromIndex = findNearestRoutePointIndex(fromPoint, routePath)
  const toIndex = findNearestRoutePointIndex(toPoint, routePath)
  if (fromIndex < 0 || toIndex < 0) return fallbackSegment

  const startIndex = Math.min(fromIndex, toIndex)
  const endIndex = Math.max(fromIndex, toIndex)
  const routeSegment = routePath.slice(startIndex, endIndex + 1).map(toLatLng)

  if (!routeSegment.length) return fallbackSegment
  return [toLatLng(fromPoint), ...routeSegment, toLatLng(toPoint)]
}

export default function RouteExecutionMap({ routeDetail, compact = false, progressMode = "tracking" }) {
  const { t } = usePreferences()
  const routePath = (routeDetail?.route_geometry?.points || routeDetail?.route_path || []).filter((point) =>
    hasValidCoordinates(point.latitude, point.longitude)
  )
  const stops = (routeDetail?.stops || []).filter((stop) =>
    hasValidCoordinates(stop.latitude, stop.longitude)
  )
  const visualStops = spreadOverlappingStops(stops)
  const depotPoint = hasValidCoordinates(routeDetail?.depot?.latitude, routeDetail?.depot?.longitude)
    ? routeDetail.depot
    : routePath.find((point) => point.type === "depot")
  const polylinePoints = routePath.map((point) => [point.latitude, point.longitude])
  const stopConnectors = visualStops
    .map((stop) => {
      const nearestRoutePoint = findNearestRoutePoint(
        { latitude: stop.displayLatitude, longitude: stop.displayLongitude },
        routePath
      )
      if (!nearestRoutePoint) return null

      return {
        key: `${stop.job_code}-${stop.stop_order}`,
        stop,
        routePoint: nearestRoutePoint.point,
        distanceMeters: nearestRoutePoint.distanceMeters,
      }
    })
    .filter(Boolean)
  const latestLocation = routeDetail?.tracking?.latest_location
  const completedStops = stops
    .filter((stop) => stop.stop_status === "completed")
    .sort((a, b) => Number(a.stop_order || 0) - Number(b.stop_order || 0))
  const lastCompletedStop = completedStops[completedStops.length - 1]
  const nextPendingStop = stops.find((stop) => !["completed", "cancelled"].includes(stop.stop_status))
  const manualStartPoint = depotPoint || routePath[0]
  const manualDriverPosition = hasValidCoordinates(lastCompletedStop?.latitude, lastCompletedStop?.longitude)
    ? lastCompletedStop
    : manualStartPoint
  const driverPosition = progressMode === "manual" ? manualDriverPosition : latestLocation
  const hasDriverPosition = hasValidCoordinates(driverPosition?.latitude, driverPosition?.longitude)
  const activeSegmentPoints = progressMode === "manual"
    ? buildRouteSegment(routePath, driverPosition, nextPendingStop)
    : []

  return (
    <div className={`overflow-hidden border border-slate-300 ${compact ? "rounded-2xl" : "rounded-[28px]"}`}>
      <MapContainer
        center={[-8.65, 115.14]}
        zoom={12}
        scrollWheelZoom
        dragging
        touchZoom
        doubleClickZoom
        zoomControl
        className={`${compact ? "h-[240px] sm:h-[300px]" : "h-[460px]"} w-full`}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapAutoFit points={polylinePoints} />

        {polylinePoints.length > 1 ? (
          <Pane name="route-line-pane" style={{ zIndex: 320 }}>
            <Polyline
              positions={polylinePoints}
              pathOptions={{
                color: "rgba(255,255,255,0.96)",
                weight: 10,
                opacity: 0.98,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            <Polyline
              positions={polylinePoints}
              pathOptions={{
                color: MAP_COLORS[1],
                weight: 5,
                opacity: 0.92,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          </Pane>
        ) : null}

        {activeSegmentPoints.length > 1 ? (
          <Pane name="active-route-segment-pane" style={{ zIndex: 560 }}>
            <Polyline
              positions={activeSegmentPoints}
              pathOptions={{
                color: "rgba(255,255,255,0.98)",
                weight: 12,
                opacity: 0.98,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            <Polyline
              positions={activeSegmentPoints}
              pathOptions={{
                color: "#f59e0b",
                weight: 6,
                opacity: 0.98,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          </Pane>
        ) : null}

        {depotPoint ? (
          <Marker
            position={[depotPoint.latitude, depotPoint.longitude]}
            icon={createDepotIcon()}
            zIndexOffset={900}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{routeDetail?.depot_code || "Depot"}</p>
                <p className="text-sm text-slate-600">
                  {t("route_detail.depot_start_help", "Operational departure and return point for this route.")}
                </p>
              </div>
            </Popup>
          </Marker>
        ) : null}

        {hasDriverPosition ? (
          <Pane name="driver-position-pane" style={{ zIndex: 640 }}>
            <CircleMarker
              center={[driverPosition.latitude, driverPosition.longitude]}
              radius={12}
              pathOptions={{
                color: "#0f766e",
                fillColor: "#14b8a6",
                fillOpacity: 0.9,
                weight: 3,
              }}
            >
              <Popup>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    {progressMode === "manual" ? "Driver Demo Position" : "Driver Live Position"}
                  </p>
                  {progressMode === "manual" ? (
                    <p className="text-sm text-slate-600">
                      {lastCompletedStop
                        ? `Last confirmed stop ${lastCompletedStop.stop_order}`
                        : "Starting point"}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-600">
                      Updated at {latestLocation?.recorded_at ? new Date(latestLocation.recorded_at).toLocaleString("id-ID") : "-"}
                    </p>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          </Pane>
        ) : null}

        {stopConnectors.length > 0 ? (
          <Pane name="stop-connector-pane" style={{ zIndex: 340 }}>
            {stopConnectors.map((connector) => (
              <Polyline
                key={`connector-${connector.key}`}
                positions={[
                  [connector.routePoint.latitude, connector.routePoint.longitude],
                  [connector.stop.displayLatitude, connector.stop.displayLongitude],
                ]}
                pathOptions={{
                  color: connector.stop.visuallyOffset ? "#0f766e" : "#475569",
                  weight: connector.stop.visuallyOffset ? 2 : 2.5,
                  opacity: connector.stop.visuallyOffset ? 0.42 : 0.52,
                  dashArray: connector.stop.visuallyOffset ? "3 7" : "4 8",
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            ))}
          </Pane>
        ) : null}

        {visualStops.map((stop) => (
          <Marker
            key={`${stop.job_code}-${stop.stop_order}`}
            position={[stop.displayLatitude, stop.displayLongitude]}
            icon={createPinIcon(String(stop.stop_order), MAP_COLORS[0], 40)}
            zIndexOffset={1200 + Number(stop.stop_order || 0)}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{stop.job_code}</p>
                <p className="text-sm text-slate-600">{stop.node_name}</p>
                <p className="text-sm text-slate-600">{stop.location}</p>
                <p className="text-sm text-slate-600">ETA: {stop.arrival_eta ? new Date(stop.arrival_eta).toLocaleString("id-ID") : "-"}</p>
              </div>
            </Popup>
          </Marker>
        ))}

        {visualStops.map((stop) => (
          <Pane key={`halo-pane-${stop.job_code}-${stop.stop_order}`} name={`halo-pane-${stop.job_code}-${stop.stop_order}`} style={{ zIndex: 330 }}>
            <CircleMarker
              key={`halo-${stop.job_code}-${stop.stop_order}`}
              center={[stop.displayLatitude, stop.displayLongitude]}
              radius={15}
              pathOptions={{
                color: MAP_COLORS[0],
                fillColor: MAP_COLORS[0],
                fillOpacity: 0.08,
                opacity: 0.18,
                weight: 3,
              }}
            />
          </Pane>
        ))}
      </MapContainer>
    </div>
  )
}

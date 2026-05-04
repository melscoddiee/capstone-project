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

export default function RouteExecutionMap({ routeDetail }) {
  const { t } = usePreferences()
  const routePath = (routeDetail?.route_geometry?.points || routeDetail?.route_path || []).filter((point) =>
    hasValidCoordinates(point.latitude, point.longitude)
  )
  const stops = (routeDetail?.stops || []).filter((stop) =>
    hasValidCoordinates(stop.latitude, stop.longitude)
  )
  const depotPoint = hasValidCoordinates(routeDetail?.depot?.latitude, routeDetail?.depot?.longitude)
    ? routeDetail.depot
    : routePath.find((point) => point.type === "depot")
  const polylinePoints = routePath.map((point) => [point.latitude, point.longitude])
  const stopConnectors = stops
    .map((stop) => {
      const nearestRoutePoint = findNearestRoutePoint(stop, routePath)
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
  const hasLatestLocation = hasValidCoordinates(latestLocation?.latitude, latestLocation?.longitude)

  return (
    <div className="overflow-hidden rounded-[28px] border border-slate-200">
      <MapContainer
        center={[-8.65, 115.14]}
        zoom={12}
        scrollWheelZoom
        dragging
        touchZoom
        doubleClickZoom
        zoomControl
        className="h-[460px] w-full"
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

        {hasLatestLocation ? (
          <Pane name="live-position-pane" style={{ zIndex: 640 }}>
            <CircleMarker
              center={[latestLocation.latitude, latestLocation.longitude]}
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
                  <p className="font-semibold text-slate-900">Driver Live Position</p>
                  <p className="text-sm text-slate-600">
                    Updated at {latestLocation?.recorded_at ? new Date(latestLocation.recorded_at).toLocaleString("id-ID") : "-"}
                  </p>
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
                  [connector.stop.latitude, connector.stop.longitude],
                ]}
                pathOptions={{
                  color: "#475569",
                  weight: 2.5,
                  opacity: 0.52,
                  dashArray: "4 8",
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            ))}
          </Pane>
        ) : null}

        {stops.map((stop) => (
          <Marker
            key={`${stop.job_code}-${stop.stop_order}`}
            position={[stop.latitude, stop.longitude]}
            icon={createPinIcon(String(stop.stop_order), MAP_COLORS[0], 40)}
            zIndexOffset={1200}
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

        {stops.map((stop) => (
          <Pane key={`halo-pane-${stop.job_code}-${stop.stop_order}`} name={`halo-pane-${stop.job_code}-${stop.stop_order}`} style={{ zIndex: 330 }}>
            <CircleMarker
              key={`halo-${stop.job_code}-${stop.stop_order}`}
              center={[stop.latitude, stop.longitude]}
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

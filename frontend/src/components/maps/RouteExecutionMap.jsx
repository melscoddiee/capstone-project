import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer } from "react-leaflet"
import { MAP_COLORS, createBadgeIcon, createDepotIcon, hasValidCoordinates } from "./mapUtils"
import MapAutoFit from "./MapAutoFit"

export default function RouteExecutionMap({ routeDetail }) {
  const routePath = (routeDetail?.route_path || []).filter((point) =>
    hasValidCoordinates(point.latitude, point.longitude)
  )
  const stops = (routeDetail?.stops || []).filter((stop) =>
    hasValidCoordinates(stop.latitude, stop.longitude)
  )
  const depotPoint = routePath.find((point) => point.type === "depot")
  const polylinePoints = routePath.map((point) => [point.latitude, point.longitude])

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
          <Polyline
            positions={polylinePoints}
            pathOptions={{
              color: MAP_COLORS[1],
              weight: 4,
              opacity: 0.85,
            }}
          />
        ) : null}

        {depotPoint ? (
          <Marker
            position={[depotPoint.latitude, depotPoint.longitude]}
            icon={createDepotIcon()}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{routeDetail?.depot_code || "Depot"}</p>
                <p className="text-sm text-slate-600">Route start and end point</p>
              </div>
            </Popup>
          </Marker>
        ) : null}

        {stops.map((stop) => (
          <Marker
            key={`${stop.job_code}-${stop.stop_order}`}
            position={[stop.latitude, stop.longitude]}
            icon={createBadgeIcon(String(stop.stop_order), MAP_COLORS[0], 28)}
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
          <CircleMarker
            key={`halo-${stop.job_code}-${stop.stop_order}`}
            center={[stop.latitude, stop.longitude]}
            radius={18}
            pathOptions={{
              color: MAP_COLORS[0],
              fillOpacity: 0,
              opacity: 0.15,
            }}
          />
        ))}
      </MapContainer>
    </div>
  )
}

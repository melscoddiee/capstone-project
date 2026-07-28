import { useCallback, useEffect, useState } from "react"
import { divIcon } from "leaflet"
import { CircleMarker, MapContainer, Marker, Pane, Polyline, Popup, TileLayer, useMap } from "react-leaflet"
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

function createRouteDirectionIcon(rotationDegrees, color, size = 22) {
  return divIcon({
    className: "",
    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        box-sizing:border-box;
        border:2px solid ${color};
        border-radius:9999px;
        background:white;
        display:flex;
        align-items:center;
        justify-content:center;
        transform:rotate(${rotationDegrees}deg);
        transform-origin:center;
        box-shadow:0 2px 5px rgba(15,23,42,0.38);
      ">
        <svg width="${Math.round(size * 0.68)}" height="${Math.round(size * 0.68)}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 2.5L19.5 20.5L12 16.5L4.5 20.5L12 2.5Z" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function angleDifferenceDegrees(left, right) {
  const difference = Math.abs(left - right) % 360
  return difference > 180 ? 360 - difference : difference
}

function RouteDirectionArrows({ points, spacingPixels = 220 }) {
  const map = useMap()
  const [arrows, setArrows] = useState([])

  const refreshArrows = useCallback(() => {
    if (points.length < 2) {
      setArrows([])
      return
    }

    const visibleBounds = map.getBounds().pad(0.2)
    const nextArrows = []
    const traversedSegmentGrid = new Map()
    const segmentGridSizePixels = 24
    let pixelsUntilNextArrow = spacingPixels * 0.7

    for (let index = 1; index < points.length && nextArrows.length < 45; index += 1) {
      const previous = points[index - 1]
      const current = points[index]
      const previousPixel = map.latLngToLayerPoint(previous)
      const currentPixel = map.latLngToLayerPoint(current)
      const deltaX = currentPixel.x - previousPixel.x
      const deltaY = currentPixel.y - previousPixel.y
      const segmentLengthPixels = Math.sqrt(deltaX ** 2 + deltaY ** 2)

      if (segmentLengthPixels < 1) continue

      const rotationDegrees = Math.atan2(deltaX, -deltaY) * (180 / Math.PI)
      const segmentMidpointX = (previousPixel.x + currentPixel.x) / 2
      const segmentMidpointY = (previousPixel.y + currentPixel.y) / 2
      const segmentGridX = Math.floor(segmentMidpointX / segmentGridSizePixels)
      const segmentGridY = Math.floor(segmentMidpointY / segmentGridSizePixels)
      let isRepeatedReverseSegment = false

      for (let gridOffsetX = -1; gridOffsetX <= 1 && !isRepeatedReverseSegment; gridOffsetX += 1) {
        for (let gridOffsetY = -1; gridOffsetY <= 1 && !isRepeatedReverseSegment; gridOffsetY += 1) {
          const gridKey = `${segmentGridX + gridOffsetX}:${segmentGridY + gridOffsetY}`
          const earlierSegments = traversedSegmentGrid.get(gridKey) || []

          isRepeatedReverseSegment = earlierSegments.some((earlierSegment) => {
            const midpointDistance = Math.sqrt(
              (earlierSegment.midpointX - segmentMidpointX) ** 2 +
              (earlierSegment.midpointY - segmentMidpointY) ** 2
            )

            return (
              midpointDistance <= 20 &&
              angleDifferenceDegrees(earlierSegment.rotationDegrees, rotationDegrees) >= 145
            )
          })
        }
      }

      let distanceAlongSegment = pixelsUntilNextArrow
      while (distanceAlongSegment <= segmentLengthPixels && nextArrows.length < 45) {
        const ratio = distanceAlongSegment / segmentLengthPixels
        const latitude = previous[0] + (current[0] - previous[0]) * ratio
        const longitude = previous[1] + (current[1] - previous[1]) * ratio

        if (visibleBounds.contains([latitude, longitude])) {
          nextArrows.push({
            latitude,
            longitude,
            rotationDegrees,
            color: isRepeatedReverseSegment ? "#d97706" : "#1d4ed8",
          })
        }

        distanceAlongSegment += spacingPixels
      }

      const currentGridKey = `${segmentGridX}:${segmentGridY}`
      const currentGridSegments = traversedSegmentGrid.get(currentGridKey) || []
      currentGridSegments.push({
        midpointX: segmentMidpointX,
        midpointY: segmentMidpointY,
        rotationDegrees,
      })
      traversedSegmentGrid.set(currentGridKey, currentGridSegments)
      pixelsUntilNextArrow = distanceAlongSegment - segmentLengthPixels
    }

    setArrows(nextArrows)
  }, [map, points, spacingPixels])

  useEffect(() => {
    const initialRefreshFrame = window.requestAnimationFrame(refreshArrows)
    map.on("zoomend moveend resize", refreshArrows)

    return () => {
      window.cancelAnimationFrame(initialRefreshFrame)
      map.off("zoomend moveend resize", refreshArrows)
    }
  }, [map, refreshArrows])

  return arrows.map((arrow, index) => (
    <Marker
      key={`route-direction-${index}-${arrow.latitude.toFixed(6)}-${arrow.longitude.toFixed(6)}`}
      position={[arrow.latitude, arrow.longitude]}
      icon={createRouteDirectionIcon(arrow.rotationDegrees, arrow.color)}
      interactive={false}
      keyboard={false}
    />
  ))
}

function arrangeStopMarkers(stops, map) {
  const markerWidthPixels = 42
  const markerHeightPixels = 52
  const searchRadiiPixels = [0, 46, 64, 82]
  const angleSteps = 8
  const placedMarkers = []

  return stops
    .map((stop, originalIndex) => ({ stop, originalIndex }))
    .sort((left, right) => Number(left.stop.stop_order || 0) - Number(right.stop.stop_order || 0))
    .map(({ stop, originalIndex }) => {
      const origin = map.latLngToLayerPoint([stop.latitude, stop.longitude])
      const startAngle = (Number(stop.stop_order || 0) % angleSteps) * (Math.PI / 4)
      let selectedPoint = origin

      outerLoop:
      for (const radius of searchRadiiPixels) {
        const candidates = radius === 0
          ? [origin]
          : Array.from({ length: angleSteps }, (_, index) => {
              const angle = startAngle + (2 * Math.PI * index) / angleSteps
              return {
                x: origin.x + Math.cos(angle) * radius,
                y: origin.y + Math.sin(angle) * radius,
              }
            })

        for (const candidate of candidates) {
          const overlapsExistingMarker = placedMarkers.some((placedPoint) =>
            Math.abs(candidate.x - placedPoint.x) < markerWidthPixels
            && Math.abs(candidate.y - placedPoint.y) < markerHeightPixels
          )

          if (!overlapsExistingMarker) {
            selectedPoint = candidate
            break outerLoop
          }
        }
      }

      placedMarkers.push(selectedPoint)
      const displayCoordinate = map.layerPointToLatLng([selectedPoint.x, selectedPoint.y])
      const offsetPixels = Math.sqrt(
        (selectedPoint.x - origin.x) ** 2 + (selectedPoint.y - origin.y) ** 2
      )

      return {
        ...stop,
        originalIndex,
        displayLatitude: displayCoordinate.lat,
        displayLongitude: displayCoordinate.lng,
        visuallyOffset: offsetPixels > 1,
      }
    })
    .sort((left, right) => left.originalIndex - right.originalIndex)
}

function RouteStopMarkers({ stops, routePath, language }) {
  const map = useMap()
  const [displayStops, setDisplayStops] = useState(() => arrangeStopMarkers(stops, map))

  const refreshMarkerLayout = useCallback(() => {
    setDisplayStops(arrangeStopMarkers(stops, map))
  }, [map, stops])

  useEffect(() => {
    const initialRefreshFrame = window.requestAnimationFrame(refreshMarkerLayout)
    map.on("zoomend moveend resize", refreshMarkerLayout)

    return () => {
      window.cancelAnimationFrame(initialRefreshFrame)
      map.off("zoomend moveend resize", refreshMarkerLayout)
    }
  }, [map, refreshMarkerLayout])

  const routeConnectors = stops
    .map((stop) => {
      const nearestRoutePoint = findNearestRoutePoint(stop, routePath)
      if (!nearestRoutePoint) return null

      return {
        key: `${stop.job_code}-${stop.stop_order}`,
        stop,
        routePoint: nearestRoutePoint.point,
      }
    })
    .filter(Boolean)

  return (
    <>
      {routeConnectors.length > 0 ? (
        <Pane name="stop-route-connector-pane" style={{ zIndex: 340 }}>
          {routeConnectors.map((connector) => (
            <Polyline
              key={`route-connector-${connector.key}`}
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

      <Pane name="stop-label-connector-pane" style={{ zIndex: 345 }}>
        {displayStops.filter((stop) => stop.visuallyOffset).map((stop) => (
          <Polyline
            key={`label-connector-${stop.job_code}-${stop.stop_order}`}
            positions={[
              [stop.latitude, stop.longitude],
              [stop.displayLatitude, stop.displayLongitude],
            ]}
            pathOptions={{
              color: "#0f766e",
              weight: 2,
              opacity: 0.55,
              dashArray: "3 6",
              lineCap: "round",
            }}
          />
        ))}
      </Pane>

      {displayStops.map((stop) => (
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
              <p className="text-sm text-slate-600">ETA: {stop.arrival_eta ? new Date(stop.arrival_eta).toLocaleString(language === "id" ? "id-ID" : "en-GB") : "-"}</p>
            </div>
          </Popup>
        </Marker>
      ))}

      {stops.map((stop) => (
        <Pane key={`halo-pane-${stop.job_code}-${stop.stop_order}`} name={`halo-pane-${stop.job_code}-${stop.stop_order}`} style={{ zIndex: 330 }}>
          <CircleMarker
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
    </>
  )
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

  const routeSegment = fromIndex <= toIndex
    ? routePath.slice(fromIndex, toIndex + 1).map(toLatLng)
    : routePath.slice(toIndex, fromIndex + 1).reverse().map(toLatLng)

  if (!routeSegment.length) return fallbackSegment
  return [toLatLng(fromPoint), ...routeSegment, toLatLng(toPoint)]
}

export default function RouteExecutionMap({ routeDetail, compact = false, progressMode = "tracking" }) {
  const { t, language } = usePreferences()
  const [showDirectionArrows, setShowDirectionArrows] = useState(true)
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
    <div className={`relative overflow-hidden border border-slate-300 ${compact ? "rounded-2xl" : "rounded-[28px]"}`}>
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
          <>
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
            {showDirectionArrows ? (
              <Pane name="route-direction-pane" style={{ zIndex: 590 }}>
                <RouteDirectionArrows points={polylinePoints} />
              </Pane>
            ) : null}
          </>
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
                        ? t("map.last_confirmed_stop", "Last confirmed stop {stop}", { stop: lastCompletedStop.stop_order })
                        : t("map.starting_point", "Starting point")}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-600">
                      {t("map.updated_at", "Updated at")} {latestLocation?.recorded_at ? new Date(latestLocation.recorded_at).toLocaleString(language === "id" ? "id-ID" : "en-GB") : "-"}
                    </p>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          </Pane>
        ) : null}

        <RouteStopMarkers stops={stops} routePath={routePath} language={language} />
      </MapContainer>
      <button
        type="button"
        onClick={() => setShowDirectionArrows((currentValue) => !currentValue)}
        aria-pressed={showDirectionArrows}
        aria-label={t("route_detail.toggle_route_direction", "Tampilkan atau sembunyikan panah arah rute")}
        title={t("route_detail.toggle_route_direction", "Tampilkan atau sembunyikan panah arah rute")}
        className={`absolute left-3 top-[86px] z-[700] flex h-9 min-w-[62px] items-center justify-center gap-1.5 rounded-md border-2 bg-white px-2 text-[10px] font-extrabold shadow-md transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 ${
          showDirectionArrows ? "border-blue-600 text-blue-700" : "border-slate-400 text-slate-600"
        }`}
      >
        <span className={`text-base leading-none ${showDirectionArrows ? "text-blue-600" : "text-slate-400"}`}>➤</span>
        <span>{showDirectionArrows ? "ON" : "OFF"}</span>
      </button>
      {!compact && showDirectionArrows ? (
        <div className="pointer-events-none absolute right-3 top-3 z-[700] max-w-[260px] rounded-xl border border-white/80 bg-slate-950/80 px-3 py-2 text-[11px] font-semibold text-white shadow-lg backdrop-blur-sm sm:text-xs">
          {showDirectionArrows ? (
            <>
              <div className="flex items-center gap-2">
                <span className="text-base leading-none text-blue-400">▲</span>
                <span>{t("route_detail.route_direction", "Biru = arah perjalanan")}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 font-medium text-slate-200">
                <span className="text-base leading-none text-amber-500">▲</span>
                <span>{t("route_detail.repeated_route_direction", "Oranye = ruas dilewati kembali")}</span>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

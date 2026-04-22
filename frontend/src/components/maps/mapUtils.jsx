import { divIcon } from "leaflet"
import { useEffect } from "react"
import { useMap } from "react-leaflet"

export const MAP_COLORS = ["#0f766e", "#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed", "#db2777"]

export function hasValidCoordinates(latitude, longitude) {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    !(Math.abs(latitude) < 1e-9 && Math.abs(longitude) < 1e-9)
  )
}

export function createBadgeIcon(label, color, size = 28) {
  return divIcon({
    className: "",
    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:9999px;
        background:${color};
        color:white;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:12px;
        font-weight:700;
        border:2px solid white;
        box-shadow:0 8px 18px rgba(15,23,42,0.18);
      ">${label}</div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function createDepotIcon() {
  return divIcon({
    className: "",
    html: `
      <div style="
        min-width:34px;
        height:34px;
        padding:0 10px;
        border-radius:9999px;
        background:#0f172a;
        color:white;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:11px;
        font-weight:800;
        letter-spacing:0.08em;
        border:2px solid white;
        box-shadow:0 8px 18px rgba(15,23,42,0.18);
      ">DEPOT</div>
    `,
    iconSize: [58, 34],
    iconAnchor: [29, 17],
  })
}

export function MapAutoFit({ points, padding = [32, 32] }) {
  const map = useMap()

  useEffect(() => {
    const validPoints = points.filter((point) => hasValidCoordinates(point[0], point[1]))
    if (validPoints.length === 0) return

    if (validPoints.length === 1) {
      map.setView(validPoints[0], 14)
      return
    }

    map.fitBounds(validPoints, { padding })
  }, [map, padding, points])

  return null
}

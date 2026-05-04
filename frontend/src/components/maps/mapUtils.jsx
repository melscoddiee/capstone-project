import { divIcon } from "leaflet"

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
  const safeLabel = String(label ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")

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
      ">${safeLabel}</div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export function createPinIcon(label, color, size = 42) {
  const safeLabel = String(label ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")

  const circleSize = Math.round(size * 0.64)
  const circleOffset = Math.round((size - circleSize) / 2)
  const fontSize = Math.max(11, Math.round(size * 0.26))
  const svg = `
    <svg width="${size}" height="${size + 10}" viewBox="0 0 48 58" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 56C24 56 42 38.8 42 23.5C42 12.2 33.9 4 24 4C14.1 4 6 12.2 6 23.5C6 38.8 24 56 24 56Z" fill="${color}" stroke="white" stroke-width="3.5"/>
      <circle cx="24" cy="23" r="12" fill="rgba(255,255,255,0.18)"/>
    </svg>
  `

  return divIcon({
    className: "",
    html: `
      <div style="
        position:relative;
        width:${size}px;
        height:${size + 10}px;
        filter:drop-shadow(0 10px 18px rgba(15,23,42,0.22));
      ">
        ${svg}
        <div style="
          position:absolute;
          top:${circleOffset + 2}px;
          left:${circleOffset}px;
          width:${circleSize}px;
          height:${circleSize}px;
          display:flex;
          align-items:center;
          justify-content:center;
          color:white;
          font-size:${fontSize}px;
          font-weight:800;
          line-height:1;
        ">${safeLabel}</div>
      </div>
    `,
    iconSize: [size, size + 10],
    iconAnchor: [size / 2, size + 2],
    popupAnchor: [0, -(size * 0.85)],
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

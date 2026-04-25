import { useEffect, useMemo, useRef } from "react"
import { useMap } from "react-leaflet"
import { hasValidCoordinates } from "./mapUtils"

export default function MapAutoFit({ points, padding = [32, 32] }) {
  const map = useMap()
  const lastSignatureRef = useRef("")
  const pointSignature = useMemo(() => {
    return points
      .filter((point) => hasValidCoordinates(point[0], point[1]))
      .map((point) => `${Number(point[0]).toFixed(6)},${Number(point[1]).toFixed(6)}`)
      .sort()
      .join("|")
  }, [points])

  useEffect(() => {
    const validPoints = points.filter((point) => hasValidCoordinates(point[0], point[1]))
    if (validPoints.length === 0) return

    if (lastSignatureRef.current === pointSignature) {
      return
    }

    lastSignatureRef.current = pointSignature

    if (validPoints.length === 1) {
      map.setView(validPoints[0], Math.min(map.getZoom(), 14) || 14)
      return
    }

    map.fitBounds(validPoints, {
      padding,
      maxZoom: 15,
    })
  }, [map, padding, pointSignature, points])

  return null
}

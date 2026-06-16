import { useEffect, useMemo, useRef } from "react"
import { useMap } from "react-leaflet"
import { hasValidCoordinates } from "./mapUtils"

const DEFAULT_PADDING = [32, 32]

export default function MapAutoFit({ points, padding = DEFAULT_PADDING }) {
  const map = useMap()
  const lastSignatureRef = useRef("")
  const pointSignature = useMemo(() => {
    return points
      .filter((point) => hasValidCoordinates(point[0], point[1]))
      .map((point) => `${Number(point[0]).toFixed(6)},${Number(point[1]).toFixed(6)}`)
      .sort()
      .join("|")
  }, [points])
  const stablePoints = useMemo(
    () =>
      pointSignature
        ? pointSignature.split("|").map((point) => point.split(",").map(Number))
        : [],
    [pointSignature]
  )

  useEffect(() => {
    if (stablePoints.length === 0) return

    if (lastSignatureRef.current === pointSignature) {
      return
    }

    lastSignatureRef.current = pointSignature

    if (stablePoints.length === 1) {
      map.setView(stablePoints[0], Math.min(map.getZoom(), 14) || 14)
      return
    }

    map.fitBounds(stablePoints, {
      padding,
      maxZoom: 15,
    })
  }, [map, padding, pointSignature, stablePoints])

  useEffect(() => {
    const container = map.getContainer()
    let animationFrameId = 0

    const refitMap = () => {
      window.cancelAnimationFrame(animationFrameId)
      animationFrameId = window.requestAnimationFrame(() => {
        map.invalidateSize({ pan: false })

        if (stablePoints.length === 1) {
          map.setView(stablePoints[0], Math.min(map.getZoom(), 14) || 14)
        } else if (stablePoints.length > 1) {
          map.fitBounds(stablePoints, {
            padding,
            maxZoom: 15,
          })
        }
      })
    }

    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refitMap)

    resizeObserver?.observe(container)
    window.addEventListener("resize", refitMap)
    window.addEventListener("orientationchange", refitMap)
    refitMap()

    return () => {
      window.cancelAnimationFrame(animationFrameId)
      resizeObserver?.disconnect()
      window.removeEventListener("resize", refitMap)
      window.removeEventListener("orientationchange", refitMap)
    }
  }, [map, padding, pointSignature, stablePoints])

  return null
}

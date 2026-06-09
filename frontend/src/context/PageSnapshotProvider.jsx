import { useCallback, useMemo, useState } from "react"
import { useLocation } from "react-router-dom"

import { resolvePageContext } from "../lib/pageContext"
import { PageSnapshotContext } from "./page-snapshot-context"

function sanitizeSnapshotValue(value, depth = 0) {
  if (depth > 6 || value === undefined || typeof value === "function") {
    return undefined
  }

  if (value === null) {
    return null
  }

  if (["string", "number", "boolean"].includes(typeof value)) {
    return value
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeSnapshotValue(item, depth + 1))
      .filter((item) => item !== undefined)
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, nestedValue]) => [key, sanitizeSnapshotValue(nestedValue, depth + 1)])
        .filter(([, nestedValue]) => nestedValue !== undefined)
    )
  }

  return undefined
}

function formatSummaryValue(value) {
  if (value === null || value === undefined || value === "") {
    return "-"
  }

  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== null && item !== undefined && item !== "")
      .join(", ")
  }

  if (typeof value === "object") {
    return JSON.stringify(value)
  }

  return String(value)
}

function buildBaseSnapshot(pathname, pageContext, userRole) {
  return {
    schemaVersion: 1,
    pageTitle: pageContext.pageLabel,
    pathname,
    pageScope: pageContext.pageScope,
    pageLabel: pageContext.pageLabel,
    pageHint: pageContext.pageHint,
    role: userRole || "user",
    visibleActions: [],
    summaryCards: [],
    pageState: {
      status: "ready",
    },
    pageData: {},
  }
}

function mergeSnapshots(baseSnapshot, customSnapshot) {
  if (!customSnapshot) {
    return baseSnapshot
  }

  const mergedSnapshot = {
    ...baseSnapshot,
    ...customSnapshot,
    pageTitle: customSnapshot.pageTitle || baseSnapshot.pageTitle,
    visibleActions: customSnapshot.visibleActions || baseSnapshot.visibleActions,
    summaryCards: customSnapshot.summaryCards || baseSnapshot.summaryCards,
    pageState: {
      ...baseSnapshot.pageState,
      ...(customSnapshot.pageState || {}),
    },
    pageData: {
      ...baseSnapshot.pageData,
      ...(customSnapshot.pageData || {}),
    },
  }

  return sanitizeSnapshotValue(mergedSnapshot)
}

function buildPageSnapshotSummary(snapshot) {
  if (!snapshot) {
    return "Current UI State:\n- Page: Unknown\n- Status: unavailable"
  }

  const lines = [
    "Current UI State:",
    `- Page: ${formatSummaryValue(snapshot.pageTitle || snapshot.pageLabel || "Unknown")}`,
  ]

  const status = snapshot.pageState?.status
  if (status) {
    lines.push(`- Current status: ${formatSummaryValue(status)}`)
  }

  const seenLabels = new Set()
  const summaryCards = Array.isArray(snapshot.summaryCards) ? snapshot.summaryCards.slice(0, 5) : []
  summaryCards.forEach((card) => {
    const label = formatSummaryValue(card?.label)
    const value = formatSummaryValue(card?.value)
    if (label !== "-") {
      seenLabels.add(label.toLowerCase())
      lines.push(`- ${label}: ${value}`)
    }
  })

  const pageData = snapshot.pageData || {}
  const dataHighlights = [
    ["Selected service date", pageData.serviceDate],
    ["Run status", pageData.runStatus],
    ["Waiting jobs", pageData.waitingJobs],
    ["Total routes", pageData.totalRoutes],
    ["Total clusters", pageData.totalClusters],
    ["Assigned route", pageData.assignedRoute],
    ["Next stop", pageData.nextStop],
    ["Validation status", pageData.validationStatus],
    ["Active panel", pageData.activePanel],
  ]

  dataHighlights.forEach(([label, value]) => {
    if (value === null || value === undefined || value === "") {
      return
    }

    if (!seenLabels.has(label.toLowerCase())) {
      lines.push(`- ${label}: ${formatSummaryValue(value)}`)
    }
  })

  const visibleActions = Array.isArray(snapshot.visibleActions)
    ? snapshot.visibleActions.filter(Boolean).slice(0, 6)
    : []
  if (visibleActions.length) {
    lines.push(`- Available actions: ${visibleActions.join(", ")}`)
  }

  const nextRecommendedStep = pageData.nextRecommendedStep || snapshot.nextRecommendedStep
  if (nextRecommendedStep) {
    lines.push(`- Recommended next step: ${formatSummaryValue(nextRecommendedStep)}`)
  }

  return lines.join("\n")
}

export default function PageSnapshotProvider({ children, userRole }) {
  const location = useLocation()
  const [customSnapshotEntry, setCustomSnapshotEntry] = useState(null)

  const pageContext = useMemo(
    () => resolvePageContext(location.pathname, userRole),
    [location.pathname, userRole]
  )

  const setPageSnapshot = useCallback((nextSnapshot) => {
    setCustomSnapshotEntry((previousEntry) => {
      const previousSnapshot = previousEntry?.snapshot || null
      const resolvedSnapshot =
        typeof nextSnapshot === "function"
          ? nextSnapshot(previousSnapshot)
          : nextSnapshot

      return {
        pathname: location.pathname,
        snapshot: sanitizeSnapshotValue(resolvedSnapshot),
      }
    })
  }, [location.pathname])

  const clearPageSnapshot = useCallback(() => {
    setCustomSnapshotEntry(null)
  }, [])

  const customSnapshot =
    customSnapshotEntry?.pathname === location.pathname
      ? customSnapshotEntry.snapshot
      : null

  const pageSnapshot = useMemo(
    () =>
      mergeSnapshots(
        buildBaseSnapshot(location.pathname, pageContext, userRole),
        customSnapshot
      ),
    [customSnapshot, location.pathname, pageContext, userRole]
  )

  const pageSnapshotSummary = useMemo(
    () => buildPageSnapshotSummary(pageSnapshot),
    [pageSnapshot]
  )

  const value = useMemo(
    () => ({
      pageContext,
      pageSnapshot,
      pageSnapshotSummary,
      setPageSnapshot,
      clearPageSnapshot,
    }),
    [clearPageSnapshot, pageContext, pageSnapshot, pageSnapshotSummary, setPageSnapshot]
  )

  return (
    <PageSnapshotContext.Provider value={value}>
      {children}
    </PageSnapshotContext.Provider>
  )
}

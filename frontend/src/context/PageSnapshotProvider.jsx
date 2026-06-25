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

const PAGE_DATA_HIGHLIGHTS = [
  ["Selected service date", "serviceDate"],
  ["Run status", "runStatus"],
  ["Scheduler next run", "schedulerNextRun"],
  ["Batch window minutes", "batchWindowMinutes"],
  ["Waiting jobs", "waitingJobs"],
  ["Draft jobs", "draftJobs"],
  ["Validated jobs", "validatedJobs"],
  ["Total routes", "totalRoutes"],
  ["Total clusters", "totalClusters"],
  ["Assigned route", "assignedRoute"],
  ["Next stop", "nextStop"],
  ["Validation status", "validationStatus"],
  ["Active panel", "activePanel"],
  ["Application status", "applicationStatus"],
  ["Payment status", "paymentStatus"],
  ["Subscription status", "subscriptionStatus"],
  ["Next pickup", "nextPickup"],
  ["Pickup source", "pickupSource"],
  ["Readiness", "readiness"],
  ["Readiness blockers", "readinessBlockers"],
  ["Vendor status", "vendorStatus"],
  ["Vendor next action", "vendorNextAction"],
  ["Missing required documents", "missingRequiredDocuments"],
  ["Rejected documents", "rejectedDocuments"],
  ["Pending documents", "pendingDocuments"],
  ["Required documents uploaded", "requiredDocumentsUploaded"],
  ["Documents approved", "documentsApproved"],
  ["Ready for evaluation", "readyForEvaluation"],
  ["Qualified candidates", "qualifiedCandidates"],
  ["Preferred vendors", "preferredVendors"],
  ["Need caution", "needCaution"],
  ["Top candidate", "topCandidate"],
  ["Evaluation due", "evaluationDue"],
  ["Average score", "averageScore"],
  ["Top vendor", "topVendor"],
  ["Active vendor", "activeVendor"],
  ["Evaluation drawer", "evaluationDrawer"],
  ["Filters", "filters"],
]

function shouldShowHighlight(value) {
  if (value === null || value === undefined || value === "") {
    return false
  }

  if (Array.isArray(value)) {
    return value.length > 0
  }

  if (typeof value === "object") {
    return Object.keys(value).length > 0
  }

  return true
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
  PAGE_DATA_HIGHLIGHTS.forEach(([label, key]) => {
    const value = pageData[key]
    if (!shouldShowHighlight(value)) {
      return
    }

    if (!seenLabels.has(label.toLowerCase())) {
      seenLabels.add(label.toLowerCase())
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
  const currentPathKey = `${location.pathname}${location.search}`

  const pageContext = useMemo(
    () => resolvePageContext(currentPathKey, userRole),
    [currentPathKey, userRole]
  )

  const setPageSnapshot = useCallback((nextSnapshot) => {
    setCustomSnapshotEntry((previousEntry) => {
      const previousSnapshot = previousEntry?.snapshot || null
      const resolvedSnapshot =
        typeof nextSnapshot === "function"
          ? nextSnapshot(previousSnapshot)
          : nextSnapshot

      return {
        pathname: currentPathKey,
        snapshot: sanitizeSnapshotValue(resolvedSnapshot),
      }
    })
  }, [currentPathKey])

  const clearPageSnapshot = useCallback(() => {
    setCustomSnapshotEntry(null)
  }, [])

  const customSnapshot =
    customSnapshotEntry?.pathname === currentPathKey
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

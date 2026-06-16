import { useContext, useEffect, useMemo, useRef } from "react"

import { PageSnapshotContext } from "../context/page-snapshot-context"

export function usePageSnapshot() {
  const context = useContext(PageSnapshotContext)

  if (!context) {
    throw new Error("usePageSnapshot must be used within PageSnapshotProvider")
  }

  return context
}

export function useRegisterPageSnapshot(snapshot) {
  const { setPageSnapshot, clearPageSnapshot } = usePageSnapshot()
  const registeredSnapshotRef = useRef("")
  const snapshotKey = useMemo(() => (snapshot ? JSON.stringify(snapshot) : ""), [snapshot])

  useEffect(() => {
    if (!snapshotKey) {
      registeredSnapshotRef.current = ""
      clearPageSnapshot()
      return undefined
    }

    if (registeredSnapshotRef.current === snapshotKey) {
      return undefined
    }

    registeredSnapshotRef.current = snapshotKey
    setPageSnapshot(JSON.parse(snapshotKey))

    return () => {
      registeredSnapshotRef.current = ""
      clearPageSnapshot()
    }
  }, [clearPageSnapshot, setPageSnapshot, snapshotKey])
}

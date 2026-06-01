import { useContext, useEffect } from "react"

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

  useEffect(() => {
    if (!snapshot) {
      clearPageSnapshot()
      return undefined
    }

    setPageSnapshot(snapshot)

    return () => {
      clearPageSnapshot()
    }
  }, [clearPageSnapshot, setPageSnapshot, snapshot])
}

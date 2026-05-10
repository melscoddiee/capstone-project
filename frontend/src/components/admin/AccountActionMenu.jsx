import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import Button from "../ui/Button"
import DashboardIcon from "../layout/DashboardIcon"

const DEFAULT_LABELS = {
  accept: "Accept",
  hold: "Hold",
  reject: "Reject",
  holdReason: "Reason for hold",
  rejectReason: "Reason for reject",
  reasonPlaceholder: "Write the reason for this action",
  save: "Save Action",
}

export default function AccountActionMenu({
  disabled,
  role,
  onAction,
  labels = DEFAULT_LABELS,
  buildPayload,
  acceptDisabled = false,
  acceptHelper = "",
}) {
  const [open, setOpen] = useState(false)
  const [reasonMode, setReasonMode] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const reset = () => {
    setOpen(false)
    setReasonMode("")
    setReason("")
    setLoading(false)
    setError("")
  }

  useEffect(() => {
    if (!open) return undefined

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return

      const menuWidth = reasonMode ? 320 : 192
      const estimatedHeight = reasonMode ? 260 : 156
      const gap = 8
      const viewportPadding = 12
      const openUp =
        window.innerHeight - rect.bottom < estimatedHeight + gap && rect.top > estimatedHeight

      const top = openUp
        ? Math.max(viewportPadding, rect.top - estimatedHeight - gap)
        : Math.min(window.innerHeight - estimatedHeight - viewportPadding, rect.bottom + gap)
      const left = Math.min(
        Math.max(viewportPadding, rect.right - menuWidth),
        window.innerWidth - menuWidth - viewportPadding
      )

      setMenuStyle({
        position: "fixed",
        top,
        left,
        width: menuWidth,
        zIndex: 80,
      })
    }

    updatePosition()
    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)

    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [open, reasonMode])

  const getPayload = (action, nextReason) => {
    if (buildPayload) {
      return buildPayload(action, nextReason)
    }

    return {
      role,
      action,
      reason: nextReason,
    }
  }

  const submitAction = async (payload) => {
    setLoading(true)
    setError("")

    try {
      await onAction(payload)
      reset()
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-11 w-11 items-center justify-center rounded-xl border text-lg font-bold shadow-sm transition ${
          disabled
            ? "cursor-not-allowed border-gray-200 bg-gray-100 text-gray-300"
            : "border-teal-200 bg-teal-50 text-teal-700 hover:border-teal-300 hover:bg-teal-100"
        }`}
        aria-label="Account actions"
      >
        <DashboardIcon name="more" className="h-5 w-5" />
      </button>

      {open && menuStyle
        ? createPortal(
            <div style={menuStyle} className="rounded-2xl border border-gray-100 bg-white p-2 shadow-xl">
              {!reasonMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (acceptDisabled) {
                        return
                      }
                      submitAction(getPayload("accept", null))
                    }}
                    aria-disabled={acceptDisabled}
                    title={acceptDisabled ? acceptHelper : labels.accept}
                    className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                      acceptDisabled
                        ? "cursor-not-allowed text-gray-300"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {labels.accept}
                  </button>
                  {acceptDisabled && acceptHelper ? (
                    <p className="px-3 pb-2 pt-1 text-xs leading-5 text-slate-400">{acceptHelper}</p>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setReasonMode("hold")}
                    className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-amber-700 hover:bg-amber-50"
                  >
                    {labels.hold}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReasonMode("reject")}
                    className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    {labels.reject}
                  </button>
                </>
              ) : (
                <div className="p-2">
                  <p className="text-sm font-medium text-gray-900">
                    {reasonMode === "hold" ? labels.holdReason : labels.rejectReason}
                  </p>

                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="mt-3 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-300"
                    placeholder={labels.reasonPlaceholder}
                  />

                  {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReasonMode("")
                        setReason("")
                        setError("")
                      }}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
                    >
                      Back
                    </button>

                    <div className="flex-1">
                      <Button
                        className="py-2.5 text-sm"
                        onClick={() => submitAction(getPayload(reasonMode, reason))}
                        loading={loading}
                      >
                        {labels.save}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>,
            document.body
          )
        : null}
    </div>
  )
}

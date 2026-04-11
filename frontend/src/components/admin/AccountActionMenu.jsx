import { useEffect, useRef, useState } from "react"
import Button from "../ui/Button"

export default function AccountActionMenu({ disabled, role, onAction }) {
  const [open, setOpen] = useState(false)
  const [reasonMode, setReasonMode] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const containerRef = useRef(null)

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
        :
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-48 rounded-2xl border border-gray-100 bg-white p-2 shadow-xl">
          {!reasonMode ? (
            <>
              <button
                type="button"
                onClick={() => submitAction({ role, action: "accept", reason: null })}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => setReasonMode("hold")}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-amber-700 hover:bg-amber-50"
              >
                Hold
              </button>
              <button
                type="button"
                onClick={() => setReasonMode("reject")}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Reject
              </button>
            </>
          ) : (
            <div className="p-2">
              <p className="text-sm font-medium text-gray-900">
                {reasonMode === "hold" ? "Reason for hold" : "Reason for reject"}
              </p>

              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-3 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-300"
                placeholder="Write the reason for this action"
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
                    onClick={() =>
                      submitAction({
                        role,
                        action: reasonMode,
                        reason,
                      })
                    }
                    loading={loading}
                  >
                    Save Action
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

import { useState } from "react"

import AccountActionDialog from "./AccountActionDialog"

const ACTION_CONFIG = {
  accept: {
    label: "Approve",
    className: "border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700",
  },
  send_back: {
    label: "Send Back",
    className: "border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300 hover:bg-amber-100",
  },
  reject: {
    label: "Reject",
    className: "border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100",
  },
  hold: {
    label: "Hold",
    className: "border-violet-200 bg-violet-50 text-violet-700 hover:border-violet-300 hover:bg-violet-100",
  },
}

export default function DriverApprovalActionBar({
  role,
  disabled = false,
  onAction,
}) {
  const [dialogMode, setDialogMode] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const closeDialog = () => {
    if (loading) {
      return
    }

    setDialogMode("")
    setReason("")
    setError("")
  }

  const submitAction = async (action, nextReason = null) => {
    setLoading(true)
    setError("")

    try {
      await onAction({
        role,
        action,
        reason: nextReason,
      })
      setDialogMode("")
      setReason("")
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="rounded-[26px] border border-slate-200 bg-white/90 p-3 shadow-sm">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="pr-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              Review Actions
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Choose the decision for this driver request.
            </p>
          </div>

          <div className="grid flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(ACTION_CONFIG).map(([action, config]) => (
              <button
                key={action}
                type="button"
                disabled={disabled || loading}
                onClick={() => {
                  if (action === "accept") {
                    void submitAction("accept", null)
                    return
                  }

                  setDialogMode(action)
                  setReason("")
                  setError("")
                }}
                className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 ${config.className}`}
              >
                {config.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <AccountActionDialog
        open={Boolean(dialogMode)}
        mode={dialogMode}
        value={reason}
        onChange={setReason}
        onClose={closeDialog}
        onSubmit={() => submitAction(dialogMode, reason)}
        loading={loading}
        error={error}
        placeholder="Write the message that will be shared with the driver"
        labels={{
          fieldLabel: "Driver message",
        }}
      />
    </>
  )
}

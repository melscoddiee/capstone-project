import { useState } from "react"

import AccountActionDialog from "./AccountActionDialog"
import { usePreferences } from "../../hooks/usePreferences"

const ACTION_CONFIG = {
  accept: {
    label: "Approve",
    className: "border-emerald-300/60 bg-emerald-600 text-white hover:bg-emerald-500",
  },
  send_back: {
    label: "Send Back",
    className: "border-amber-300 bg-amber-50 text-amber-700 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-300/70 dark:bg-amber-300/10 dark:text-amber-100 dark:hover:border-amber-200 dark:hover:bg-amber-300/15",
  },
  reject: {
    label: "Reject",
    className: "border-rose-300 bg-rose-50 text-rose-700 hover:border-rose-400 hover:bg-rose-100 dark:border-rose-300/70 dark:bg-rose-300/10 dark:text-rose-100 dark:hover:border-rose-200 dark:hover:bg-rose-300/15",
  },
  hold: {
    label: "Hold",
    className: "border-violet-300 bg-violet-50 text-violet-700 hover:border-violet-400 hover:bg-violet-100 dark:border-violet-300/70 dark:bg-violet-300/10 dark:text-violet-100 dark:hover:border-violet-200 dark:hover:bg-violet-300/15",
  },
}

// Keep the hold action available in the frontend configuration for future use,
// but do not expose it in the current driver-registration review workflow.
const VISIBLE_DRIVER_ACTIONS = ["accept", "send_back", "reject"]

export default function DriverApprovalActionBar({
  role,
  disabled = false,
  acceptDisabled = false,
  acceptDisabledReason = "",
  onAction,
}) {
  const { t } = usePreferences()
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
      <div className="rounded-[26px] border border-slate-200 bg-white p-3 shadow-[0_12px_34px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-[0_12px_34px_rgba(0,0,0,0.2)]">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="pr-2">
            {/* <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              Review Actions
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Choose the decision for this driver request.
            </p> */}
          </div>

          <div className="grid flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {VISIBLE_DRIVER_ACTIONS.map((action) => {
              const config = ACTION_CONFIG[action]

              return (
                <button
                  key={action}
                  type="button"
                  disabled={disabled || loading || (action === "accept" && acceptDisabled)}
                  title={action === "accept" && acceptDisabled ? acceptDisabledReason : undefined}
                  onClick={() => {
                    if (action === "accept") {
                      void submitAction("accept", null)
                      return
                    }

                    setDialogMode(action)
                    setReason("")
                    setError("")
                  }}
                  className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:border-slate-800 dark:disabled:bg-slate-900 dark:disabled:text-slate-600 ${config.className}`}
                >
                  {t(`approval.action_${action}`, config.label)}
                </button>
              )
            })}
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
        placeholder={t("approval.driver_message_placeholder", "Write the message that will be shared with the driver")}
        labels={{
          fieldLabel: t("approval.driver_message", "Driver message"),
        }}
      />
    </>
  )
}

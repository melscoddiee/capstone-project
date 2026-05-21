import { useState } from "react"

import AccountActionDialog from "./AccountActionDialog"

const ACTION_STYLES = {
  accept: "border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700",
  send_back: "border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300 hover:bg-amber-100",
  reject: "border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100",
}

export default function ApprovalDecisionBar({
  title = "Review Actions",
  description = "Choose the decision for this submission.",
  disabled = false,
  acceptDisabled = false,
  acceptHelper = "",
  labels = {},
  onAction,
}) {
  const [dialogMode, setDialogMode] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const copy = {
    accept: labels.accept || "Approve",
    send_back: labels.send_back || "Send Back",
    reject: labels.reject || "Reject",
    sendBackReason: labels.sendBackReason || "Reason for send back",
    rejectReason: labels.rejectReason || "Reason for reject",
    reasonPlaceholder:
      labels.reasonPlaceholder || "Write the message that will be shared with the user.",
    save: labels.save || "Save Message",
    fieldLabel: labels.fieldLabel || "Message",
  }

  function closeDialog() {
    if (loading) {
      return
    }

    setDialogMode("")
    setReason("")
    setError("")
  }

  async function submitAction(action, nextReason = null) {
    setLoading(true)
    setError("")

    try {
      await onAction({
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
              {title}
            </p>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
            {acceptDisabled && acceptHelper ? (
              <p className="mt-2 text-xs leading-5 text-amber-700">{acceptHelper}</p>
            ) : null}
          </div>

          <div className="grid flex-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={disabled || loading || acceptDisabled}
              onClick={() => void submitAction("accept", null)}
              className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 ${ACTION_STYLES.accept}`}
            >
              {copy.accept}
            </button>

            <button
              type="button"
              disabled={disabled || loading}
              onClick={() => {
                setDialogMode("send_back")
                setReason("")
                setError("")
              }}
              className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 ${ACTION_STYLES.send_back}`}
            >
              {copy.send_back}
            </button>

            <button
              type="button"
              disabled={disabled || loading}
              onClick={() => {
                setDialogMode("reject")
                setReason("")
                setError("")
              }}
              className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 ${ACTION_STYLES.reject}`}
            >
              {copy.reject}
            </button>
          </div>
        </div>
      </div>

      <AccountActionDialog
        open={Boolean(dialogMode)}
        mode={dialogMode}
        value={reason}
        onChange={setReason}
        onClose={closeDialog}
        onSubmit={() => submitAction(dialogMode === "send_back" ? "hold" : "reject", reason)}
        loading={loading}
        error={error}
        placeholder={copy.reasonPlaceholder}
        labels={{
          fieldLabel: copy.fieldLabel,
          submitLabel: copy.save,
        }}
        copy={{
          send_back: {
            eyebrow: "Revision required",
            title: copy.sendBackReason,
            description: "Explain clearly what the vendor must revise before it can be reviewed again.",
            accentClassName: "text-amber-600",
            buttonClassName: "bg-amber-500 text-white hover:!bg-amber-600",
            submitLabel: copy.save,
          },
          reject: {
            eyebrow: "Reject account",
            title: copy.rejectReason,
            description: "Give a clear rejection message so the vendor understands why this request cannot be approved.",
            accentClassName: "text-rose-600",
            buttonClassName: "bg-rose-600 text-white hover:!bg-rose-700",
            submitLabel: copy.save,
          },
        }}
      />
    </>
  )
}

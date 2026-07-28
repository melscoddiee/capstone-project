import { useState } from "react"

import AccountActionDialog from "./AccountActionDialog"
import { usePreferences } from "../../hooks/usePreferences"

const ACTION_STYLES = {
  accept: "border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:border-emerald-400 hover:bg-emerald-100 dark:bg-transparent dark:text-emerald-100 dark:ring-emerald-300/70 dark:hover:bg-emerald-400/10",
  accept_with_note: "border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:border-teal-400 hover:bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:bg-teal-400/10",
  send_back: "border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:border-amber-400 hover:bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70 dark:hover:bg-amber-400/10",
  hold: "border-violet-300 bg-violet-50 text-violet-700 ring-1 ring-violet-200 hover:border-violet-400 hover:bg-violet-100 dark:bg-transparent dark:text-violet-100 dark:ring-violet-300/70 dark:hover:bg-violet-400/10",
  resume: "border-sky-300 bg-sky-50 text-sky-700 ring-1 ring-sky-200 hover:border-sky-400 hover:bg-sky-100 dark:bg-transparent dark:text-sky-100 dark:ring-sky-300/70 dark:hover:bg-sky-400/10",
  reject: "border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:border-rose-400 hover:bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:bg-rose-400/10",
}

export default function ApprovalDecisionBar({
  title = "Review Actions",
  description = "Choose the decision for this submission.",
  disabled = false,
  status = "pending",
  sendBackDisabled = false,
  holdDisabled = false,
  acceptDisabled = false,
  acceptHelper = "",
  hiddenActions = [],
  labels = {},
  layout = "inline",
  onAction,
}) {
  const { t } = usePreferences()
  const resolvedTitle = title === "Review Actions" ? t("approval.review_actions", title) : title
  const resolvedDescription = description === "Choose the decision for this submission."
    ? t("approval.review_actions_desc", description)
    : description
  const [dialogMode, setDialogMode] = useState("")
  const [reason, setReason] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const copy = {
    accept: labels.accept || t("common.approve", "Approve"),
    acceptWithNote: labels.acceptWithNote || "",
    send_back: labels.send_back || t("status.send_back", "Send Back"),
    hold: labels.hold || t("status.on_hold", "Hold"),
    resume: labels.resume || t("approval.resume_review", "Resume Review"),
    reopen: labels.reopen || t("approval.reopen_vendor", "Reopen for Revision"),
    reject: labels.reject || t("common.reject", "Reject"),
    acceptWithNoteReason: labels.acceptWithNoteReason || t("approval.qualification_note", "Qualification note"),
    sendBackReason: labels.sendBackReason || t("approval.reason_send_back", "Reason for send back"),
    holdReason: labels.holdReason || t("approval.reason_hold", "Reason for hold"),
    reopenReason: labels.reopenReason || t("approval.reason_reopen", "Reason for reopening"),
    rejectReason: labels.rejectReason || t("approval.reason_reject", "Reason for reject"),
    reasonPlaceholder:
      labels.reasonPlaceholder || t("approval.user_message_placeholder", "Write the message that will be shared with the user."),
    save: labels.save || t("approval.save_message", "Save Message"),
    fieldLabel: labels.fieldLabel || t("approval.message", "Message"),
  }
  const isOnHold = status === "on_hold"
  const isRejected = status === "rejected"
  const hiddenActionSet = new Set(hiddenActions)
  const showAcceptWithNote = copy.acceptWithNote && !hiddenActionSet.has("accept_with_note")
  const showHold = !hiddenActionSet.has("hold")
  const showSendBack = !hiddenActionSet.has("send_back")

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
      <div className="rounded-lg border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
        <div className={`flex flex-col gap-4 ${layout === "inline" ? "xl:flex-row xl:items-center" : ""}`}>
          <div className={layout === "inline" ? "pr-2" : ""}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {resolvedTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{resolvedDescription}</p>
            {acceptDisabled && acceptHelper ? (
              <p className="mt-2 text-xs leading-5 text-amber-700 dark:text-amber-200">{acceptHelper}</p>
            ) : null}
          </div>

          <div className={`grid gap-2 ${layout === "inline" ? "flex-1 sm:grid-cols-5" : ""}`}>
            {isOnHold ? (
              <button
                type="button"
                disabled={disabled || loading}
                onClick={() => void submitAction("resume", null)}
                className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${ACTION_STYLES.resume}`}
              >
                {copy.resume}
              </button>
            ) : isRejected ? (
              <button
                type="button"
                disabled={disabled || loading}
                onClick={() => {
                  setDialogMode("reopen")
                  setReason("")
                  setError("")
                }}
                className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${ACTION_STYLES.send_back}`}
              >
                {copy.reopen}
              </button>
            ) : (
              <>
            <button
              type="button"
              disabled={disabled || loading || acceptDisabled}
              onClick={() => void submitAction("accept", null)}
              className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500 ${ACTION_STYLES.accept}`}
            >
              {copy.accept}
            </button>

            {showAcceptWithNote ? (
              <button
                type="button"
                disabled={disabled || loading}
                onClick={() => {
                  setDialogMode("accept_with_note")
                  setReason("")
                  setError("")
                }}
                className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500 ${ACTION_STYLES.accept_with_note}`}
              >
                {copy.acceptWithNote}
              </button>
            ) : null}

            {showHold ? (
              <button
                type="button"
                disabled={disabled || loading || holdDisabled}
                onClick={() => {
                  setDialogMode("hold")
                  setReason("")
                  setError("")
                }}
                className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 ${ACTION_STYLES.hold}`}
              >
                {copy.hold}
              </button>
            ) : null}

            {showSendBack ? (
              <button
                type="button"
                disabled={disabled || loading || sendBackDisabled}
                onClick={() => {
                  setDialogMode("send_back")
                  setReason("")
                  setError("")
                }}
                className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500 ${ACTION_STYLES.send_back}`}
              >
                {copy.send_back}
              </button>
            ) : null}

            <button
              type="button"
              disabled={disabled || loading}
              onClick={() => {
                setDialogMode("reject")
                setReason("")
                setError("")
              }}
              className={`inline-flex h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 disabled:ring-0 dark:disabled:border-slate-700 dark:disabled:bg-transparent dark:disabled:text-slate-500 ${ACTION_STYLES.reject}`}
            >
              {copy.reject}
            </button>
              </>
            )}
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
        placeholder={copy.reasonPlaceholder}
        labels={{
          fieldLabel: copy.fieldLabel,
          submitLabel: copy.save,
          cancelLabel: labels.cancelLabel || t("common.cancel", "Cancel"),
          closeLabel: labels.closeLabel || t("approval.close_action_dialog", "Close action dialog"),
        }}
        copy={{
          send_back: {
            eyebrow: labels.sendBackEyebrow || t("approval.revision_required", "Revision required"),
            title: copy.sendBackReason,
            description: labels.sendBackDescription || t("approval.vendor_send_back_desc", "Explain clearly what the vendor must revise before it can be reviewed again."),
            accentClassName: "text-amber-600",
            buttonClassName: "border border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:!bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:ring-amber-300/70 dark:hover:!bg-amber-400/10",
            submitLabel: copy.save,
          },
          hold: {
            eyebrow: t("approval.hold_review", "Review hold"),
            title: copy.holdReason,
            description: t("approval.hold_review_desc", "Pause this review without asking the vendor to revise or resubmit."),
            accentClassName: "text-violet-600",
            buttonClassName: ACTION_STYLES.hold,
            submitLabel: copy.save,
          },
          reopen: {
            eyebrow: t("approval.reopen_vendor", "Reopen vendor"),
            title: copy.reopenReason,
            description: t("approval.reopen_vendor_desc", "Reopen this terminal rejection as a new, explicitly audited revision request."),
            accentClassName: "text-amber-600",
            buttonClassName: ACTION_STYLES.send_back,
            submitLabel: copy.save,
          },
          accept_with_note: {
            eyebrow: labels.acceptWithNoteEyebrow || t("approval.qualified_with_note", "Qualified with note"),
            title: copy.acceptWithNoteReason,
            description: labels.acceptWithNoteDescription || t("approval.accept_note_desc", "Add the condition or risk note before moving this vendor into selection ranking."),
            accentClassName: "text-teal-600",
            buttonClassName: "border border-teal-300 bg-teal-50 text-teal-700 ring-1 ring-teal-200 hover:!bg-teal-100 dark:bg-transparent dark:text-teal-100 dark:ring-teal-300/70 dark:hover:!bg-teal-400/10",
            submitLabel: copy.save,
          },
          reject: {
            eyebrow: labels.rejectEyebrow || t("approval.reject_account", "Reject account"),
            title: copy.rejectReason,
            description: labels.rejectDescription || t("approval.vendor_reject_desc", "Give a clear rejection message so the vendor understands why this request cannot be approved."),
            accentClassName: "text-rose-600",
            buttonClassName: "border border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:!bg-rose-100 dark:bg-transparent dark:text-rose-100 dark:ring-rose-300/70 dark:hover:!bg-rose-400/10",
            submitLabel: copy.save,
          },
        }}
      />
    </>
  )
}

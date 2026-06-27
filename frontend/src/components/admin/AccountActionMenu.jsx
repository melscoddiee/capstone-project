import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import DashboardIcon from "../layout/DashboardIcon"
import AccountActionDialog from "./AccountActionDialog"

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
  const menuRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      const target = event.target
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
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

      const menuWidth = 192
      const estimatedHeight = 156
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

  const openReasonDialog = (mode) => {
    setOpen(false)
    setReasonMode(mode)
    setReason("")
    setError("")
  }

  const closeReasonDialog = () => {
    setReasonMode("")
    setReason("")
    setLoading(false)
    setError("")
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
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600"
            : "border-teal-200 bg-white text-teal-700 hover:border-teal-300 hover:bg-teal-50 dark:border-teal-300/70 dark:bg-slate-950 dark:text-teal-100 dark:hover:border-teal-200 dark:hover:bg-teal-300/10"
        }`}
        aria-label="Account actions"
      >
        <DashboardIcon name="more" className="h-5 w-5" />
      </button>

      {open && menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              style={menuStyle}
              className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-950"
            >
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
                    ? "cursor-not-allowed text-slate-400 dark:text-slate-600"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900"
                }`}
              >
                {labels.accept}
              </button>
              {acceptDisabled && acceptHelper ? (
                <p className="px-3 pb-2 pt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{acceptHelper}</p>
              ) : null}
              <button
                type="button"
                onClick={() => openReasonDialog("hold")}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-100 dark:hover:bg-amber-300/10"
              >
                {labels.hold}
              </button>
              <button
                type="button"
                onClick={() => openReasonDialog("reject")}
                className="block w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-100 dark:hover:bg-rose-300/10"
              >
                {labels.reject}
              </button>
            </div>,
            document.body
          )
        : null}

      <AccountActionDialog
        open={Boolean(reasonMode)}
        mode={reasonMode}
        value={reason}
        onChange={setReason}
        onClose={closeReasonDialog}
        onSubmit={() => submitAction(getPayload(reasonMode, reason))}
        loading={loading}
        error={error}
        placeholder={labels.reasonPlaceholder}
        labels={{
          fieldLabel: "Message",
          submitLabel: labels.save,
        }}
        copy={{
          hold: {
            eyebrow: "Account action",
            title: labels.holdReason,
            description: "Add a clear message that will be shared with the user.",
            accentClassName: "text-amber-600",
            buttonClassName: "bg-amber-500 text-white hover:!bg-amber-600",
            submitLabel: labels.save,
          },
          reject: {
            eyebrow: "Account action",
            title: labels.rejectReason,
            description: "Add a clear message that will be shared with the user.",
            accentClassName: "text-rose-600",
            buttonClassName: "bg-rose-600 text-white hover:!bg-rose-700",
            submitLabel: labels.save,
          },
        }}
      />
    </div>
  )
}

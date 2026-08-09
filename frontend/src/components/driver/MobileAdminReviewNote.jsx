import DashboardIcon from "../layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
import { APPROVAL_STATUS } from "../../utils/authFlow"

export default function MobileAdminReviewNote({ status, note }) {
  const { t } = usePreferences()
  const isRevision = status === APPROVAL_STATUS.SEND_BACK || status === "revision_requested"
  const isRejected = status === APPROVAL_STATUS.REJECTED

  if (!isRevision && !isRejected) return null

  const cleanNote = String(note || "").trim()
  const title = isRejected
    ? t("driver.onboarding.admin_rejection_note", "Admin rejection note")
    : t("driver.onboarding.admin_revision_note", "Admin revision note")
  const fallback = t(
    "driver.onboarding.admin_note_fallback",
    "No detailed note is available. Please contact the administrator before resubmitting."
  )

  return (
    <section
      className={`driver-mobile-admin-review-note ${isRejected ? "rejected" : "revision"}`}
      aria-live="polite"
    >
      <span className="driver-mobile-admin-review-note-icon" aria-hidden="true">
        <DashboardIcon name="alert" />
      </span>
      <div className="driver-mobile-admin-review-note-content">
        <p>{title}</p>
        <strong>{cleanNote || fallback}</strong>
        {isRevision ? (
          <small>
            {t(
              "driver.onboarding.admin_revision_note_help",
              "Correct the item above, save your changes, then submit the registration again."
            )}
          </small>
        ) : null}
      </div>
    </section>
  )
}

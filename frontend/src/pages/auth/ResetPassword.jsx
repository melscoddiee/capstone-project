import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { usePreferences } from "../../hooks/usePreferences"
import { validatePassword, validatePasswordConfirmation } from "../../utils/authValidation"
import DashboardIcon from "../../components/layout/DashboardIcon"

export default function ResetPassword() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [touched, setTouched] = useState({})

  const fieldErrors = {
    password: validatePassword(password, t),
    confirmPassword: validatePasswordConfirmation(password, confirmPassword, t),
  }
  const canSubmit = Object.values(fieldErrors).every((error) => !error)
  const visibleError =
    Object.entries(fieldErrors).find(([field, error]) => error && touched[field])?.[1] || ""

  const handleResetPassword = async () => {
    if (!canSubmit) {
      setTouched({ password: true, confirmPassword: true })
      return
    }

    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      })

      if (error) throw error

      navigate("/login?notice=reset-success")
    } catch (err) {
      setFeedback({
        tone: "error",
        message: err.message || t("reset.error_failed", "Failed to reset password."),
      })
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f4fbfc] px-6 py-10">
      <button
        type="button"
        onClick={() => navigate("/login")}
        className="fixed left-4 top-4 z-30 inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-600/10 dark:text-teal-100 dark:hover:bg-white/8 sm:left-6 sm:top-6"
        aria-label={t("reset.back_to_login", "Back to Login")}
      >
        <DashboardIcon name="arrowLeft" className="h-4 w-4" />
        <span>{t("reset.back_to_login", "Back to Login")}</span>
      </button>

      <div className="mx-auto mt-12 max-w-xl rounded-[2rem] border border-teal-100 bg-white p-8 shadow-[0_24px_80px_rgba(42,124,136,0.12)] md:p-10">
        <div className="mx-auto max-w-md text-center">
          <h1 className="text-3xl font-semibold text-teal-700">
            {t("reset.title", "Reset Password")}
          </h1>

          <p className="mt-2 text-gray-500">
            {t("reset.subtitle", "Enter a new password for your account.")}
          </p>
        </div>

        <NoticeBanner
          message={feedback.message}
          tone={feedback.tone || "info"}
          onClose={() => setFeedback({ tone: "", message: "" })}
          className="mx-auto mt-6 max-w-md"
        />

        <div className="mx-auto mt-8 max-w-md space-y-5">
          <div>
            <label className="mb-2 block text-base text-teal-700">
              {t("reset.new_password", "New Password")}
            </label>
            <Input
              type="password"
              placeholder={t("reset.new_password_placeholder", "Enter your new password")}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setTouched((current) => ({ ...current, password: true }))
              }}
              onBlur={() => setTouched((current) => ({ ...current, password: true }))}
              autoComplete="new-password"
              canTogglePassword
              toggleLabels={{
                show: t("auth.show_password", "Show password"),
                hide: t("auth.hide_password", "Hide password"),
              }}
              hint={t(
                "validation.password_hint",
                "Use at least 8 characters with uppercase, lowercase, and a number."
              )}
              error={touched.password ? fieldErrors.password : ""}
              className="rounded-2xl border-teal-500 px-5 py-4"
            />
          </div>

          <div>
            <label className="mb-2 block text-base text-teal-700">
              {t("reset.confirm_password", "Confirm Password")}
            </label>
            <Input
              type="password"
              placeholder={t("reset.confirm_password_placeholder", "Confirm your new password")}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                setTouched((current) => ({ ...current, confirmPassword: true }))
              }}
              onBlur={() =>
                setTouched((current) => ({ ...current, confirmPassword: true }))
              }
              autoComplete="new-password"
              canTogglePassword
              toggleLabels={{
                show: t("auth.show_password", "Show password"),
                hide: t("auth.hide_password", "Hide password"),
              }}
              error={touched.confirmPassword ? fieldErrors.confirmPassword : ""}
              className="rounded-2xl border-teal-500 px-5 py-4"
            />
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[240px]">
          {visibleError ? (
            <p className="mb-3 text-sm text-rose-600">
              {t("validation.form_invalid", "Please fix the highlighted fields first.")}
            </p>
          ) : null}

          <Button
            onClick={handleResetPassword}
            loading={loading}
            disabled={!canSubmit}
            className="rounded-2xl"
          >
            {t("reset.save", "Save New Password")}
          </Button>
        </div>
      </div>
    </div>
  )
}

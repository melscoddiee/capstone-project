import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { usePreferences } from "../../hooks/usePreferences"

export default function ResetPassword() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })

  const handleResetPassword = async () => {
    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      if (!password || !confirmPassword) {
        throw new Error(
          t("reset.error_required", "Password and confirmation password are required.")
        )
      }

      if (password !== confirmPassword) {
        throw new Error(t("reset.error_mismatch", "Passwords do not match."))
      }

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
        className="text-teal-600 hover:underline"
      >
        ← {t("reset.back_to_login", "Back to Login")}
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
              onChange={(e) => setPassword(e.target.value)}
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
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="rounded-2xl border-teal-500 px-5 py-4"
            />
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[240px]">
          <Button onClick={handleResetPassword} loading={loading} className="rounded-2xl">
            {t("reset.save", "Save New Password")}
          </Button>
        </div>
      </div>
    </div>
  )
}

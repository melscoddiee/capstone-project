import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import { usePreferences } from "../../hooks/usePreferences"

export default function ResetPassword() {
  const { t } = usePreferences()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)

  const handleResetPassword = async () => {
    setLoading(true)

    try {
      if (!password || !confirmPassword) {
        throw new Error(t("reset.error_required", "Password and confirmation password are required."))
      }

      if (password !== confirmPassword) {
        throw new Error(t("reset.error_mismatch", "Passwords do not match."))
      }

      const { error } = await supabase.auth.updateUser({
        password,
      })

      if (error) throw error

      alert(t("reset.success", "Password was updated successfully."))
      navigate("/login")
    } catch (err) {
      alert(err.message)
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f4fbfc] px-6 py-10">
      <div className="mx-auto max-w-xl rounded-[2rem] border border-teal-100 bg-white p-8 shadow-[0_24px_80px_rgba(42,124,136,0.12)] md:p-10">
        <button
          type="button"
          onClick={() => navigate("/login")}
          className="text-teal-600 hover:underline"
        >
          ← {t("reset.back_to_login", "Back to Login")}
        </button>

        <h1 className="mt-8 text-3xl font-semibold text-teal-700">
          {t("reset.title", "Reset Password")}
        </h1>

        <p className="mt-2 text-gray-500">
          {t("reset.subtitle", "Enter a new password for your account.")}
        </p>

        <div className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-base text-teal-700">
              {t("reset.new_password", "New Password")}
            </label>
            <Input
              type="password"
              placeholder={t("reset.new_password_placeholder", "Enter your new password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            />
          </div>
        </div>

        <div className="mt-8">
          <Button onClick={handleResetPassword} loading={loading}>
            {t("reset.save", "Save New Password")}
          </Button>
        </div>
      </div>
    </div>
  )
}

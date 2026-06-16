import { useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import truckImage from "../../assets/images/truck.png"
import { usePreferences } from "../../hooks/usePreferences"
import { validateIdentifier } from "../../utils/authValidation"

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { t } = usePreferences()
  const [identifier, setIdentifier] = useState("")
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [touched, setTouched] = useState(false)

  const roleQuery = searchParams.get("role")
  const backToLoginHref = roleQuery ? `/login?role=${roleQuery}` : "/login"
  const identifierError = validateIdentifier(identifier, t)
  const canSubmit = !identifierError

  const resolveEmailForReset = async (value) => {
    const trimmedValue = value.trim()

    if (!trimmedValue) {
      throw new Error(
        t("forgot.error_identifier_required", "Username or email is required.")
      )
    }

    if (trimmedValue.includes("@")) {
      return trimmedValue
    }

    const { data, error } = await supabase.rpc("resolve_login_email", {
      identifier: trimmedValue,
    })

    if (!error && data) {
      return data
    }

    const { data: fallbackData } = await supabase
      .from("profiles")
      .select("email")
      .eq("username", trimmedValue)
      .maybeSingle()

    return fallbackData?.email || null
  }

  const handleSendReset = async () => {
    if (!canSubmit) {
      setTouched(true)
      return
    }

    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      const resolvedEmail = await resolveEmailForReset(identifier)

      if (resolvedEmail) {
        const { error } = await supabase.auth.resetPasswordForEmail(resolvedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        })

        if (error) throw error
      }

      setFeedback({
        tone: "success",
        message: t(
          "forgot.success_generic",
          "If the account exists, a password reset link has been sent to the registered email."
        ),
      })
    } catch (err) {
      setFeedback({
        tone: "error",
        message: err.message || t("forgot.error_failed", "Failed to send reset link."),
      })
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f4fbfc] px-4 py-6 sm:py-8 md:px-8">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-teal-100 bg-white shadow-[0_24px_80px_rgba(42,124,136,0.12)]">
        <button
          onClick={() => navigate(backToLoginHref)}
          className="ml-5 mt-5 text-teal-600 hover:underline sm:ml-6 sm:mt-6 md:ml-10"
        >
          ← {t("forgot.back_to_login", "Back to Login")}
        </button>

        <div className="grid md:min-h-[700px] md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center px-5 pb-8 pt-4 sm:px-8 sm:pb-10 md:px-14">
            <div className="text-center">
              <h1 className="text-3xl font-semibold leading-tight text-teal-700 sm:text-4xl md:text-5xl">
                Smart Logistics
                <br />
                Management System
              </h1>
            </div>

            <div className="mt-8 flex justify-center sm:mt-10">
              <img
                src={truckImage}
                alt="Logistics Illustration"
                className="w-full max-w-[420px] rounded-3xl object-cover sm:max-w-[520px]"
              />
            </div>
          </div>

          <div className="flex items-center px-5 pb-10 pt-4 sm:px-8 sm:pb-12 md:px-12">
            <div className="w-full max-w-md">
              <h2 className="text-2xl font-semibold text-teal-700 sm:text-3xl">
                {t("forgot.title", "Forgot Password")}
              </h2>

              <p className="mt-2 text-base text-teal-600/80 sm:text-lg">
                {t(
                  "forgot.subtitle",
                  "Enter your username or email and we will send a reset link."
                )}
              </p>

              <NoticeBanner
                message={feedback.message}
                tone={feedback.tone || "info"}
                onClose={() => setFeedback({ tone: "", message: "" })}
                className="mt-6"
              />

              <div className="mt-8 rounded-[28px] border border-teal-100 bg-teal-50/60 p-5 sm:mt-10 sm:p-6">
                <p className="text-sm leading-6 text-teal-700">
                  {t(
                    "forgot.card_help",
                    "For security, we will show the same response whether the account is found or not."
                  )}
                </p>

                <div className="mt-5">
                  <label className="mb-2 block text-base text-teal-700 sm:text-lg">
                    {t("common.username_or_email", "Username or Email")}
                  </label>

                  <Input
                    placeholder={t(
                      "forgot.identifier_placeholder",
                      "Enter your username or email"
                    )}
                    value={identifier}
                    onChange={(event) => {
                      setIdentifier(event.target.value)
                      setTouched(true)
                    }}
                    onBlur={() => setTouched(true)}
                    autoComplete="username"
                    error={touched ? identifierError : ""}
                    className="rounded-2xl border-teal-600 bg-white px-6 py-4 text-base text-slate-700 placeholder:text-slate-400 focus:ring-teal-300"
                  />
                </div>

                <div className="mt-6">
                  {touched && identifierError ? (
                    <p className="mb-3 text-sm text-rose-600">
                      {t("validation.form_invalid", "Please fix the highlighted fields first.")}
                    </p>
                  ) : null}

                  <Button
                    onClick={handleSendReset}
                    loading={loading}
                    disabled={!canSubmit}
                    className="rounded-2xl bg-teal-600 text-white hover:!bg-teal-700"
                  >
                    {t("forgot.send_reset_link", "Send Reset Link")}
                  </Button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(backToLoginHref)}
                className="mt-6 w-full rounded-2xl border border-teal-200 px-5 py-3 text-base font-semibold text-teal-700 transition hover:bg-teal-50"
              >
                {t("common.login", "Login")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

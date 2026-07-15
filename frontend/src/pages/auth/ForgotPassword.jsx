import { useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import PreferencesDock from "../../components/ui/PreferencesDock"
import truckImage from "../../assets/images/truck.png"
import logoImage from "../../assets/images/logo.jpg"
import { usePreferences } from "../../hooks/usePreferences"
import { validateIdentifier } from "../../utils/authValidation"
import DashboardIcon from "../../components/layout/DashboardIcon"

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
    <div className="relative min-h-screen overflow-hidden bg-[#eef8f9] px-4 py-6 text-slate-900 transition-colors duration-500 dark:bg-[#071321] dark:text-white sm:py-8 md:px-8">
      <PreferencesDock />

      <div className="pointer-events-none absolute -left-16 -top-20 h-60 w-60 rounded-full bg-teal-200/40 blur-3xl dark:bg-teal-500/10" />
      <div className="pointer-events-none absolute -bottom-20 right-0 h-72 w-72 rounded-full bg-cyan-200/30 blur-3xl dark:bg-cyan-400/10" />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[92rem] items-center justify-center sm:min-h-[calc(100vh-4rem)]">
        <button
          type="button"
          onClick={() => navigate(backToLoginHref)}
          className="fixed left-4 top-4 z-30 inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-600/10 dark:text-teal-100 dark:hover:bg-white/8 sm:left-6 sm:top-6"
          aria-label="Back to Login"
        >
          <DashboardIcon name="arrowLeft" className="h-4 w-4" />
          <span>{t("forgot.back_to_login", "Back to Login")}</span>
        </button>

        <div className="relative grid w-full min-w-0 items-center gap-8 py-14 sm:py-16 md:min-h-[660px] md:grid-cols-[minmax(0,1.12fr)_minmax(22rem,0.88fr)] md:gap-8 lg:gap-12 xl:gap-16">
          <div className="relative flex min-w-0 flex-col justify-center px-2 text-center sm:px-6 md:px-4 lg:px-8">
            <div className="pointer-events-none absolute left-3 bottom-36 hidden grid-cols-5 gap-3 opacity-50 dark:opacity-35 md:grid">
              {Array.from({ length: 20 }).map((_, index) => (
                <span key={index} className="h-1.5 w-1.5 rounded-full bg-teal-300" />
              ))}
            </div>

            <div className="text-center">
              <h1 className="mx-auto max-w-[15rem] text-[clamp(2rem,8vw,3.9rem)] font-extrabold leading-[0.98] text-teal-600 drop-shadow-sm dark:text-teal-300 sm:max-w-none md:text-[clamp(2.25rem,3.55vw,3.35rem)] xl:whitespace-nowrap xl:text-[clamp(3rem,3.45vw,3.85rem)]">
                Logistics Management System
              </h1>
            </div>

            <div className="mx-auto mt-5 h-1 w-28 rounded-full bg-gradient-to-r from-transparent via-teal-400 to-transparent opacity-80" />

            <div className="relative mx-auto mt-7 flex w-full max-w-[560px] flex-col items-center gap-6 sm:mt-8 sm:gap-8">
              <div className="absolute inset-x-8 bottom-8 h-28 rounded-full bg-teal-300/18 blur-3xl dark:bg-teal-300/16" />

              <img
                src={logoImage}
                alt="Waste4Change"
                className="relative z-10 w-28 object-contain drop-shadow-[0_18px_28px_rgba(45,212,191,0.2)] transition duration-500 dark:brightness-110 dark:saturate-110 sm:w-36"
              />

              <img
                src={truckImage}
                alt="Logistics Illustration"
                className="relative z-10 w-full max-w-[460px] object-contain mix-blend-multiply transition duration-500 dark:mix-blend-normal dark:brightness-[1.48] dark:contrast-[1.12] dark:saturate-[1.35] sm:max-w-[540px]"
              />
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-center px-2 sm:px-6 md:px-4 lg:px-8">
            <div className="w-full max-w-md animate-[fadeSlideUp_0.75s_0.12s_ease-out_both]">
              <h2 className="text-3xl font-bold text-slate-800 dark:text-white sm:text-4xl">
                {t("forgot.title", "Forgot Password")}
              </h2>

              <p className="mt-3 text-base text-slate-500 dark:text-slate-300 sm:text-lg">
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

              <div className="mt-8 space-y-5 sm:mt-10 sm:space-y-6">
                {/* <p className="rounded-2xl border border-teal-500/20 bg-teal-500/8 px-4 py-3 text-sm font-semibold leading-6 text-teal-700 dark:text-teal-200">
                  {t(
                    "forgot.card_help",
                    "For security, we will show the same response whether the account is found or not."
                  )}
                </p> */}

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200 sm:text-base">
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
                    className="rounded-2xl bg-white/80 px-5 py-4 text-base text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:ring-teal-200 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:ring-teal-500/25"
                  />
                </div>

                <div>
                  {touched && identifierError ? (
                    <p className="mb-3 text-sm text-rose-600">
                      {t("validation.form_invalid", "Please fix the highlighted fields first.")}
                    </p>
                  ) : null}

                  <Button
                    onClick={handleSendReset}
                    loading={loading}
                    disabled={!canSubmit}
                    className="rounded-2xl border border-teal-600 bg-teal-600 py-4 !font-bold !text-white shadow-[0_16px_32px_rgba(13,148,136,0.24)] transition duration-300 hover:-translate-y-0.5 hover:!bg-teal-700 hover:shadow-[0_20px_40px_rgba(13,148,136,0.3)] disabled:hover:translate-y-0 dark:border-teal-500 dark:bg-teal-500 dark:hover:!bg-teal-400"
                  >
                    {t("forgot.send_reset_link", "Send Reset Link")}
                  </Button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate(backToLoginHref)}
                className="mt-6 w-full rounded-2xl border border-teal-500/70 bg-white/40 px-5 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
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

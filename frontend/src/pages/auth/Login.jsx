import { useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import NoticeBanner from "../../components/ui/NoticeBanner"
import PreferencesDock from "../../components/ui/PreferencesDock"
import truckImage from "../../assets/images/truck.png"
import logoImage from "../../assets/images/logo.jpg"
import { useAuth } from "../../hooks/useAuth"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { getPendingRoute, normalizeRole } from "../../utils/authFlow"
import { validateIdentifier, validatePassword } from "../../utils/authValidation"
import DashboardIcon from "../../components/layout/DashboardIcon"

const ROLE_COPY = {
  driver: {
    title: "Welcome Driver!",
    subtitle: "Please enter your details to login.",
  },
  vendor: {
    title: "Welcome Vendor!",
    subtitle: "Please enter your details to login.",
  },
  procurement: {
    title: "Welcome Procurement Team!",
    subtitle: "Please enter your details to login.",
  },
  procurement_staff: {
    title: "Welcome Procurement Team!",
    subtitle: "Please enter your details to login.",
  },
  admin: {
    title: "Welcome Admin!",
    subtitle: "Please enter your details to login.",
  },
  customer: {
    title: "Welcome Customer!",
    subtitle: "Sign in to track your service registration and pickup status.",
  },
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { setAuthenticatedUser } = useAuth()
  const { t } = usePreferences()

  const roleFromQuery = searchParams.get("role")
  const roleHint = ROLE_COPY[roleFromQuery] ? roleFromQuery : null
  const noticeCode = searchParams.get("notice")
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [noticeDismissed, setNoticeDismissed] = useState(false)
  const [touched, setTouched] = useState({})

  const roleCopy = roleHint
    ? {
        title: t(`login.${roleHint}_title`, ROLE_COPY[roleHint].title),
        subtitle: t(`login.${roleHint}_subtitle`, ROLE_COPY[roleHint].subtitle),
      }
    : {
        title: t("login.default_title", "Welcome Back!"),
        subtitle: t("login.default_subtitle", "Please enter your details to login."),
      }

  function handleBack() {
    if (roleHint === "customer") {
      navigate("/customer", { replace: true })
      return
    }

    navigate("/", { replace: true })
  }

  const systemNotice = useMemo(() => {
    if (noticeCode === "register-success") {
      return t(
        "login.notice_registered",
        "Registration submitted successfully"
      )
    }

    if (noticeCode === "reset-success") {
      return t(
        "login.notice_reset_success",
        "Password updated successfully. Please sign in with your new password."
      )
    }

    return ""
  }, [noticeCode, t])

  const activeNotice = feedback.message || (!noticeDismissed ? systemNotice : "")
  const activeNoticeTone = feedback.message ? feedback.tone : "success"

  const isTransientAuthLockError = (error) => {
    const message = String(error?.message || error || "")
    return message.includes("Lock was stolen by another request")
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  const resolveEmail = async (value) => {
    const trimmedValue = value.trim()

    if (!trimmedValue) {
      throw new Error(t("login.error_identifier_required", "Username or email is required."))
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

    const { data: fallbackData, error: fallbackError } = await supabase
      .from("profiles")
      .select("email")
      .eq("username", trimmedValue)
      .single()

    if (fallbackError || !fallbackData?.email) {
      throw new Error(t("login.error_username_not_found", "Username was not found."))
    }

    return fallbackData.email
  }

  const forgotPasswordHref = roleHint ? `/forgot-password?role=${roleHint}` : "/forgot-password"
  const fieldErrors = {
    identifier: validateIdentifier(identifier, t),
    password: validatePassword(password, t, { enforceStrength: false }),
  }
  const canSubmit = Object.values(fieldErrors).every((error) => !error)
  const visibleError =
    Object.entries(fieldErrors).find(([field, error]) => error && touched[field])?.[1] || ""
  const loginSnapshot = useMemo(() => {
    const identifierMode = identifier.includes("@")
      ? "email"
      : identifier.trim()
        ? "username"
        : "empty"
    const roleLabel = roleHint
      ? roleHint.replace(/_/g, " ")
      : "general"
    const formReady = Boolean(identifier.trim() && password.trim() && canSubmit)
    const nextRecommendedStep = loading
      ? "Tunggu proses autentikasi selesai."
      : formReady
        ? "Klik Login untuk masuk. Sistem akan mengarahkan akun ke pending workspace atau dashboard yang sesuai status approval."
        : identifier.trim()
          ? "Lengkapi password lalu login."
          : "Masukkan username atau email, lalu isi password untuk login."

    return {
      pageTitle: roleHint ? `${roleCopy.title} Login` : "Login",
      visibleActions: [
        "Login",
        "Forgot Password",
        roleHint ? `Role: ${roleLabel}` : "Choose role",
      ],
      summaryCards: [
        { label: "Role hint", value: roleLabel },
        { label: "Identifier mode", value: identifierMode },
        { label: "Form status", value: formReady ? "ready" : "awaiting input" },
        { label: "Notice", value: activeNotice ? activeNoticeTone : "none" },
      ],
      pageState: {
        status: loading
          ? "authenticating"
          : formReady
            ? "ready_to_sign_in"
            : "awaiting_credentials",
      },
      pageData: {
        identifierMode,
        roleHint: roleHint || "general",
        forgotPasswordHref,
        loginNotice: activeNotice || "",
        nextRecommendedStep,
      },
    }
  }, [
    activeNotice,
    activeNoticeTone,
    canSubmit,
    forgotPasswordHref,
    identifier,
    loading,
    password,
    roleCopy.title,
    roleHint,
  ])
  useRegisterPageSnapshot(loginSnapshot)

  const handleLogin = async () => {
    if (!canSubmit) {
      setTouched({ identifier: true, password: true })
      return
    }

    setLoading(true)
    setFeedback({ tone: "", message: "" })
    setNoticeDismissed(true)

    try {
      const email = await resolveEmail(identifier)
      let authResult = null

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (!error) {
          authResult = data
          break
        }

        if (isTransientAuthLockError(error) && attempt < 2) {
          await sleep(250)
          continue
        }

        throw error
      }

      if (!authResult?.user) {
        throw new Error(t("login.error_failed", "Login failed. Please try again."))
      }

      let { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authResult.user.id)
        .maybeSingle()

      if (profileError) throw profileError

      if (!profile && roleHint === "customer") {
        const emailUsername = String(authResult.user.email || email).split("@")[0]
        const { data: createdProfile, error: createProfileError } = await supabase
          .from("profiles")
          .insert([
            {
              id: authResult.user.id,
              username: emailUsername,
              full_name: emailUsername,
              email: authResult.user.email || email,
              phone: null,
              role: "customer",
              requested_role: "customer",
              site: "ecobali",
              status: "approved",
            },
          ])
          .select("*")
          .maybeSingle()

        if (createProfileError) throw createProfileError
        profile = createdProfile
      }

      if (!profile) {
        throw new Error(
          t(
            "login.error_profile_missing",
            "Account profile was not found. Please complete registration again or contact admin."
          )
        )
      }

      const userRole = normalizeRole(profile.role || profile.requested_role)
      const normalizedRoleHint = roleHint === "admin" ? "admin" : normalizeRole(roleHint)

      if (normalizedRoleHint && normalizedRoleHint !== "admin" && userRole !== normalizedRoleHint) {
        throw new Error(
          t("login.error_role_mismatch", "This account is registered as {role}.", {
            role: userRole || t("login.other_role", "another role"),
          })
        )
      }

      if (normalizedRoleHint === "admin" && !["super_admin", "admin_operational"].includes(userRole || "")) {
        throw new Error(t("login.error_not_admin", "This account is not an admin account."))
      }

      setAuthenticatedUser(profile, authResult.session?.access_token)
      navigate(getPendingRoute(profile))
    } catch (err) {
      setFeedback({
        tone: "error",
        message: err.message || t("login.error_failed", "Login failed. Please try again."),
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

      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-white/80 bg-white/84 shadow-[0_24px_80px_rgba(42,124,136,0.14)] backdrop-blur transition-colors duration-500 dark:border-white/10 dark:bg-slate-900/62 dark:shadow-[0_28px_90px_rgba(0,0,0,0.38)]">
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-teal-100/70 dark:bg-teal-500/10" />
        <div className="pointer-events-none absolute left-10 top-72 grid grid-cols-5 gap-3 opacity-45 dark:opacity-30">
          {Array.from({ length: 20 }).map((_, index) => (
            <span key={index} className="h-1.5 w-1.5 rounded-full bg-teal-300" />
          ))}
        </div>
        <button
                type="button"
                onClick={handleBack}
                className="fixed left-5 top-5 z-30 inline-flex min-h-11 items-center gap-2 rounded-2xl border-teal-400/55 bg-slate-950/82 px-4 py-2 text-sm font-semibold text-teal-100 shadow-none transition hover:border-teal-300 hover:bg-teal-400/10"
                aria-label="Back"
              >
                <DashboardIcon name="arrowLeft" className="h-4 w-4" />
                <span>Back</span>
              </button>

        <div className="relative grid md:min-h-[700px] md:grid-cols-[1.08fr_0.92fr]">
          <div className="flex flex-col justify-center px-5 pb-8 pt-4 sm:px-8 sm:pb-10 md:px-14">
            <div className="text-center">
              <h1 className="max-w-full whitespace-nowrap text-[clamp(1.05rem,2.85vw,2.85rem)] font-extrabold leading-none text-teal-600 drop-shadow-sm dark:text-teal-300">
                Logistics Management System
              </h1>
            </div>

            <div className="mx-auto mt-5 h-1 w-28 rounded-full bg-gradient-to-r from-transparent via-teal-400 to-transparent opacity-80" />

            <div className="relative mx-auto mt-8 flex w-full max-w-[600px] flex-col items-center gap-8">
              <div className="absolute inset-x-8 bottom-10 h-24 rounded-full bg-teal-300/18 blur-3xl dark:bg-teal-300/14" />
              <img
                src={logoImage}
                alt="Waste4Change"
                className="relative z-10 w-28 object-contain drop-shadow-[0_18px_28px_rgba(45,212,191,0.2)] transition duration-500 dark:brightness-110 dark:saturate-110 sm:w-36"
              />

              <img
                src={truckImage}
                alt="Logistics Illustration"
                className="relative z-10 w-full max-w-[500px] object-contain mix-blend-multiply transition duration-500 dark:brightness-[1.28] dark:contrast-[1.08] dark:mix-blend-multiply dark:saturate-[1.25]"
              />
            </div>
          </div>

          <div className="flex items-center justify-center px-5 pb-10 pt-4 sm:px-8 sm:pb-12 md:px-12">
            <div className="w-full max-w-md animate-[fadeSlideUp_0.75s_0.12s_ease-out_both] rounded-[28px] border border-white/80 bg-white/88 p-6 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-500 dark:border-white/10 dark:bg-slate-950/28 dark:shadow-[0_22px_70px_rgba(0,0,0,0.24)] sm:p-8">
              <h2 className="text-2xl font-bold text-slate-800 dark:text-white sm:text-3xl">
                {roleCopy.title}
              </h2>

              <p className="mt-2 text-base text-slate-500 dark:text-slate-300 sm:text-lg">
                {roleCopy.subtitle}
              </p>

              <NoticeBanner
                message={activeNotice}
                tone={activeNoticeTone}
                onClose={() => {
                  setFeedback({ tone: "", message: "" })
                  setNoticeDismissed(true)
                }}
                className="mt-6"
              />

              <div className="mt-8 space-y-5 sm:mt-10 sm:space-y-6">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200 sm:text-base">
                    {t("common.username_or_email", "Username or Email")}
                  </label>

                  <Input
                    placeholder={t(
                      "login.identifier_placeholder",
                      "Enter your username or email"
                    )}
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value)
                      setTouched((current) => ({ ...current, identifier: true }))
                    }}
                    onBlur={() =>
                      setTouched((current) => ({ ...current, identifier: true }))
                    }
                    autoComplete="username"
                    error={touched.identifier ? fieldErrors.identifier : ""}
                    className="rounded-2xl bg-white/80 px-5 py-4 text-base text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:ring-teal-200 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:ring-teal-500/25"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200 sm:text-base">
                    {t("common.password", "Password")}
                  </label>

                  <Input
                    type="password"
                    placeholder={t("login.password_placeholder", "Enter your password")}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setTouched((current) => ({ ...current, password: true }))
                    }}
                    onBlur={() =>
                      setTouched((current) => ({ ...current, password: true }))
                    }
                    autoComplete="current-password"
                    canTogglePassword
                    toggleButtonClassName="text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-200"
                    toggleLabels={{
                      show: t("auth.show_password", "Show password"),
                      hide: t("auth.hide_password", "Hide password"),
                    }}
                    error={touched.password ? fieldErrors.password : ""}
                    className="rounded-2xl bg-white/80 px-5 py-4 text-base text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:ring-teal-200 dark:bg-slate-900/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:ring-teal-500/25"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate(forgotPasswordHref)}
                    className="text-sm font-semibold text-teal-700 transition hover:text-teal-800 hover:underline dark:text-teal-300 dark:hover:text-teal-200 sm:text-base"
                  >
                    {t("login.forgot_password", "Forgot Password?")}
                  </button>
                </div>

                {visibleError ? (
                  <p className="text-sm text-rose-600">
                    {t("validation.form_invalid", "Please fix the highlighted fields first.")}
                  </p>
                ) : null}

                <Button
                  onClick={handleLogin}
                  loading={loading}
                  disabled={!canSubmit}
                  className="rounded-2xl border border-teal-600 bg-teal-600 py-4 !font-bold !text-white shadow-[0_16px_32px_rgba(13,148,136,0.24)] transition duration-300 hover:-translate-y-0.5 hover:!bg-teal-700 hover:shadow-[0_20px_40px_rgba(13,148,136,0.3)] disabled:hover:translate-y-0 dark:border-teal-500 dark:bg-teal-500 dark:hover:!bg-teal-400"
                >
                  {t("common.login", "Login")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import Button from "../../components/ui/Button"
import Input from "../../components/ui/Input"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { usePreferences } from "../../hooks/usePreferences"
import { supabase } from "../../lib/supabase"
import {
  sanitizeFullName,
  sanitizePhoneNumber,
  validateEmail,
  validateFullName,
  validatePassword,
  validatePasswordConfirmation,
  validatePhoneNumber,
  validateRequired,
} from "../../utils/authValidation"

export default function CustomerRegister() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [form, setForm] = useState({
    username: "",
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    // consent: false,
  })
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [touched, setTouched] = useState({})

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]:
        field === "phone"
          ? sanitizePhoneNumber(value)
          : field === "fullName"
            ? sanitizeFullName(value)
            : value,
    }))
    setTouched((current) => ({ ...current, [field]: true }))
  }

  const errors = useMemo(() => ({
    username: validateRequired(form.username, t("customer.register.username_required", "Username is required.")),
    fullName: validateFullName(form.fullName, t, {
      requiredMessage: t("customer.register.full_name_required", "Full name is required."),
    }),
    email: validateEmail(form.email, t),
    phone: validatePhoneNumber(form.phone, t),
    password: validatePassword(form.password, t),
    confirmPassword: validatePasswordConfirmation(form.password, form.confirmPassword, t),
    // consent: form.consent ? "" : "Please agree to receive service updates before creating an account.",
  }), [form, t])

  const isValid = Object.values(errors).every((error) => !error)
  const visibleError = Object.entries(errors).find(([field, error]) => error && touched[field])?.[1] || ""

  async function handleRegister(event) {
    event.preventDefault()
    if (!isValid) {
      setTouched({
        username: true,
        fullName: true,
        email: true,
        phone: true,
        password: true,
        confirmPassword: true,
        consent: true,
      })
      return
    }

    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
      })

      if (error) throw error
      if (!data.user?.id) throw new Error(t("customer.register.account_create_failed", "Customer account could not be created."))

      const { error: profileError } = await supabase.from("profiles").insert([
        {
          id: data.user.id,
          username: form.username.trim(),
          full_name: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone,
          role: "customer",
          requested_role: "customer",
          site: "ecobali",
          status: "approved",
        },
      ])

      if (profileError) throw profileError

      if (data.session) {
        await supabase.auth.signOut({ scope: "local" })
      }

      navigate("/login?role=customer&notice=register-success", { replace: true })
    } catch (error) {
      setFeedback({ tone: "error", message: error.message || t("customer.register.register_failed", "Customer registration failed.") })
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#eef8f9] px-4 py-8 text-slate-900 dark:bg-[#071321] dark:text-white">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center justify-center">
        <form onSubmit={handleRegister} className="w-full max-w-2xl rounded-2xl border border-white/80 bg-white p-6 shadow-[0_24px_70px_rgba(42,124,136,0.16)] dark:border-white/10 dark:bg-slate-900/75 sm:p-8">
          {/* <Link to="/" className="mb-6 inline-flex items-center gap-3 text-sm font-bold text-teal-700 dark:text-teal-300">
            <img src={logoImage} alt="Waste4Change" className="h-10 w-10 rounded-full object-cover" />
            Waste Collection Service
          </Link> */}

          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t("customer.register.title", "Create Customer Account")}</h1>
          {/* <p className="mt-2 text-sm text-slate-500 dark:text-slate-300">
            Register once, then submit your pickup address, choose a collection package, and track activation from your dashboard.
          </p> */}

          <NoticeBanner
            message={feedback.message || visibleError}
            tone={feedback.tone || "error"}
            onClose={() => setFeedback({ tone: "", message: "" })}
            className="mt-5"
          />

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Input
              placeholder={t("customer.register.username", "Username")}
              value={form.username}
              onChange={(event) => updateField("username", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, username: true }))}
              autoComplete="username"
              error={touched.username ? errors.username : ""}
            />
            <Input
              placeholder={t("customer.register.full_name", "Full name")}
              value={form.fullName}
              onChange={(event) => updateField("fullName", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, fullName: true }))}
              autoComplete="name"
              error={touched.fullName ? errors.fullName : ""}
            />
            <Input
              type="email"
              placeholder={t("customer.register.email", "Email")}
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, email: true }))}
              autoComplete="email"
              // hint="We use this email for login and service activation updates."
              error={touched.email ? errors.email : ""}
            />
            <Input
              placeholder={t("customer.register.phone", "WhatsApp phone number, e.g. 08123456789")}
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, phone: true }))}
              inputMode="numeric"
              maxLength={15}
              autoComplete="tel"
              error={touched.phone ? errors.phone : ""}
            />
            <Input
              type="password"
              placeholder={t("customer.register.password", "Password")}
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, password: true }))}
              autoComplete="new-password"
              canTogglePassword
              // hint="Use at least 8 characters with uppercase, lowercase, and a number."
              error={touched.password ? errors.password : ""}
            />
            <Input
              type="password"
              placeholder={t("customer.register.confirm_password", "Confirm password")}
              value={form.confirmPassword}
              onChange={(event) => updateField("confirmPassword", event.target.value)}
              onBlur={() => setTouched((current) => ({ ...current, confirmPassword: true }))}
              autoComplete="new-password"
              canTogglePassword
              error={touched.confirmPassword ? errors.confirmPassword : ""}
            />
          </div>

          {/* <label className="mt-5 flex items-start gap-3 rounded-xl border border-teal-500/25 bg-teal-500/5 p-4 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(event) => updateField("consent", event.target.checked)}
              className="mt-1 h-4 w-4 rounded border-teal-500 text-teal-600 focus:ring-teal-500"
            />
            <span>
              I agree to receive account, payment, and pickup service updates through WhatsApp or email.
            </span>
          </label> */}
          {/* <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            After this account is created, you can complete your pickup address and service package from the customer dashboard.
          </p> */}

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Link to="/login?role=customer" className="text-sm font-semibold text-teal-700 dark:text-teal-300">
              {t("customer.register.have_account", "Already have an account? Login")}
            </Link>
            <Button type="submit" loading={loading} disabled={!isValid}>
              {t("customer.register.submit", "Create Account")}
            </Button>
          </div>
        </form>
      </div>
    </main>
  )
}

import { useEffect } from "react"
import { useNavigate } from "react-router-dom"
import truckImage from "../../assets/images/truck.png"
import logoImage from "../../assets/images/logo.jpg"
import PageLoader from "../../components/ui/PageLoader"
import { useAuth } from "../../hooks/useAuth"
import { usePreferences } from "../../hooks/usePreferences"
import PreferencesDock from "../../components/ui/PreferencesDock"
import { getEffectiveRole } from "../../utils/authFlow"

export default function LandingPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { t } = usePreferences()
  const title = t("landing.title", "Logistics Management System")

  useEffect(() => {
    if (!loading && user && getEffectiveRole(user) === "customer") {
      navigate("/customer/dashboard", { replace: true })
    }
  }, [loading, navigate, user])

  if (!loading && user && getEffectiveRole(user) === "customer") {
    return <PageLoader message={t("loader.redirecting", "Redirecting...")} />
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#eef8f9] px-4 py-8 text-slate-900 transition-colors duration-500 dark:bg-[#071321] dark:text-white sm:px-6 md:flex md:items-center md:justify-center">
      <PreferencesDock />

      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-teal-200/40 blur-3xl dark:bg-teal-500/10" />
      <div className="pointer-events-none absolute -bottom-20 right-0 h-72 w-72 rounded-full bg-sky-200/30 blur-3xl dark:bg-cyan-400/10" />

      <div className="relative grid w-full max-w-7xl items-center gap-8 overflow-hidden rounded-[2rem] border border-white/80 bg-white/82 p-5 shadow-[0_28px_90px_rgba(42,124,136,0.16)] backdrop-blur transition-colors duration-500 dark:border-white/10 dark:bg-slate-900/62 dark:shadow-[0_28px_90px_rgba(0,0,0,0.38)] sm:p-8 md:min-h-[720px] md:grid-cols-[1.08fr_0.92fr] md:p-12">
        <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-teal-100/70 dark:bg-teal-500/10" />
        <div className="pointer-events-none absolute left-10 top-64 grid grid-cols-5 gap-3 opacity-50 dark:opacity-35">
          {Array.from({ length: 20 }).map((_, index) => (
            <span key={index} className="h-1.5 w-1.5 rounded-full bg-teal-300" />
          ))}
        </div>

        <div className="relative flex min-h-[560px] flex-col items-center justify-center text-center">
          <h1 className="max-w-full whitespace-nowrap text-[clamp(1.15rem,3.45vw,3.35rem)] font-extrabold leading-none text-teal-600 drop-shadow-sm dark:text-teal-300">
            {title}
          </h1>

          <div className="mt-5 h-1 w-32 rounded-full bg-gradient-to-r from-transparent via-teal-400 to-transparent opacity-80" />

          <div className="relative mt-8 flex w-full max-w-[680px] flex-col items-center justify-center gap-8">
            <div className="absolute inset-x-10 bottom-10 h-28 rounded-full bg-teal-300/18 blur-3xl dark:bg-teal-300/14" />
            <div className="absolute left-1/2 top-2 h-24 w-64 -translate-x-1/2 rounded-full border border-teal-300/25 bg-teal-300/8 blur-sm" />
            <div className="absolute right-12 top-20 h-2 w-2 rounded-full bg-teal-300/70" />
            <div className="absolute right-20 top-32 h-1.5 w-1.5 rounded-full bg-cyan-200/70" />

            <img
              src={logoImage}
              alt="Waste4Change"
              className="relative z-10 w-32 object-contain drop-shadow-[0_18px_28px_rgba(45,212,191,0.2)] transition duration-500 dark:brightness-110 dark:saturate-110 sm:w-40"
            />

            <img
              src={truckImage}
              alt="truck"
              className="relative z-10 w-full max-w-[560px] object-contain mix-blend-multiply transition duration-500 dark:brightness-[1.28] dark:contrast-[1.08] dark:mix-blend-multiply dark:saturate-[1.25]"
            />
          </div>
        </div>

        <div className="relative flex items-center justify-center">
          <div className="w-full max-w-[560px] animate-[fadeSlideUp_0.75s_0.12s_ease-out_both] rounded-[28px] border border-white/80 bg-white/88 p-6 shadow-[0_22px_70px_rgba(15,23,42,0.08)] backdrop-blur transition-colors duration-500 dark:border-white/10 dark:bg-slate-950/28 dark:shadow-[0_22px_70px_rgba(0,0,0,0.24)] sm:p-9 lg:p-12">
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white sm:text-3xl">
              {t("landing.welcome", "Hi, Welcome!")}
            </h2>

            <p className="mt-3 text-base text-slate-500 dark:text-slate-300 sm:text-lg">
              {t(
                "landing.subtitle",
                "Select role to start using Logistic Management System."
              )}
            </p>

            <button
              onClick={() => navigate("/login")}
              className="mt-8 w-full rounded-2xl bg-teal-600 px-5 py-4 text-base font-bold text-white shadow-[0_16px_32px_rgba(13,148,136,0.24)] transition duration-300 hover:-translate-y-0.5 hover:bg-teal-700 hover:shadow-[0_20px_40px_rgba(13,148,136,0.3)] focus:outline-none focus:ring-4 focus:ring-teal-200 dark:bg-teal-500 dark:hover:bg-teal-400 dark:focus:ring-teal-500/25 sm:text-lg"
            >
              {t("common.login", "Login")}
            </button>

            <div className="my-8 flex items-center gap-4 text-center text-sm text-slate-400 dark:text-slate-400 sm:text-base">
              <span className="h-px flex-1 bg-slate-200 dark:bg-white/14" />
              <span>{t("landing.register_as", "or register as")}</span>
              <span className="h-px flex-1 bg-slate-200 dark:bg-white/14" />
            </div>

            <div className="space-y-3">
              <button
                onClick={() => navigate("/register/driver")}
                className="w-full rounded-2xl border border-teal-500 bg-white/40 px-4 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Driver
              </button>

              <button
                onClick={() => navigate("/register/vendor")}
                className="w-full rounded-2xl border border-teal-500 bg-white/40 px-4 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Vendor
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

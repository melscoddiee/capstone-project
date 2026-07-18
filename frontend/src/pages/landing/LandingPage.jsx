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
    <div className="relative min-h-screen overflow-hidden bg-[#eef8f9] px-4 py-6 text-slate-900 transition-colors duration-500 dark:bg-[#071321] dark:text-white sm:py-8 md:px-8">
      <PreferencesDock />

      <div className="pointer-events-none absolute -left-16 -top-20 h-60 w-60 rounded-full bg-teal-200/40 blur-3xl dark:bg-teal-500/10" />
      <div className="pointer-events-none absolute -bottom-20 right-0 h-72 w-72 rounded-full bg-cyan-200/30 blur-3xl dark:bg-cyan-400/10" />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[92rem] items-center justify-center sm:min-h-[calc(100vh-4rem)]">
        <div className="relative grid w-full min-w-0 items-center gap-8 py-14 sm:py-16 md:min-h-[660px] md:grid-cols-[minmax(0,1.12fr)_minmax(22rem,0.88fr)] md:gap-8 lg:gap-12 xl:gap-16">
          <div className="relative flex min-w-0 flex-col justify-center px-2 text-center sm:px-6 md:px-4 lg:px-8">
            <div className="pointer-events-none absolute left-3 bottom-36 hidden grid-cols-5 gap-3 opacity-50 dark:opacity-35 md:grid">
              {Array.from({ length: 20 }).map((_, index) => (
                <span key={index} className="h-1.5 w-1.5 rounded-full bg-teal-300" />
              ))}
            </div>

            {/* No whitespace-nowrap here: forcing one line from xl up made the
                title overrun its grid column and collide with the right-hand
                panel between roughly 1280px and 1430px. Left to wrap on its
                own it still sits on one line wherever it fits. */}
            <h1 className="mx-auto max-w-[15rem] text-[clamp(2rem,8vw,3.9rem)] font-extrabold leading-[0.98] text-teal-600 drop-shadow-sm dark:text-teal-300 sm:max-w-none md:text-[clamp(2.25rem,3.55vw,3.35rem)] xl:text-[clamp(3rem,3.45vw,3.85rem)]">
              {title}
            </h1>

            <div className="mx-auto mt-5 h-1 w-28 rounded-full bg-gradient-to-r from-transparent via-teal-400 to-transparent opacity-80" />

            <div className="relative mx-auto mt-7 flex w-full max-w-[560px] flex-col items-center gap-6 sm:mt-8 sm:gap-8">
              <div className="absolute inset-x-8 bottom-8 h-28 rounded-full bg-teal-300/18 blur-3xl dark:bg-teal-300/16" />
              <div className="absolute right-12 top-20 h-2 w-2 rounded-full bg-teal-300/70" />
              <div className="absolute right-20 top-32 h-1.5 w-1.5 rounded-full bg-cyan-200/70" />

              <img
                src={logoImage}
                alt="Waste4Change"
                className="relative z-10 w-28 object-contain drop-shadow-[0_18px_28px_rgba(45,212,191,0.2)] transition duration-500 dark:brightness-110 dark:saturate-110 sm:w-36"
              />

              <img
                src={truckImage}
                alt="truck"
                className="relative z-10 w-full max-w-[460px] object-contain mix-blend-multiply transition duration-500 dark:mix-blend-normal dark:brightness-[1.48] dark:contrast-[1.12] dark:saturate-[1.35] sm:max-w-[540px]"
              />
            </div>
          </div>

          <div className="relative flex min-w-0 items-center justify-center px-2 sm:px-6 md:px-4 lg:px-8">
            <div className="w-full max-w-md animate-[fadeSlideUp_0.75s_0.12s_ease-out_both]">
            <h2 className="text-3xl font-bold text-slate-800 dark:text-white sm:text-4xl">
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
                className="w-full rounded-2xl border border-teal-500/70 bg-white/40 px-4 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Driver
              </button>

              <button
                onClick={() => navigate("/register/vendor")}
                className="w-full rounded-2xl border border-teal-500/70 bg-white/40 px-4 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Vendor
              </button>

              {/* Sends people to the customer landing rather than straight to
                  the form: that page carries both the customer login and the
                  waste-collection registration. Without this entry point a new
                  customer landing on the root had no way to reach it. */}
              <button
                onClick={() => navigate("/customer")}
                className="w-full rounded-2xl border border-teal-500/70 bg-white/40 px-4 py-3.5 text-base font-semibold text-teal-700 transition duration-300 hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-[0_14px_30px_rgba(13,148,136,0.12)] dark:bg-transparent dark:text-teal-300 dark:hover:bg-teal-500/10"
              >
                Customer
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}

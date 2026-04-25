import { useNavigate } from "react-router-dom"
import truckImage from "../../assets/images/truck.jpg"
import { usePreferences } from "../../hooks/usePreferences"
import PreferencesDock from "../../components/ui/PreferencesDock"

export default function LandingPage() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const title = t("landing.title", "Logistics Management System")
  const titleWords = title.split(" ")

  return (
    <div className="min-h-screen bg-white px-4 py-8 sm:px-6 md:flex md:items-center md:justify-center">
      <PreferencesDock />

      <div className="grid w-full max-w-6xl gap-10 items-center md:grid-cols-2">

        {/* LEFT */}
        <div className="flex flex-col items-center text-center">
          <h1 className="mb-6 text-3xl font-semibold text-teal-600 sm:text-4xl md:text-5xl">
            {titleWords.slice(0, Math.ceil(titleWords.length / 2)).join(" ")} <br />
            {titleWords.slice(Math.ceil(titleWords.length / 2)).join(" ")}
          </h1>

          <img
            src={truckImage}
            alt="truck"
            className="mt-4 w-full max-w-[420px] rounded-3xl object-cover sm:max-w-[480px]"
          />
        </div>

        {/* RIGHT */}
        <div className="flex flex-col justify-center md:px-4">
          <h2 className="text-xl font-semibold text-gray-700 sm:text-2xl md:text-3xl">
            {t("landing.welcome", "Hi, Welcome!")}
          </h2>

          <p className="mb-6 text-base text-gray-500 sm:text-lg">
            {t(
              "landing.subtitle",
              "Select role to start using Logistic Management System."
            )}
          </p>

          {/* LOGIN */}
          <button
            onClick={() => navigate("/login")}
            className="mb-4 rounded-xl bg-teal-600 px-4 py-3 text-base font-semibold text-white transition hover:bg-teal-700"
          >
            {t("common.login", "Login")}
          </button>

          <div className="mb-4 text-center text-sm text-gray-400 sm:text-base">
            {t("landing.register_as", "or register as")}
          </div>

          {/* REGISTER BUTTONS */}
          <button
            onClick={() => navigate("/register/driver")}
            className="mb-2 rounded-xl border border-teal-600 px-4 py-3 text-base font-medium text-teal-600 transition hover:bg-teal-50"
          >
            Driver
          </button>

          <button
            onClick={() => navigate("/register/vendor")}
            className="mb-2 rounded-xl border border-teal-600 px-4 py-3 text-base font-medium text-teal-600 transition hover:bg-teal-50"
          >
            Vendor
          </button>

          <button
            onClick={() => navigate("/register/procurement")}
            className="rounded-xl border border-teal-600 px-4 py-3 text-base font-medium text-teal-600 transition hover:bg-teal-50"
          >
            Procurement Staff
          </button>
        </div>

      </div>
    </div>
  )
}

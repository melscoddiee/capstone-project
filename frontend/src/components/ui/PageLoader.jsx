import { usePreferences } from "../../hooks/usePreferences"

export default function PageLoader({ message = "Loading..." }) {
  const { t } = usePreferences()

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-6">
      <div className="bg-white px-6 py-5 rounded-2xl shadow text-center">
        <p className="text-teal-700 font-semibold">
          {message === "Loading..." ? t("common.loading", "Loading...") : message}
        </p>
      </div>
    </div>
  )
}

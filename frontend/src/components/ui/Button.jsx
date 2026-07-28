import { usePreferences } from "../../hooks/usePreferences"

export default function Button({
  children,
  onClick,
  loading,
  type = "button",
  className = "",
  disabled = false,
}) {
  const { t } = usePreferences()

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={loading || disabled}
      className={`inline-flex w-full items-center justify-center rounded-xl py-3 text-center leading-tight text-white transition ${
        loading || disabled
          ? "bg-gray-400 cursor-not-allowed"
          : "bg-teal-600 hover:bg-teal-700"
      } ${className}`}
      >
      {loading ? t("common.processing", "Processing...") : children}
    </button>
  )
}

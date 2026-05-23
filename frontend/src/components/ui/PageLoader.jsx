import { usePreferences } from "../../hooks/usePreferences"

export default function PageLoader({ message = "Loading..." }) {
  const { t } = usePreferences()
  const label = message === "Loading..." ? t("common.loading", "Loading...") : message

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-6">
      <div className="w-full max-w-sm rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-teal-200 border-t-teal-700" />
        </div>
        <p className="mt-4 text-center text-sm font-semibold text-slate-800">{label}</p>
        <div className="mt-5 space-y-2">
          <div className="h-3 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    </div>
  )
}

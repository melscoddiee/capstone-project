import { useLocation, useNavigate } from "react-router-dom"
import { usePreferences } from "../../hooks/usePreferences"

export default function PortalLayout({
  brand = "Waste4Change",
  accountLabel = "Operations Account",
  menu = [],
  children,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = usePreferences()

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
        <aside className="w-full border-b border-slate-200 bg-white px-5 py-6 shadow-sm lg:min-h-screen lg:w-72 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-2xl font-bold text-white shadow-lg shadow-teal-100">
              w
            </div>
            <div>
              <p className="text-3xl font-semibold leading-none text-lime-600">
                waste4
              </p>
              <p className="mt-1 text-3xl font-semibold leading-none text-lime-600">
                change
              </p>
            </div>
          </div>

          <div className="mt-8 flex gap-3 overflow-x-auto pb-2 lg:hidden">
            {menu.map((item) => {
              const active = item.path && location.pathname === item.path
              const label = item.labelKey
                ? t(item.labelKey, item.label || item.fallback || item.labelKey)
                : item.label

              return (
                <button
                  key={item.labelKey || item.label}
                  type="button"
                  disabled={!item.path}
                  onClick={() => item.path && navigate(item.path)}
                  className={`whitespace-nowrap rounded-2xl px-4 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-teal-600 text-white"
                      : item.path
                      ? "bg-teal-50 text-teal-700"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          <div className="mt-10 hidden space-y-2 lg:block">
            {menu.map((item) => {
              const active = item.path && location.pathname === item.path
              const label = item.labelKey
                ? t(item.labelKey, item.label || item.fallback || item.labelKey)
                : item.label

              return (
                <button
                  key={item.labelKey || item.label}
                  type="button"
                  disabled={!item.path}
                  onClick={() => item.path && navigate(item.path)}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-[15px] font-medium transition ${
                    active
                      ? "bg-teal-600 text-white shadow-lg shadow-teal-100"
                      : item.path
                      ? "text-slate-600 hover:bg-slate-50"
                      : "cursor-not-allowed text-slate-400"
                  }`}
                >
                  <span>{label}</span>
                  {!item.path && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                    }`}>
                      {t("common.soon", "Soon")}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="border-b border-slate-200 bg-white px-5 py-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="hidden h-12 w-full max-w-xs items-center rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-400 md:flex">
                {t("common.search_portal", "Search portal")}
              </div>

              <div className="flex items-center justify-between gap-4 sm:ml-auto">
                <div className="text-right">
                  <p className="text-xl font-semibold text-slate-900">{brand}</p>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {accountLabel}
                  </p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700">
                  {brand.slice(0, 2).toUpperCase()}
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  )
}

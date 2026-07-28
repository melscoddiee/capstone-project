import { usePreferences } from "../../hooks/usePreferences"

export default function DataLoadingShowcase({ title, columnsLength, message }) {
  const { t } = usePreferences()
  const skeletonColumnCount = Math.max(columnsLength, 6)

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="h-3 w-3 animate-pulse rounded-full bg-teal-500" />
            <p className="text-sm font-medium text-slate-600">
              {message || t("admin.loading_title", "Loading {title}...", { title })}
            </p>
          </div>
        </div>

        <div className="p-5">
          <div className="grid gap-3">
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                className="grid animate-pulse gap-3 rounded-2xl border border-slate-100 px-4 py-4"
                style={{ gridTemplateColumns: `repeat(${skeletonColumnCount}, minmax(120px, 1fr))` }}
              >
                {Array.from({ length: skeletonColumnCount }).map((__, cellIndex) => (
                  <div key={cellIndex} className="h-4 rounded bg-slate-100" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

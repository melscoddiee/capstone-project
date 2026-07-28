export function ColumnVisibilityMenu({ columns, visibleKeys, onChange, t }) {
  const visibleSet = new Set(visibleKeys)

  return (
    <details className="relative">
      <summary className="flex h-11 cursor-pointer list-none items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700">
        {t("report.columns", "Columns")} ({visibleKeys.length}/{columns.length})
      </summary>
      <div className="absolute right-0 z-30 mt-2 max-h-80 min-w-[240px] overflow-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
        <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
          {t("report.choose_columns", "Choose visible columns")}
        </p>
        {columns.map((column) => {
          const checked = visibleSet.has(column.key)
          return (
            <label key={column.key} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={checked}
                disabled={checked && visibleKeys.length === 1}
                onChange={() => {
                  const nextKeys = checked
                    ? visibleKeys.filter((key) => key !== column.key)
                    : [...visibleKeys, column.key]
                  onChange(nextKeys)
                }}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>{column.label}</span>
            </label>
          )
        })}
        <button
          type="button"
          onClick={() => onChange(columns.map((column) => column.key))}
          className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          {t("report.show_all_columns", "Show all columns")}
        </button>
      </div>
    </details>
  )
}

import { useCallback, useEffect, useMemo, useState } from "react"
import AdminLayout from "../layout/AdminLayout"
import Button from "../ui/Button"
import ErrorAlert from "../ui/ErrorAlert"
import Input from "../ui/Input"
import Select from "../ui/Select"
import { usePreferences } from "../../hooks/usePreferences"
import DataLoadingShowcase from "./DataLoadingShowcase"

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M9 3.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm4.03 7.47 3.5 3.5a.75.75 0 0 1-1.06 1.06l-3.5-3.5a.75.75 0 0 1 1.06-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-teal-700">{value}</p>
    </div>
  )
}

function StatCardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <div className="h-4 w-24 rounded bg-slate-100" />
      <div className="mt-3 h-9 w-20 rounded bg-slate-200" />
    </div>
  )
}

function StatusBadge({ value }) {
  const activeValues = [true, "true", "active", "available"]
  const active = activeValues.includes(value)

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
      }`}
    >
      {String(value)}
    </span>
  )
}

function normalizeDateInput(value) {
  if (!value) return ""
  return String(value).slice(0, 10)
}

function buildInitialFormState(fields, row = null) {
  return fields.reduce((acc, field) => {
    const rawValue = row?.[field.name]

    if (field.type === "checkbox") {
      acc[field.name] = Boolean(rawValue ?? field.defaultValue ?? false)
      return acc
    }

    if (field.type === "date") {
      acc[field.name] = normalizeDateInput(rawValue ?? field.defaultValue ?? "")
      return acc
    }

    const value = rawValue ?? field.defaultValue ?? ""
    acc[field.name] = field.sanitize ? field.sanitize(value) : value
    return acc
  }, {})
}

function FormModal({
  open,
  mode,
  title,
  description,
  fields,
  form,
  contextData,
  loading,
  error,
  onChange,
  onClose,
  onSubmit,
}) {
  const { t } = usePreferences()
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
      <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="border-b border-slate-100 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
              {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-3 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="max-h-[calc(90vh-140px)] overflow-auto px-6 py-6">
          <div className="grid gap-4 md:grid-cols-2">
            {fields.map((field) => {
              if (mode === "create" && field.showInCreate === false) return null
              if (mode === "edit" && field.showInEdit === false) return null

              const value = form[field.name]
              const options = field.optionsKey ? contextData[field.optionsKey] || [] : field.options || []
              const readOnly = Boolean(field.readOnly || (mode === "create" && field.readOnlyOnCreate))

              return (
                <div
                  key={field.name}
                  className={field.fullWidth ? "md:col-span-2" : ""}
                >
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    {field.label}
                  </label>

                  {field.type === "select" ? (
                    <Select
                      value={value}
                      onChange={(event) => onChange(field.name, event.target.value)}
                      disabled={readOnly}
                      className="rounded-xl border-gray-200 text-sm"
                    >
                      <option value="">
                        {field.placeholder || t("admin.select_field", "Select {field}", { field: field.label })}
                      </option>
                      {options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      value={value}
                      onChange={(event) => onChange(field.name, event.target.value)}
                      readOnly={readOnly}
                      rows={4}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                    />
                  ) : field.type === "checkbox" ? (
                    <label className="flex items-center gap-3 rounded-xl border border-gray-200 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={Boolean(value)}
                        onChange={(event) => onChange(field.name, event.target.checked)}
                        disabled={readOnly}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span className="text-sm text-slate-700">{field.checkboxLabel || field.label}</span>
                    </label>
                  ) : (
                    <Input
                      type={field.type || "text"}
                      placeholder={field.placeholder}
                      value={value}
                      readOnly={readOnly}
                      onChange={(event) => onChange(field.name, event.target.value)}
                      className="rounded-xl border-gray-200 text-sm"
                    />
                  )}

                  {field.helpText && (
                    <p className="mt-2 text-xs text-slate-500">{field.helpText}</p>
                  )}
                </div>
              )
            })}
          </div>

          {error && (
            <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            {t("admin.cancel", "Cancel")}
          </button>
          <div className="w-40">
            <Button onClick={onSubmit} loading={loading}>
              {mode === "create"
                ? t("admin.create", "Create")
                : t("admin.save_changes", "Save Changes")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  loading,
  onClose,
  onConfirm,
}) {
  const { t } = usePreferences()
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            {t("admin.cancel", "Cancel")}
          </button>
          <div className="w-40">
            <Button onClick={onConfirm} loading={loading}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ResourceDataPage({
  title,
  description,
  fetcher,
  // Describes what the field matches on. Too long to sit in the input without
  // being clipped, so it is exposed as the accessible name and hover tooltip
  // while the visible placeholder stays a single word.
  searchLabel = "Search data",
  columns = [],
  stats = [],
  rowKey = "id",
  createLabel = "Add New",
  createAction,
  updateAction,
  toggleActiveAction,
  canCreate = true,
  canEdit = true,
  showSearch = true,
  showRowCount = true,
  formFields = [],
  loadContext,
  formDescription,
  beforeSubmit,
  afterSubmit,
  activeResolver,
  loadingMessage,
  toolbarExtra,
  filters = [],
}) {
  const { t } = usePreferences()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [contextData, setContextData] = useState({})
  const [modalOpen, setModalOpen] = useState(false)
  const [mode, setMode] = useState("create")
  const [editingRow, setEditingRow] = useState(null)
  const [form, setForm] = useState({})
  const [submitError, setSubmitError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [actionLoadingId, setActionLoadingId] = useState("")
  const [confirmState, setConfirmState] = useState({
    open: false,
    row: null,
  })
  const [filterValues, setFilterValues] = useState(() =>
    filters.reduce((values, filter) => {
      values[filter.name] = filter.defaultValue ?? ""
      return values
    }, {})
  )

  const loadData = useCallback(async () => {
    setLoading(true)
    setError("")

    try {
      const [rowsResult, contextResult] = await Promise.all([
        fetcher(),
        loadContext ? loadContext() : Promise.resolve({}),
      ])

      setRows(rowsResult)
      setContextData(contextResult || {})
    } catch (err) {
      setRows([])
      setError(err.message || t("admin.failed_load_data", "Failed to load data"))
    } finally {
      setLoading(false)
    }
  }, [fetcher, loadContext, t])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredRows = useMemo(() => {
    const keyword = search.toLowerCase()
    return rows.filter((row) => {
      const matchesSearch = !search.trim() || columns.some((column) => {
        const rawValue =
          typeof column.accessor === "function"
            ? column.accessor(row)
            : row[column.accessor]

        return String(rawValue ?? "")
          .toLowerCase()
          .includes(keyword)
      })

      if (!matchesSearch) return false

      return filters.every((filter) => {
        const selectedValue = filterValues[filter.name]
        if (selectedValue === "" || selectedValue === undefined) return true

        if (filter.predicate) {
          return filter.predicate(row, selectedValue)
        }

        const rawValue =
          typeof filter.accessor === "function"
            ? filter.accessor(row)
            : row[filter.accessor || filter.name]

        return String(rawValue ?? "") === String(selectedValue)
      })
    })
  }, [columns, filterValues, filters, rows, search])

  const statValues = useMemo(
    () =>
      stats.map((item) => ({
        label: item.label,
        value: item.getValue(rows),
      })),
    [rows, stats]
  )

  const tableWidth = Math.max((columns.length + (canEdit || toggleActiveAction ? 1 : 0)) * 170, 1100)

  function openCreateModal() {
    setMode("create")
    setEditingRow(null)
    setForm(buildInitialFormState(formFields))
    setSubmitError("")
    setModalOpen(true)
  }

  function openEditModal(row) {
    setMode("edit")
    setEditingRow(row)
    setForm(buildInitialFormState(formFields, row))
    setSubmitError("")
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setEditingRow(null)
    setSubmitError("")
    setForm({})
  }

  function handleFieldChange(fieldName, value) {
    const field = formFields.find((item) => item.name === fieldName)
    const nextValue = field?.sanitize ? field.sanitize(value) : value
    setForm((previous) => ({
      ...previous,
      [fieldName]: nextValue,
    }))
  }

  function serializeFieldValue(field, value) {
    if (field.type === "checkbox") return Boolean(value)
    if (field.type === "number") return value === "" ? null : Number(value)
    if (field.type === "date") return value || null

    if (typeof value === "string") {
      const trimmed = value.trim()
      return trimmed === "" && !field.required ? null : trimmed
    }

    return value
  }

  async function handleSubmit() {
    if (mode === "create" && !createAction) return
    if (mode === "edit" && !updateAction) return

    setSubmitting(true)
    setSubmitError("")

    try {
      const payload = formFields.reduce((acc, field) => {
        if (field.readOnly) return acc
        if (mode === "create" && field.showInCreate === false) return acc
        if (mode === "edit" && field.showInEdit === false) return acc

        const value = serializeFieldValue(field, form[field.name])

        if (field.required && (value === null || value === "")) {
          throw new Error(t("admin.field_required", "{field} is required", { field: field.label }))
        }

        if (field.validate) {
          const validationError = field.validate(value)
          if (validationError) throw new Error(validationError)
        }

        acc[field.name] = value
        return acc
      }, {})

      const finalPayload = beforeSubmit ? await beforeSubmit(payload, { mode, editingRow }) : payload

      if (mode === "create") {
        await createAction(finalPayload)
      } else {
        await updateAction(editingRow.id, finalPayload)
      }

      if (afterSubmit) {
        await afterSubmit({ mode, editingRow })
      }

      closeModal()
      await loadData()
    } catch (err) {
      setSubmitError(err.message || t("admin.failed_save_data", "Failed to save data"))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleActive(row) {
    if (!toggleActiveAction) return

    setActionLoadingId(row.id)
    setError("")

    try {
      await toggleActiveAction(row)
      await loadData()
    } catch (err) {
      setError(err.message || t("admin.failed_update_status", "Failed to update active status"))
    } finally {
      setActionLoadingId("")
    }
  }

  function requestToggleActive(row) {
    setConfirmState({
      open: true,
      row,
    })
  }

  function closeConfirmModal() {
    setConfirmState({
      open: false,
      row: null,
    })
  }

  function resolveIsActive(row) {
    if (activeResolver) return activeResolver(row)
    if (typeof row.active === "boolean") return row.active
    if (typeof row.status === "string") return row.status === "active"
    return false
  }

  const confirmIsActive = confirmState.row ? resolveIsActive(confirmState.row) : false

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
          </div>

          {canCreate && createAction && (
            <div className="w-full md:w-44">
              <Button onClick={openCreateModal}>{createLabel}</Button>
            </div>
          )}
        </div>

        {loading && statValues.length === 0 && stats.length > 0 && (
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            {stats.map((item) => (
              <StatCardSkeleton key={item.label} />
            ))}
          </div>
        )}

        {!loading && statValues.length > 0 && (
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            {statValues.map((item) => (
              <StatCard key={item.label} label={item.label} value={item.value} />
            ))}
          </div>
        )}

        {(showSearch || filters.length > 0 || toolbarExtra || showRowCount) && (
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
            <div
              className={
                showSearch
                  ? "grid gap-3 md:grid-cols-[minmax(0,420px)_auto] md:items-center"
                  : "flex flex-col gap-3 md:flex-row md:items-center md:justify-end"
              }
            >
              {showSearch ? (
                <Input
                  type="search"
                  leadingIcon={<SearchIcon />}
                  placeholder={t("resource.search", "Search")}
                  aria-label={searchLabel}
                  title={searchLabel}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  // pr-3 rather than px-3: the left padding comes from the
                  // icon offset, and px-3 would fight it.
                  className="rounded-xl border-gray-200 pr-3 py-2.5 text-sm"
                />
              ) : null}
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-end">
                {filters.map((filter) => (
                  <label
                    key={filter.name}
                    className="flex min-w-[150px] flex-col gap-1 text-xs font-semibold text-slate-500"
                  >
                    {filter.label}
                    <Select
                      value={filterValues[filter.name] ?? ""}
                      onChange={(event) =>
                        setFilterValues((previous) => ({
                          ...previous,
                          [filter.name]: event.target.value,
                        }))
                      }
                      className="rounded-xl border-gray-200 text-sm font-normal"
                    >
                      <option value="">
                        {filter.allLabel || t("resource.filter_all")}
                      </option>
                      {filter.options.map((option) => (
                        <option key={String(option.value)} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </label>
                ))}
                {toolbarExtra}
                {showRowCount && (
                  <div className="text-sm text-slate-500 md:text-right">
                    {t("admin.showing_rows", "Showing {filtered} of {total} rows", {
                      filtered: filteredRows.length,
                      total: rows.length,
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <ErrorAlert
          message={error}
          onRefresh={() => void loadData()}
          onClose={() => setError("")}
        />

        {loading ? (
          <DataLoadingShowcase
            title={title}
            columnsLength={columns.length + (canEdit || toggleActiveAction ? 1 : 0)}
            message={loadingMessage}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="max-h-[620px] overflow-auto">
              <table
                key={`${title}-${search}-${filteredRows.length}`}
                className="w-full min-w-[1100px] text-left"
                style={{ minWidth: tableWidth }}
              >
                <thead className="sticky top-0 z-20 bg-slate-50 text-sm text-slate-500 shadow-[0_1px_0_rgba(148,163,184,0.2)]">
                  <tr>
                    {columns.map((column) => (
                      <th key={column.label} className="px-5 py-4 font-semibold">
                        {column.label}
                      </th>
                    ))}
                    {(canEdit || toggleActiveAction) && (
                      <th className="min-w-[210px] border-l border-slate-100 bg-slate-50 px-5 py-4 font-semibold">
                        {t("admin.actions", "Actions")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {filteredRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={columns.length + (canEdit || toggleActiveAction ? 1 : 0)}
                        className="px-5 py-12 text-center text-slate-400"
                      >
                        {t("admin.no_data_filter", "No data found for this filter.")}
                      </td>
                    </tr>
                  )}

                  {filteredRows.map((row) => (
                    <tr key={row[rowKey]}>
                      {columns.map((column) => {
                        const rawValue =
                          typeof column.accessor === "function"
                            ? column.accessor(row)
                            : row[column.accessor]

                        const value = rawValue ?? "-"

                        return (
                          <td
                            key={column.label}
                            className={`px-5 py-4 ${column.muted ? "text-xs text-slate-500" : ""}`}
                          >
                            {column.type === "status" ? <StatusBadge value={value} /> : value}
                          </td>
                        )
                      })}

                      {(canEdit || toggleActiveAction) && (
                        <td className="min-w-[210px] border-l border-slate-100 bg-white px-5 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            {canEdit && updateAction && (
                              <button
                                type="button"
                                onClick={() => openEditModal(row)}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                {t("admin.edit", "Edit")}
                              </button>
                            )}
                            {toggleActiveAction && (
                              <button
                                type="button"
                                onClick={() => requestToggleActive(row)}
                                disabled={actionLoadingId === row.id}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {actionLoadingId === row.id
                                  ? t("admin.updating", "Updating...")
                                  : resolveIsActive(row)
                                    ? t("admin.set_inactive", "Set Inactive")
                                    : t("admin.set_active", "Set Active")}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <FormModal
        open={modalOpen}
        mode={mode}
        title={mode === "create" ? `${t("admin.create", "Create")} ${title}` : `${t("admin.edit", "Edit")} ${title}`}
        description={formDescription}
        fields={formFields}
        form={form}
        contextData={contextData}
        loading={submitting}
        error={submitError}
        onChange={handleFieldChange}
        onClose={closeModal}
        onSubmit={handleSubmit}
      />

      <ConfirmActionModal
        open={confirmState.open}
        title={
          confirmIsActive
            ? t("admin.confirm_set_inactive_title", "Set this record inactive?")
            : t("admin.confirm_set_active_title", "Set this record active?")
        }
        description={
          confirmIsActive
            ? t(
                "admin.confirm_set_inactive_desc",
                "This item will stay in the system, but it will no longer be treated as active data. Please confirm if you want to continue."
              )
            : t(
                "admin.confirm_set_active_desc",
                "This item will be marked as active again and can be used by the system. Please confirm if you want to continue."
              )
        }
        confirmLabel={
          confirmIsActive
            ? t("admin.confirm_inactive", "Confirm Inactive")
            : t("admin.confirm_active", "Confirm Active")
        }
        loading={Boolean(confirmState.row) && actionLoadingId === confirmState.row.id}
        onClose={closeConfirmModal}
        onConfirm={async () => {
          if (!confirmState.row) return
          await handleToggleActive(confirmState.row)
          closeConfirmModal()
        }}
      />
    </AdminLayout>
  )
}

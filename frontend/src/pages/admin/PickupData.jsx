import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ConfirmDialog from "../../components/ui/ConfirmDialog"
import DatePicker from "../../components/ui/DatePicker"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Select from "../../components/ui/Select"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { getTodayInJakartaDate } from "../../lib/date"
import {
  generatePickupBatch,
  getPickupJobs,
  regeneratePickupBatch,
  sendPickupJobsToOptimization,
} from "../../lib/pickupApi"

function StatCard({ label, value }) {
  return (
    <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-teal-700">{value}</p>
    </div>
  )
}

function ActionTile({ step, title, description, children, tone = "default" }) {
  const toneClass =
    tone === "teal"
      ? "border-teal-200 bg-white"
      : "border-slate-200 bg-white"

  return (
    <div className={`flex flex-col rounded-[24px] border-2 p-5 shadow-sm ${toneClass}`}>
      <div>
        {step ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            {step}
          </p>
        ) : null}
        <p className="text-sm font-semibold text-slate-500">{title}</p>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      </div>
      <div className="pt-4">{children}</div>
    </div>
  )
}

function StatusBadge({ value, variant = "default" }) {
  const { t } = usePreferences()
  const toneMap = {
    request: {
      draft: "bg-amber-100 text-amber-700",
      validated: "bg-emerald-100 text-emerald-700",
      cancelled: "bg-rose-100 text-rose-700",
    },
    optimization: {
      waiting: "bg-sky-100 text-sky-700",
      processing: "bg-violet-100 text-violet-700",
      clustered: "bg-indigo-100 text-indigo-700",
      optimized: "bg-emerald-100 text-emerald-700",
      assigned: "bg-teal-100 text-teal-700",
      dispatched: "bg-cyan-100 text-cyan-700",
      completed: "bg-slate-200 text-slate-700",
      failed: "bg-rose-100 text-rose-700",
    },
    priority: {
      low: "bg-slate-100 text-slate-600",
      normal: "bg-teal-100 text-teal-700",
      high: "bg-amber-100 text-amber-700",
      urgent: "bg-rose-100 text-rose-700",
    },
    default: {},
  }

  const classes =
    toneMap[variant]?.[value] || "bg-slate-100 text-slate-600"

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${classes}`}>
      {value ? t(`${variant === "priority" ? "priority" : "status"}.${value}`, value) : "-"}
    </span>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-6 w-6" aria-hidden="true">
      <path
        d="M13.5 12h-.79l-.28-.27A5.47 5.47 0 0 0 13.75 8a5.75 5.75 0 1 0-5.75 5.75 5.47 5.47 0 0 0 3.73-1.32l.27.28v.79l4.25 4.24a1 1 0 0 0 1.41-1.41L13.5 12ZM8 12.25A4.25 4.25 0 1 1 8 3.75a4.25 4.25 0 0 1 0 8.5Z"
        fill="currentColor"
      />
    </svg>
  )
}

function FilterIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-6 w-6" aria-hidden="true">
      <path
        d="M3 4.75A.75.75 0 0 1 3.75 4h12.5a.75.75 0 0 1 .56 1.25L11 11.72v3.53a.75.75 0 0 1-1.16.63l-2-1.25a.75.75 0 0 1-.34-.63v-2.28L3.19 5.25A.75.75 0 0 1 3 4.75Z"
        fill="currentColor"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      <path
        d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
        fill="currentColor"
      />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
      <path
        d="M13.69 3.56a1.75 1.75 0 0 1 2.47 2.47l-7.5 7.5a1.75 1.75 0 0 1-.8.45l-2.5.63a.75.75 0 0 1-.91-.91l.63-2.5a1.75 1.75 0 0 1 .45-.8l7.5-7.5Zm1.41 1.06a.25.25 0 0 0-.35 0l-.94.94 1.41 1.41.94-.94a.25.25 0 0 0 0-.35L15.1 4.62ZM13.16 8.03l-1.41-1.41-5.61 5.61-.31 1.22 1.22-.31 5.61-5.61Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function PickupDataPage() {
  const { t } = usePreferences()
  const [searchParams, setSearchParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [batchActionLoading, setBatchActionLoading] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [search, setSearch] = useState(searchParams.get("q") || "")
  const [selectedJobCodes, setSelectedJobCodes] = useState([])
  const [suggestedSelection, setSuggestedSelection] = useState(null)
  const [serviceDateInput, setServiceDateInput] = useState(
    searchParams.get("date") || getTodayInJakartaDate()
  )
  const [viewScope, setViewScope] = useState(searchParams.get("scope") || "date")
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [filters, setFilters] = useState({
    requestStatus: searchParams.get("request_status") || "all",
    optimizationStatus: searchParams.get("optimization_status") || "all",
    priority: searchParams.get("priority") || "all",
    area: searchParams.get("area") || "all",
    createdFrom: searchParams.get("created_from") || "",
    createdTo: searchParams.get("created_to") || "",
  })
  const [draftFilters, setDraftFilters] = useState(filters)
  const [editingRowId, setEditingRowId] = useState("")
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false)
  const [regenerateReason, setRegenerateReason] = useState("")
  const [editForm, setEditForm] = useState({
    node_name: "",
    location: "",
    service_area: "",
    priority: "normal",
    request_status: "draft",
  })

  function getSelectableJobCodes(nextRows, jobCodes = []) {
    const waitingSet = new Set(
      nextRows
        .filter((row) => row.optimization_status === "waiting")
        .map((row) => row.job_code)
    )

    return jobCodes.filter((jobCode) => waitingSet.has(jobCode))
  }

  const loadPickupJobs = useCallback(async (nextSuggestedSelection = null) => {
    setLoading(true)
    setError("")

    try {
      const result = await getPickupJobs()
      setRows(result)

      if (nextSuggestedSelection?.jobCodes?.length) {
        const nextSelected = getSelectableJobCodes(result, nextSuggestedSelection.jobCodes)
        setSelectedJobCodes(nextSelected)
        setSuggestedSelection({
          serviceDate: nextSuggestedSelection.serviceDate,
          total: nextSelected.length,
        })
      }
    } catch (err) {
      setRows([])
      setError(err.message || t("admin.failed_load_data", "Failed to load data"))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadPickupJobs()
  }, [loadPickupJobs])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)
    if (search.trim()) {
      nextParams.set("q", search.trim())
    } else {
      nextParams.delete("q")
    }
    if (serviceDateInput) {
      nextParams.set("date", serviceDateInput)
    } else {
      nextParams.delete("date")
    }
    if (viewScope !== "date") {
      nextParams.set("scope", viewScope)
    } else {
      nextParams.delete("scope")
    }
    if (filters.requestStatus !== "all") {
      nextParams.set("request_status", filters.requestStatus)
    } else {
      nextParams.delete("request_status")
    }
    if (filters.optimizationStatus !== "all") {
      nextParams.set("optimization_status", filters.optimizationStatus)
    } else {
      nextParams.delete("optimization_status")
    }
    if (filters.priority !== "all") {
      nextParams.set("priority", filters.priority)
    } else {
      nextParams.delete("priority")
    }
    if (filters.area !== "all") {
      nextParams.set("area", filters.area)
    } else {
      nextParams.delete("area")
    }
    if (filters.createdFrom) {
      nextParams.set("created_from", filters.createdFrom)
    } else {
      nextParams.delete("created_from")
    }
    if (filters.createdTo) {
      nextParams.set("created_to", filters.createdTo)
    } else {
      nextParams.delete("created_to")
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [filters, search, searchParams, serviceDateInput, setSearchParams, viewScope])

  useEffect(() => {
    setDraftFilters(filters)
  }, [filters])

  const areaOptions = useMemo(
    () => [
      ...new Set(rows.map((row) => row.service_area).filter(Boolean)),
    ].sort((left, right) => String(left).localeCompare(String(right))),
    [rows]
  )

  const editingRow = useMemo(
    () => rows.find((row) => String(row.id) === String(editingRowId)) || null,
    [editingRowId, rows]
  )

  const scopedRows = useMemo(() => {
    if (viewScope === "all") {
      return rows
    }

    return rows.filter((row) => !serviceDateInput || row.service_date === serviceDateInput)
  }, [rows, serviceDateInput, viewScope])

  const filteredRows = useMemo(() => {
    return scopedRows.filter((row) => {
      if (filters.requestStatus !== "all" && row.request_status !== filters.requestStatus) {
        return false
      }

      if (
        filters.optimizationStatus !== "all" &&
        row.optimization_status !== filters.optimizationStatus
      ) {
        return false
      }

      if (filters.priority !== "all" && row.priority !== filters.priority) {
        return false
      }

      if (filters.area !== "all" && row.service_area !== filters.area) {
        return false
      }

      const createdDate = row.created_at ? String(row.created_at).slice(0, 10) : ""
      if (filters.createdFrom && createdDate && createdDate < filters.createdFrom) {
        return false
      }
      if (filters.createdTo && createdDate && createdDate > filters.createdTo) {
        return false
      }
      if ((filters.createdFrom || filters.createdTo) && !createdDate) {
        return false
      }

      if (!search.trim()) {
        return true
      }

      const keyword = search.toLowerCase()
      return [
        row.job_code,
        row.node_code,
        row.node_name,
        row.location,
        row.service_area,
        row.request_status,
        row.optimization_status,
        row.priority,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    })
  }, [filters, scopedRows, search])

  const selectedSet = useMemo(() => new Set(selectedJobCodes), [selectedJobCodes])

  const selectableRows = useMemo(
    () => filteredRows.filter((row) => row.optimization_status === "waiting"),
    [filteredRows]
  )

  const allSelectableChecked =
    selectableRows.length > 0 &&
    selectableRows.every((row) => selectedSet.has(row.job_code))

  const stats = useMemo(
    () => [
      { label: t("pickup.total_jobs", "Total Jobs"), value: scopedRows.length },
      {
        label: t("route_opt.waiting_jobs", "Waiting Jobs"),
        value: scopedRows.filter((row) => row.optimization_status === "waiting").length,
      },
      {
        label: t("pickup.validated", "Validated"),
        value: scopedRows.filter((row) => row.request_status === "validated").length,
      },
      {
        label: t("pickup.high_priority", "High Priority"),
        value: scopedRows.filter((row) => ["high", "urgent"].includes(row.priority)).length,
      },
    ],
    [scopedRows, t]
  )

  const activeFilterCount = useMemo(
    () =>
      [
        filters.requestStatus !== "all",
        filters.optimizationStatus !== "all",
        filters.priority !== "all",
        filters.area !== "all",
        Boolean(filters.createdFrom),
        Boolean(filters.createdTo),
      ].filter(Boolean).length,
    [filters]
  )
  const pickupDataSnapshot = useMemo(() => {
    const waitingJobsCount = scopedRows.filter((row) => row.optimization_status === "waiting").length
    const nextRecommendedStep = !serviceDateInput
      ? "Select Service Date"
      : loading
        ? "Wait for page data"
        : scopedRows.length === 0
          ? "Generate Pickup Batch"
          : waitingJobsCount > 0
            ? "Send Pickup Jobs to Optimization"
            : "Review Filters or Regenerate Batch"

    return {
      pageTitle: "Pickup Data",
      visibleActions: [
        "Select Service Date",
        "Generate Pickup Batch",
        "Regenerate Pickup Batch",
        "Filter Jobs",
        "Send to Optimization",
      ],
      summaryCards: stats.map((item) => ({
        label: item.label,
        value: item.value,
      })),
      pageState: {
        status: error
          ? "error"
          : loading
            ? "loading"
            : scopedRows.length > 0
              ? "ready"
              : "empty",
        loading,
        error: error || "",
      },
      pageData: {
        serviceDate: serviceDateInput || null,
        viewScope,
        totalJobsInScope: scopedRows.length,
        filteredJobs: filteredRows.length,
        waitingJobs: waitingJobsCount,
        selectedJobs: selectedJobCodes.length,
        activeFilterCount,
        nextRecommendedStep,
      },
    }
  }, [
    activeFilterCount,
    error,
    filteredRows.length,
    loading,
    scopedRows,
    selectedJobCodes.length,
    serviceDateInput,
    stats,
    viewScope,
  ])
  useRegisterPageSnapshot(pickupDataSnapshot)

  function toggleRow(jobCode) {
    setSuggestedSelection(null)
    setSelectedJobCodes((previous) =>
      previous.includes(jobCode)
        ? previous.filter((item) => item !== jobCode)
        : [...previous, jobCode]
    )
  }

  function toggleSelectAll() {
    setSuggestedSelection(null)
    if (selectableRows.length === 0) {
      setError(
        t(
          "pickup.checkbox_only_waiting",
          "Only pickup jobs with waiting optimization status can be selected."
        )
      )
      setSuccess("")
      return
    }

    if (allSelectableChecked) {
      setSelectedJobCodes((previous) =>
        previous.filter((jobCode) => !selectableRows.some((row) => row.job_code === jobCode))
      )
      return
    }

    setSelectedJobCodes((previous) => {
      const next = new Set(previous)
      selectableRows.forEach((row) => next.add(row.job_code))
      return Array.from(next)
    })
  }

  function applyFilters() {
    setFilters(draftFilters)
    setIsFilterOpen(false)
  }

  function resetFilters() {
    const nextFilters = {
      requestStatus: "all",
      optimizationStatus: "all",
      priority: "all",
      area: "all",
      createdFrom: "",
      createdTo: "",
    }
    setDraftFilters(nextFilters)
    setFilters(nextFilters)
    setIsFilterOpen(false)
  }

  function openEditModal(row) {
    setEditingRowId(String(row.id))
    setEditForm({
      node_name: row.node_name || "",
      location: row.location || "",
      service_area: row.service_area || "",
      priority: row.priority || "normal",
      request_status: row.request_status || "draft",
    })
  }

  function closeEditModal() {
    setEditingRowId("")
    setEditForm({
      node_name: "",
      location: "",
      service_area: "",
      priority: "normal",
      request_status: "draft",
    })
  }

  function handleEditFieldChange(field, value) {
    setEditForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  function handleScopeChange(nextScope) {
    setViewScope(nextScope)
    setSuggestedSelection(null)
  }

  function handleBlockedSelection(row) {
    setError(
      t(
        "pickup.checkbox_status_alert",
        "{jobCode} cannot be selected because its optimization status is already {status}.",
        {
          jobCode: row.job_code,
          status: t(`status.${row.optimization_status}`, row.optimization_status),
        }
      )
    )
    setSuccess("")
  }

  function saveEditedRow() {
    if (!editingRowId) return

    setRows((current) =>
      current.map((row) =>
        String(row.id) === String(editingRowId)
          ? {
              ...row,
              node_name: editForm.node_name,
              location: editForm.location,
              service_area: editForm.service_area,
              priority: editForm.priority,
              request_status: editForm.request_status,
            }
          : row
      )
    )
    setSuccess(
      t(
        "pickup.edit_saved",
        "Pickup row updated locally for UI review."
      )
    )
    setError("")
    closeEditModal()
  }

  async function handleSendToOptimization() {
    if (selectedJobCodes.length === 0) {
      const waitingInScope = scopedRows.some((row) => row.optimization_status === "waiting")
      const waitingInFilteredRows = filteredRows.some((row) => row.optimization_status === "waiting")

      if (!waitingInScope) {
        setError(
          t(
            "pickup.generate_first_alert",
            "No waiting pickup jobs are available in this scope yet. Generate or regenerate jobs first."
          )
        )
      } else if (!waitingInFilteredRows) {
        setError(
          t(
            "pickup.adjust_filter_alert",
            "No waiting pickup jobs match the current search or filter. Adjust the board first."
          )
        )
      } else {
        setError(
          t(
            "pickup.select_one_waiting",
            "Select at least one pickup job with waiting optimization status."
          )
        )
      }
      setSuccess("")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccess("")

    try {
      const result = await sendPickupJobsToOptimization(selectedJobCodes)
      setSuccess(t("pickup.send_success", "{count} pickup jobs were sent to the optimization queue.", { count: result.total_queued }))
      setSelectedJobCodes([])
      setSuggestedSelection(null)
      await loadPickupJobs()
    } catch (err) {
      setError(err.message || t("pickup.error_send", "Failed to send pickup jobs to optimization"))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGenerateBatch() {
    if (!serviceDateInput) {
      setError(t("pickup.pick_service_date", "Pick a service date first."))
      setSuccess("")
      return
    }

    setBatchActionLoading("generate")
    setError("")
    setSuccess("")

    try {
      const result = await generatePickupBatch(serviceDateInput)
      const generatedJobCodes = result.generated_job_codes || []
      setSuccess(
        result.inserted_count > 0
          ? t("pickup.generate_success", "{count} pickup jobs were generated for {serviceDate}. The latest batch is now preselected for optimization send.", {
              count: result.inserted_count,
              serviceDate: result.service_date,
            })
          : t("pickup.generate_empty", "No new pickup jobs were generated for {serviceDate}.", {
              serviceDate: result.service_date,
            })
      )
      await loadPickupJobs(
        generatedJobCodes.length
          ? {
              serviceDate: result.service_date,
              jobCodes: generatedJobCodes,
            }
          : null
      )
    } catch (err) {
      setError(err.message || t("pickup.error_generate", "Failed to generate pickup batch"))
    } finally {
      setBatchActionLoading("")
    }
  }

  async function handleRegenerateBatch() {
    if (!serviceDateInput) {
      setError(t("pickup.pick_service_date", "Pick a service date first."))
      setSuccess("")
      return
    }

    setRegenerateReason("")
    setShowRegenerateConfirm(true)
  }

  async function confirmRegenerateBatch() {
    const reason = regenerateReason.trim()
    if (!reason) {
      setError(t("pickup.regenerate_reason_required", "Regeneration cancelled. Audit reason is required."))
      return
    }

    setShowRegenerateConfirm(false)
    setBatchActionLoading("regenerate")
    setError("")
    setSuccess("")

    try {
      const result = await regeneratePickupBatch(serviceDateInput, { dryRun: false, reason })
      const generatedJobCodes = result.generated_job_codes || []
      setSuccess(
        result.inserted_count > 0
          ? t(
              "pickup.regenerate_success",
              "{count} scheduled pickup jobs were regenerated for {serviceDate}. The rebuilt batch is now preselected for optimization send.",
              { count: result.inserted_count, serviceDate: result.service_date }
            )
          : t(
              "pickup.regenerate_empty",
              "The scheduled pickup batch for {serviceDate} was rebuilt, but no waiting job is available to preselect.",
              { serviceDate: result.service_date }
            )
      )
      await loadPickupJobs(
        generatedJobCodes.length
          ? {
              serviceDate: result.service_date,
              jobCodes: generatedJobCodes,
            }
          : null
      )
    } catch (err) {
      setError(err.message || t("pickup.error_regenerate", "Failed to regenerate pickup batch"))
    } finally {
      setBatchActionLoading("")
      setRegenerateReason("")
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{t("pickup.title", "Pick Up Data")}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "pickup.subtitle",
                "Pickup queue for batching, review, and route optimization."
              )}
            </p>
          </div>
        </div>

        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("pickup.step_1", "Step 1")}
                </p>
                <p className="text-sm font-semibold text-slate-500">{t("pickup.service_date", "Service Date")}</p>
              </div>
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                {viewScope === "all"
                  ? t("pickup.scope_badge_all", "Full board")
                  : t("pickup.scope_badge_date", "Date focus")}
              </span>
            </div>
            <div className="mt-2">
              <p className="text-sm leading-6 text-slate-600">
                {t(
                  "pickup.service_date_desc",
                  "Set the batch date, or switch to all activity."
                )}
              </p>
            </div>
            <div className="mt-4 space-y-3">
              <DatePicker
                value={serviceDateInput}
                onChange={(event) => setServiceDateInput(event.target.value)}
                className="route-date-input max-w-[240px] rounded-[18px] border-teal-200 px-4 py-2.5 text-base font-semibold text-slate-900 shadow-sm"
              />
              <div className="grid grid-cols-2 gap-2 rounded-[18px] bg-slate-200 p-1">
                <button
                  type="button"
                  onClick={() => handleScopeChange("date")}
                  className={`rounded-[14px] px-3 py-2 text-xs font-semibold transition ${
                    viewScope === "date"
                      ? "bg-teal-500 text-white shadow-sm"
                      : "text-slate-800 hover:bg-teal-50 hover:text-teal-700"
                  }`}
                >
                  {t("pickup.scope_date", "Selected Date")}
                </button>
                <button
                  type="button"
                  onClick={() => handleScopeChange("all")}
                  className={`rounded-[14px] px-3 py-2 text-xs font-semibold transition ${
                    viewScope === "all"
                      ? "bg-teal-500 text-white shadow-sm"
                      : "text-slate-500 hover:bg-teal-50 hover:text-teal-700"
                  }`}
                >
                  {t("pickup.scope_all", "All Activity")}
                </button>
              </div>
            </div>
          </div>

          <ActionTile
            step={t("pickup.step_2", "Step 2")}
            title={t("pickup.generate_title", "Generate Jobs")}
            description={t("pickup.generate_desc", "Create a new pickup batch for this date.")}
            tone="teal"
          >
            <Button
              onClick={handleGenerateBatch}
              loading={batchActionLoading === "generate"}
              disabled={!serviceDateInput}
              className="bg-teal-600 text-white hover:bg-teal-700"
            >
              {t("pickup.generate_title", "Generate Jobs")}
            </Button>
          </ActionTile>

          <ActionTile
            step={t("pickup.step_2a", "Or")}
            title={t("pickup.regenerate_title", "Regenerate Jobs")}
            description={t(
              "pickup.regenerate_desc",
              "Rebuild the batch and refresh related routing output."
            )}
          >
            <Button
              onClick={handleRegenerateBatch}
              loading={batchActionLoading === "regenerate"}
              disabled={!serviceDateInput}
              className="bg-slate-700 text-white hover:bg-slate-800"
            >
              {t("pickup.regenerate_title", "Regenerate Jobs")}
            </Button>
          </ActionTile>

          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {t("pickup.step_3", "Step 3")}
                </p>
                <p className="text-sm font-semibold text-slate-500">
                  {t("pickup.selected_jobs", "Selected Jobs")}
                </p>
                <p className="mt-2 text-3xl font-semibold text-slate-900">
                  {selectedJobCodes.length}
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                {t("pickup.selected_help_short", "Waiting only")}
              </span>
            </div>
            {suggestedSelection && (
              <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-700">
                {t(
                  "pickup.preselected_help_short",
                  "{total} jobs from {serviceDate} are preselected.",
                  {
                    total: suggestedSelection.total,
                    serviceDate: suggestedSelection.serviceDate,
                  }
                )}
              </div>
            )}
            <Button
              className="mt-4"
              loading={submitting}
              onClick={handleSendToOptimization}
            >
              {t("pickup.send_to_optimization", "Send to Optimization")}
            </Button>
            {selectedJobCodes.length === 0 && (
              <p className="mt-3 text-xs leading-5 text-amber-600">
                {t(
                  "pickup.send_alert_help",
                  "Generate or regenerate first if no waiting jobs are available."
                )}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => (
            <StatCard key={item.label} label={item.label} value={item.value} />
          ))}
        </div>

        <div className="rounded-[28px] bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 items-center gap-3">
              <label className="relative flex-1">
                <input
                  type="search"
                  placeholder={t(
                    "pickup.search_placeholder",
                    "Search job code, node code, location, area, or status"
                  )}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="w-full rounded-[28px] border border-slate-200 bg-white py-4 pl-6 pr-16 text-base text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                />
                <span className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-teal-500">
                  <SearchIcon />
                </span>
              </label>

              <button
                type="button"
                onClick={() => setIsFilterOpen(true)}
                aria-expanded={isFilterOpen}
                aria-label={t("pickup.filters", "Filters")}
                className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white shadow-sm transition hover:bg-teal-600"
              >
                <FilterIcon />
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-semibold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            <div className="text-sm text-slate-500 lg:text-right">
              {t("admin.showing_rows", "Showing {filtered} of {total} rows", {
                filtered: filteredRows.length,
                total: scopedRows.length,
              })}
            </div>
          </div>
        </div>

        <ErrorAlert
          message={error}
          onRefresh={() => void loadPickupJobs()}
          onClose={() => setError("")}
        />

        <ConfirmDialog
          open={showRegenerateConfirm}
          title={t("pickup.regenerate_title", "Regenerate Jobs")}
          message={t(
            "pickup.regenerate_confirm",
            "Regenerate scheduled pickup jobs for {serviceDate}? Existing scheduled jobs and related optimization outputs for that date will be rebuilt.",
            { serviceDate: serviceDateInput }
          )}
          confirmLabel={t("pickup.regenerate_title", "Regenerate Jobs")}
          cancelLabel={t("admin.cancel", "Cancel")}
          loading={batchActionLoading === "regenerate"}
          confirmDisabled={!regenerateReason.trim()}
          onConfirm={() => void confirmRegenerateBatch()}
          onClose={() => {
            if (batchActionLoading !== "regenerate") {
              setShowRegenerateConfirm(false)
              setRegenerateReason("")
            }
          }}
          tone="slate"
        >
          <div>
            <label
              htmlFor="regenerate-reason"
              className="block text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
            >
              {t("pickup.regenerate_reason_label", "Audit reason")}
            </label>
            <textarea
              id="regenerate-reason"
              rows={3}
              value={regenerateReason}
              onChange={(event) => setRegenerateReason(event.target.value)}
              autoFocus
              placeholder={t(
                "pickup.regenerate_reason_prompt",
                "Enter the audit reason for regenerating this pickup batch."
              )}
              className="mt-2 w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:focus:ring-teal-500/20"
            />
            <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
              {t(
                "pickup.regenerate_reason_help",
                "This reason is stored in the audit log."
              )}
            </p>
          </div>
        </ConfirmDialog>

        {success && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <p className="min-w-0 flex-1">{success}</p>
            <button
              type="button"
              onClick={() => setSuccess("")}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white/70 text-emerald-500 transition hover:bg-white"
              aria-label={t("pickup.close_alert", "Close alert")}
            >
              <CloseIcon />
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <div className="max-h-[620px] overflow-auto">
            <table className="w-full min-w-[1520px] text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4">
                    <input
                      type="checkbox"
                      checked={allSelectableChecked}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                  </th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_job_code", "Job Code")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_node_code", "Node Code")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_node_name", "Node Name")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_location", "Location")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("route_opt.area", "Area")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_service_date", "Service Date")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_bags", "Bags")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_request_status", "Request Status")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("route_opt.optimization", "Optimization")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_priority", "Priority")}</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-5 py-4 font-semibold">{t("pickup.column_created", "Created")}</th>
                  <th className="sticky right-0 top-0 z-30 border-l border-slate-200 bg-slate-50 px-5 py-4 font-semibold text-slate-600">
                    {t("admin.actions", "Actions")}
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading && (
                  <tr>
                    <td colSpan={13} className="px-5 py-12 text-center text-slate-400">
                      {t("pickup.loading", "Loading pickup jobs...")}
                    </td>
                  </tr>
                )}

                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={13} className="px-5 py-12 text-center text-slate-400">
                      {t("pickup.empty", "No pickup jobs found for this filter.")}
                    </td>
                  </tr>
                )}

                {!loading &&
                  filteredRows.map((row) => {
                    const selectable = row.optimization_status === "waiting"

                    return (
                      <tr key={row.id} className="bg-white">
                        <td className="px-5 py-4">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(row.job_code)}
                            onChange={() => {
                              if (!selectable) {
                                handleBlockedSelection(row)
                                return
                              }
                              toggleRow(row.job_code)
                            }}
                            title={
                              selectable
                                ? t("pickup.checkbox_waiting_ready", "Ready to send to optimization.")
                                : t(
                                    "pickup.checkbox_status_alert",
                                    "{jobCode} cannot be selected because its optimization status is already {status}.",
                                    {
                                      jobCode: row.job_code,
                                      status: t(`status.${row.optimization_status}`, row.optimization_status),
                                    }
                                  )
                            }
                            className={`h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 ${
                              selectable ? "" : "cursor-not-allowed opacity-45"
                            }`}
                          />
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-900">{row.job_code}</td>
                        <td className="px-5 py-4">{row.node_code}</td>
                        <td className="px-5 py-4">{row.node_name}</td>
                        <td className="px-5 py-4 text-slate-600">{row.location}</td>
                        <td className="px-5 py-4">{row.service_area || "-"}</td>
                        <td className="px-5 py-4">{row.service_date || "-"}</td>
                        <td className="px-5 py-4">{row.estimated_bag_count}</td>
                        <td className="px-5 py-4">
                          <StatusBadge value={row.request_status} variant="request" />
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge value={row.optimization_status} variant="optimization" />
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge value={row.priority} variant="priority" />
                        </td>
                        <td className="px-5 py-4">
                          {row.created_at ? new Date(row.created_at).toLocaleDateString("id-ID") : "-"}
                        </td>
                        <td className="sticky right-0 z-[1] border-l border-slate-100 bg-white px-4 py-4 shadow-[-12px_0_18px_-16px_rgba(15,23,42,0.2)]">
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:text-teal-700"
                          >
                            <PencilIcon />
                            {t("admin.edit", "Edit")}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {isFilterOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]"
            onClick={() => setIsFilterOpen(false)}
          >
            <div
              className="flex h-full w-full max-w-[560px] flex-col bg-white shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sticky top-0 z-10 border-b border-slate-100 bg-white px-6 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-semibold text-slate-900">
                      {t("pickup.filters", "Filters")}
                    </h2>
                    {/* <p className="mt-1 text-sm text-slate-500">
                      {t(
                        "pickup.filters_help",
                        "Keep the pickup queue focused on the rows that still matter operationally."
                      )}
                    </p> */}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="inline-flex h-12 w-11 items-center justify-center rounded-2xl border border-slate-200 text-teal-00 transition hover:border-teal-200 hover:bg-teal-50"
                    aria-label={t("pickup.close_filters", "Close filters")}
                  >
                    <CloseIcon />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_request_status", "Request Status")}
                  </label>
                  <Select
                    value={draftFilters.requestStatus}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        requestStatus: event.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] px-5 py-4"
                  >
                    <option value="all">{t("pickup.filter_all_request_status", "All request statuses")}</option>
                    <option value="draft">{t("status.draft", "Draft")}</option>
                    <option value="validated">{t("status.validated", "Validated")}</option>
                    <option value="cancelled">{t("status.cancelled", "Cancelled")}</option>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_optimization_status", "Optimization Status")}
                  </label>
                  <Select
                    value={draftFilters.optimizationStatus}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        optimizationStatus: event.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] px-5 py-4"
                  >
                    <option value="all">{t("pickup.filter_all_optimization_status", "All optimization statuses")}</option>
                    <option value="waiting">{t("status.waiting", "Waiting")}</option>
                    <option value="processing">{t("status.processing", "Processing")}</option>
                    <option value="clustered">{t("status.clustered", "Clustered")}</option>
                    <option value="optimized">{t("status.optimized", "Optimized")}</option>
                    <option value="assigned">{t("status.assigned", "Assigned")}</option>
                    <option value="dispatched">{t("status.dispatched", "Dispatched")}</option>
                    <option value="completed">{t("status.completed", "Completed")}</option>
                    <option value="failed">{t("status.failed", "Failed")}</option>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_priority", "Priority")}
                  </label>
                  <Select
                    value={draftFilters.priority}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        priority: event.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] px-5 py-4"
                  >
                    <option value="all">{t("pickup.filter_all_priorities", "All priorities")}</option>
                    <option value="low">{t("priority.low", "Low")}</option>
                    <option value="normal">{t("priority.normal", "Normal")}</option>
                    <option value="high">{t("priority.high", "High")}</option>
                    <option value="urgent">{t("priority.urgent", "Urgent")}</option>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_area", "Service Area")}
                  </label>
                  <Select
                    value={draftFilters.area}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        area: event.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] px-5 py-4"
                  >
                    <option value="all">{t("pickup.filter_all_areas", "All areas")}</option>
                    {areaOptions.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_created_range", "Created Date")}
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <DatePicker
                      value={draftFilters.createdFrom}
                      onChange={(event) =>
                        setDraftFilters((current) => ({
                          ...current,
                          createdFrom: event.target.value,
                        }))
                      }
                      className="w-full rounded-[22px] px-5 py-4"
                    />
                    <DatePicker
                      value={draftFilters.createdTo}
                      onChange={(event) =>
                        setDraftFilters((current) => ({
                          ...current,
                          createdTo: event.target.value,
                        }))
                      }
                      className="w-full rounded-[22px] px-5 py-4"
                    />
                  </div>
                </div>
              </div>

              <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-slate-100 bg-white px-6 py-5">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-[20px] border border-slate-200 px-5 py-4 text-base font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  {t("pickup.filter_reset", "Reset")}
                </button>
                <button
                  type="button"
                  onClick={applyFilters}
                  className="rounded-[20px] bg-teal-500 px-5 py-4 text-base font-semibold text-white transition hover:bg-teal-600"
                >
                  {t("pickup.filter_apply", "Apply")}
                </button>
              </div>
            </div>
          </div>
        )}

        {editingRow && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 px-4 py-8"
            onClick={closeEditModal}
          >
            <div
              className="w-full max-w-2xl rounded-[32px] bg-white shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
                <div>
                  <h2 className="text-2xl font-semibold text-slate-900">
                    {t("pickup.edit_title", "Edit Pickup Row")}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {editingRow.job_code} · {editingRow.node_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:bg-slate-50"
                  aria-label={t("admin.cancel", "Cancel")}
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="grid gap-4 px-6 py-6 sm:grid-cols-2">
                <label className="space-y-2 sm:col-span-1">
                  <span className="text-sm font-semibold text-slate-700">
                    {t("pickup.column_node_name", "Node Name")}
                  </span>
                  <input
                    type="text"
                    value={editForm.node_name}
                    onChange={(event) => handleEditFieldChange("node_name", event.target.value)}
                    className="w-full rounded-[20px] border border-slate-200 px-4 py-3 text-slate-700 outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                  />
                </label>

                <label className="space-y-2 sm:col-span-1">
                  <span className="text-sm font-semibold text-slate-700">
                    {t("pickup.filter_area", "Service Area")}
                  </span>
                  <input
                    type="text"
                    value={editForm.service_area}
                    onChange={(event) => handleEditFieldChange("service_area", event.target.value)}
                    className="w-full rounded-[20px] border border-slate-200 px-4 py-3 text-slate-700 outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                  />
                </label>

                <label className="space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-slate-700">
                    {t("pickup.column_location", "Location")}
                  </span>
                  <textarea
                    value={editForm.location}
                    onChange={(event) => handleEditFieldChange("location", event.target.value)}
                    rows={4}
                    className="w-full rounded-[20px] border border-slate-200 px-4 py-3 text-slate-700 outline-none transition focus:border-teal-400 focus:ring-4 focus:ring-teal-100"
                  />
                </label>

                <label className="space-y-2 sm:col-span-1">
                  <span className="text-sm font-semibold text-slate-700">
                    {t("pickup.column_priority", "Priority")}
                  </span>
                  <Select
                    value={editForm.priority}
                    onChange={(event) => handleEditFieldChange("priority", event.target.value)}
                    className="w-full rounded-[20px] px-4 py-3"
                  >
                    <option value="low">{t("priority.low", "Low")}</option>
                    <option value="normal">{t("priority.normal", "Normal")}</option>
                    <option value="high">{t("priority.high", "High")}</option>
                    <option value="urgent">{t("priority.urgent", "Urgent")}</option>
                  </Select>
                </label>

                <label className="space-y-2 sm:col-span-1">
                  <span className="text-sm font-semibold text-slate-700">
                    {t("pickup.column_request_status", "Request Status")}
                  </span>
                  <Select
                    value={editForm.request_status}
                    onChange={(event) => handleEditFieldChange("request_status", event.target.value)}
                    className="w-full rounded-[20px] px-4 py-3"
                  >
                    <option value="draft">{t("status.draft", "Draft")}</option>
                    <option value="validated">{t("status.validated", "Validated")}</option>
                    <option value="cancelled">{t("status.cancelled", "Cancelled")}</option>
                  </Select>
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-5">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="rounded-[20px] border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  {t("admin.cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={saveEditedRow}
                  className="rounded-[20px] bg-teal-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-600"
                >
                  {t("pickup.save_edit", "Save Pickup")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  )
}

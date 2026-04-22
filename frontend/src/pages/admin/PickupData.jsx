import { useEffect, useMemo, useState } from "react"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import Input from "../../components/ui/Input"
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

function ActionTile({ title, description, children, tone = "default" }) {
  const toneClass =
    tone === "teal"
      ? "border-teal-200 bg-white"
      : "border-slate-200 bg-white"

  return (
    <div className={`flex h-full min-h-[220px] flex-col rounded-[24px] border-2 p-5 shadow-sm ${toneClass}`}>
      <div>
        <p className="text-sm text-slate-500">{title}</p>
        <p className="mt-3 text-sm leading-7 text-slate-600">{description}</p>
      </div>
      <div className="mt-auto pt-5">{children}</div>
    </div>
  )
}

function StatusBadge({ value, variant = "default" }) {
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
      {value || "-"}
    </span>
  )
}

export default function PickupDataPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [batchActionLoading, setBatchActionLoading] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [search, setSearch] = useState("")
  const [selectedJobCodes, setSelectedJobCodes] = useState([])
  const [serviceDateInput, setServiceDateInput] = useState(new Date().toISOString().slice(0, 10))

  async function loadPickupJobs() {
    setLoading(true)
    setError("")

    try {
      const result = await getPickupJobs()
      setRows(result)
    } catch (err) {
      setRows([])
      setError(err.message || "Failed to load pickup jobs")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPickupJobs()
  }, [])

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows

    const keyword = search.toLowerCase()
    return rows.filter((row) =>
      [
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
    )
  }, [rows, search])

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
      { label: "Total Jobs", value: rows.length },
      {
        label: "Waiting",
        value: rows.filter((row) => row.optimization_status === "waiting").length,
      },
      {
        label: "Validated",
        value: rows.filter((row) => row.request_status === "validated").length,
      },
      {
        label: "High Priority",
        value: rows.filter((row) => ["high", "urgent"].includes(row.priority)).length,
      },
    ],
    [rows]
  )

  function toggleRow(jobCode) {
    setSelectedJobCodes((previous) =>
      previous.includes(jobCode)
        ? previous.filter((item) => item !== jobCode)
        : [...previous, jobCode]
    )
  }

  function toggleSelectAll() {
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

  async function handleSendToOptimization() {
    if (selectedJobCodes.length === 0) {
      setError("Select at least one pickup job with waiting optimization status.")
      setSuccess("")
      return
    }

    setSubmitting(true)
    setError("")
    setSuccess("")

    try {
      const result = await sendPickupJobsToOptimization(selectedJobCodes)
      setSuccess(`${result.total_queued} pickup job successfully sent to the optimization queue.`)
      setSelectedJobCodes([])
      await loadPickupJobs()
    } catch (err) {
      setError(err.message || "Failed to send pickup jobs to optimization")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGenerateBatch() {
    if (!serviceDateInput) {
      setError("Pick a service date first.")
      setSuccess("")
      return
    }

    setBatchActionLoading("generate")
    setError("")
    setSuccess("")

    try {
      const result = await generatePickupBatch(serviceDateInput)
      setSuccess(
        `${result.inserted_count} pickup job generated for ${result.service_date}.`
      )
      await loadPickupJobs()
    } catch (err) {
      setError(err.message || "Failed to generate pickup batch")
    } finally {
      setBatchActionLoading("")
    }
  }

  async function handleRegenerateBatch() {
    if (!serviceDateInput) {
      setError("Pick a service date first.")
      setSuccess("")
      return
    }

    const confirmed = window.confirm(
      `Regenerate scheduled pickup jobs for ${serviceDateInput}? Existing scheduled jobs and related optimization outputs for that date will be rebuilt.`
    )
    if (!confirmed) return

    setBatchActionLoading("regenerate")
    setError("")
    setSuccess("")

    try {
      const result = await regeneratePickupBatch(serviceDateInput)
      setSuccess(
        `${result.inserted_count} scheduled pickup job regenerated for ${result.service_date}.`
      )
      await loadPickupJobs()
    } catch (err) {
      setError(err.message || "Failed to regenerate pickup batch")
    } finally {
      setBatchActionLoading("")
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Pick Up Data</h1>
            <p className="mt-1 text-sm text-slate-500">
              Daily operational pickup queue generated from pickup jobs. This data
              becomes the main input before entering the route optimization flow.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-500">Service Date</p>
            <input
              type="date"
              value={serviceDateInput}
              onChange={(event) => setServiceDateInput(event.target.value)}
              className="route-date-input mt-4 w-full rounded-[18px] border border-teal-200 bg-white px-4 py-3 text-lg font-semibold text-slate-900 shadow-sm outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
            />
          </div>

          <ActionTile
            title="Generate Jobs"
            description="Create scheduled pickup jobs for the selected service date."
            tone="teal"
          >
            <Button
              onClick={handleGenerateBatch}
              loading={batchActionLoading === "generate"}
              disabled={!serviceDateInput}
              className="bg-teal-600 text-white hover:bg-teal-700"
            >
              Generate Jobs
            </Button>
          </ActionTile>

          <ActionTile
            title="Regenerate Jobs"
            description="Rebuild scheduled pickup jobs and refresh related optimization results for this date."
          >
            <Button
              onClick={handleRegenerateBatch}
              loading={batchActionLoading === "regenerate"}
              disabled={!serviceDateInput}
              className="bg-slate-700 text-white hover:bg-slate-800"
            >
              Regenerate Jobs
            </Button>
          </ActionTile>

          <div className="rounded-[24px] bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-500">Selected Jobs</p>
            <p className="mt-2 text-3xl font-semibold text-slate-900">
              {selectedJobCodes.length}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Only pickup jobs with <span className="font-semibold">waiting</span> status can be sent.
            </p>
            <Button
              className="mt-4"
              loading={submitting}
              disabled={selectedJobCodes.length === 0}
              onClick={handleSendToOptimization}
            >
              Send to Optimization
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => (
            <StatCard key={item.label} label={item.label} value={item.value} />
          ))}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="grid gap-3 md:grid-cols-[minmax(0,420px)_auto] md:items-center">
            <Input
              placeholder="Search job code, node code, location, area, or status"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <div className="text-sm text-slate-500 md:text-right">
              Showing <span className="font-semibold text-slate-800">{filteredRows.length}</span> of{" "}
              <span className="font-semibold text-slate-800">{rows.length}</span> rows
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <div className="max-h-[620px] overflow-auto">
            <table className="w-full min-w-[1400px] text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-4">
                    <input
                      type="checkbox"
                      checked={allSelectableChecked}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                  </th>
                  <th className="px-5 py-4 font-semibold">Job Code</th>
                  <th className="px-5 py-4 font-semibold">Node Code</th>
                  <th className="px-5 py-4 font-semibold">Node Name</th>
                  <th className="px-5 py-4 font-semibold">Location</th>
                  <th className="px-5 py-4 font-semibold">Area</th>
                  <th className="px-5 py-4 font-semibold">Service Date</th>
                  <th className="px-5 py-4 font-semibold">Bags</th>
                  <th className="px-5 py-4 font-semibold">Request Status</th>
                  <th className="px-5 py-4 font-semibold">Optimization</th>
                  <th className="px-5 py-4 font-semibold">Priority</th>
                  <th className="px-5 py-4 font-semibold">Created</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading && (
                  <tr>
                    <td colSpan={12} className="px-5 py-12 text-center text-slate-400">
                      Loading pickup jobs...
                    </td>
                  </tr>
                )}

                {!loading && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-5 py-12 text-center text-slate-400">
                      No pickup jobs found for this filter.
                    </td>
                  </tr>
                )}

                {!loading &&
                  filteredRows.map((row) => {
                    const selectable = row.optimization_status === "waiting"

                    return (
                      <tr key={row.id}>
                        <td className="px-5 py-4">
                          <input
                            type="checkbox"
                            checked={selectedSet.has(row.job_code)}
                            disabled={!selectable}
                            onChange={() => toggleRow(row.job_code)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-40"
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
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}

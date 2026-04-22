import { useEffect, useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import ClusterOverviewMap from "../../components/maps/ClusterOverviewMap"
import Button from "../../components/ui/Button"
import Input from "../../components/ui/Input"
import { getPickupJobs, resetPickupBatch, validatePickupBatch } from "../../lib/pickupApi"
import {
  adjustCluster,
  createOptimizationRun,
  generateClusters,
  getOptimizationRun,
  getOptimizationStatus,
  runRouteOptimization,
} from "../../lib/routeApi"

function formatDateTime(value) {
  if (!value) return "-"
  return new Date(value).toLocaleString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  })
}

function minutesToText(value) {
  if (!value && value !== 0) return "-"
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function StatusBadge({ value }) {
  const tones = {
    idle: "bg-slate-100 text-slate-700",
    queued: "bg-slate-100 text-slate-700",
    running: "bg-amber-100 text-amber-700",
    clustering: "bg-sky-100 text-sky-700",
    clustered: "bg-teal-100 text-teal-700",
    optimizing: "bg-amber-100 text-amber-700",
    success: "bg-emerald-100 text-emerald-700",
    partial_success: "bg-sky-100 text-sky-700",
    optimized: "bg-emerald-100 text-emerald-700",
    adjusted: "bg-amber-100 text-amber-700",
    draft: "bg-slate-100 text-slate-700",
    pending_driver_confirmation: "bg-amber-100 text-amber-700",
    confirmed: "bg-emerald-100 text-emerald-700",
    in_progress: "bg-sky-100 text-sky-700",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${tones[value] || "bg-slate-100 text-slate-700"}`}>
      {(value || "-").replaceAll("_", " ")}
    </span>
  )
}

function SectionCard({ title, subtitle, children, className = "" }) {
  return (
    <div className={`rounded-[28px] bg-white p-6 shadow-[0_18px_50px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80 ${className}`}>
      <div className="border-l-4 border-teal-600 pl-4">
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="mt-5">{children}</div>
    </div>
  )
}

function StatCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200",
    teal: "border-teal-200",
    amber: "border-amber-200",
    emerald: "border-emerald-200",
  }

  return (
    <div className={`rounded-[24px] border bg-white p-5 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-[28px] font-semibold leading-none text-slate-900">{value}</p>
      {hint ? <p className="mt-2 text-sm text-slate-500">{hint}</p> : null}
    </div>
  )
}

function ActionTile({ step, title, description, children, tone = "primary" }) {
  const toneClass =
    tone === "secondary"
      ? "border-slate-200 bg-slate-50/80"
      : "border-teal-200 bg-white"

  return (
    <div className={`rounded-[24px] border p-4 shadow-sm ${toneClass}`}>
      {step ? (
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          {step}
        </p>
      ) : null}
      <p className="mt-2 text-lg font-semibold leading-7 text-slate-900">{title}</p>
      <div className="mt-3">{children}</div>
      <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
    </div>
  )
}

function MapStage({ selectedServiceDate, run, jobs, waitingJobs, validatedJobs }) {
  return (
    <SectionCard
      title="Map View"
      subtitle="Area utama ini disiapkan untuk visual route dan stop sequence saat integrasi map selesai."
    >
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-[20px] border border-slate-200 bg-slate-50 p-4 xl:col-span-1">
            <p className="text-xs uppercase tracking-[0.14em] text-slate-400">Current Run</p>
            <p className="mt-2 text-base font-semibold leading-6 text-slate-900">
              {run?.run_code || "No active run"}
            </p>
            <div className="mt-3">
              <StatusBadge value={run?.status || "idle"} />
            </div>
          </div>

          <div className="rounded-[20px] border border-emerald-200 bg-white p-4">
            <p className="text-sm text-slate-500">Validated Jobs</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{validatedJobs}</p>
            <p className="mt-1 text-sm text-slate-500">Ready for operational review</p>
          </div>

          <div className="rounded-[20px] border border-teal-200 bg-white p-4">
            <p className="text-sm text-slate-500">Waiting Jobs</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{waitingJobs}</p>
            <p className="mt-1 text-sm text-slate-500">Eligible for optimization run</p>
          </div>

          <div className="rounded-[20px] border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-500">Clusters</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{run?.total_clusters ?? 0}</p>
            <p className="mt-1 text-sm text-slate-500">Generated from the current run</p>
          </div>

          <div className="rounded-[20px] border border-amber-200 bg-white p-4">
            <p className="text-sm text-slate-500">Routes</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{run?.total_routes ?? 0}</p>
            <p className="mt-1 text-sm text-slate-500">Final GA route plans</p>
          </div>
        </div>

        <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white">
          <ClusterOverviewMap jobs={jobs} run={run} />
        </div>
      </div>
    </SectionCard>
  )
}

function AdjustClusterModal({ open, cluster, onClose, onSubmit, loading }) {
  const [action, setAction] = useState("reassign_vehicle")
  const [vehicleCode, setVehicleCode] = useState("")
  const [splitLabelA, setSplitLabelA] = useState("")
  const [splitLabelB, setSplitLabelB] = useState("")
  const [reason, setReason] = useState("")

  useEffect(() => {
    if (!open || !cluster) return
    setAction("reassign_vehicle")
    setVehicleCode(cluster.vehicle_code || "")
    setSplitLabelA(`${cluster.area_label} A`)
    setSplitLabelB(`${cluster.area_label} B`)
    setReason("")
  }, [open, cluster])

  if (!open || !cluster) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
      <div className="w-full max-w-3xl rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Adjust Cluster</h2>
            <p className="mt-1 text-sm text-slate-500">
              Review cluster capacity and apply an operational adjustment before final routing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Capacity review for <span className="font-semibold">{cluster.cluster_code}</span>:{" "}
          {cluster.total_bag_count} bags assigned, estimated load {cluster.estimated_capacity_usage}%,
          vehicle {cluster.vehicle_code || "-"}.
        </div>

        <div className="mt-6 space-y-4">
          <label className="flex items-start gap-3 rounded-2xl border border-slate-200 px-4 py-4">
            <input
              type="radio"
              checked={action === "reassign_vehicle"}
              onChange={() => setAction("reassign_vehicle")}
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1">
              <p className="font-semibold text-slate-900">Reassign Vehicle</p>
              <p className="mt-1 text-sm text-slate-500">Move this cluster to a different vehicle code.</p>
              {action === "reassign_vehicle" && (
                <Input
                  className="mt-4 rounded-xl border-gray-200 text-sm"
                  placeholder="Enter vehicle code, e.g. TRK-04"
                  value={vehicleCode}
                  onChange={(event) => setVehicleCode(event.target.value)}
                />
              )}
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-2xl border border-slate-200 px-4 py-4">
            <input
              type="radio"
              checked={action === "split_cluster"}
              onChange={() => setAction("split_cluster")}
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1">
              <p className="font-semibold text-slate-900">Split Cluster</p>
              <p className="mt-1 text-sm text-slate-500">Split this cluster into two labels before rerunning optimization.</p>
              {action === "split_cluster" && (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <Input
                    className="rounded-xl border-gray-200 text-sm"
                    placeholder="Split label A"
                    value={splitLabelA}
                    onChange={(event) => setSplitLabelA(event.target.value)}
                  />
                  <Input
                    className="rounded-xl border-gray-200 text-sm"
                    placeholder="Split label B"
                    value={splitLabelB}
                    onChange={(event) => setSplitLabelB(event.target.value)}
                  />
                </div>
              )}
            </div>
          </label>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">Reason</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Optional note for the adjustment log"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <div className="w-44">
            <Button
              onClick={() =>
                onSubmit({
                  action,
                  vehicle_code: action === "reassign_vehicle" ? vehicleCode || null : null,
                  split_label_a: action === "split_cluster" ? splitLabelA || null : null,
                  split_label_b: action === "split_cluster" ? splitLabelB || null : null,
                  reason: reason || null,
                })
              }
              loading={loading}
            >
              Apply Adjustment
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function RouteOptimizationPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [optimizationStatus, setOptimizationStatus] = useState(null)
  const [pickupJobs, setPickupJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [selectedServiceDate, setSelectedServiceDate] = useState(searchParams.get("date") || "")
  const [currentRun, setCurrentRun] = useState(null)
  const [actionLoading, setActionLoading] = useState("")
  const [adjustingCluster, setAdjustingCluster] = useState(null)
  const persistedRunId = searchParams.get("run")
  const currentSearchString = searchParams.toString()
  const isActiveRun = ["queued", "clustering", "optimizing"].includes(currentRun?.status || "")

  async function loadPageData() {
    setLoading(true)
    setError("")

    try {
      const [statusResult, jobsResult] = await Promise.all([
        getOptimizationStatus(),
        getPickupJobs(),
      ])

      setOptimizationStatus(statusResult)
      setPickupJobs(jobsResult)

      const firstDate = [...new Set(jobsResult.map((item) => item.service_date).filter(Boolean))].sort()[0]

      if (!selectedServiceDate) {
        setSelectedServiceDate(firstDate || "")
      }

      if (persistedRunId) {
        try {
          const persistedRun = await getOptimizationRun(persistedRunId)
          setCurrentRun(persistedRun)
          if (persistedRun?.service_date) {
            setSelectedServiceDate(persistedRun.service_date)
          }
        } catch (_err) {
          setCurrentRun(null)
        }
      } else if (statusResult?.latest_run) {
        const candidateDate = selectedServiceDate || firstDate || ""

        if (!candidateDate || statusResult.latest_run.service_date === candidateDate) {
          try {
            const latestRun = await getOptimizationRun(statusResult.latest_run.run_id)
            setCurrentRun(latestRun)
            if (latestRun?.service_date) {
              setSelectedServiceDate(latestRun.service_date)
            }
          } catch (_err) {
            setCurrentRun(null)
          }
        }
      }
    } catch (err) {
      setError(err.message || "Failed to load route optimization data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPageData()
  }, [])

  useEffect(() => {
    if (!currentRun?.run_id || !isActiveRun) return undefined

    const intervalId = window.setInterval(async () => {
      try {
        const [refreshedRun, refreshedStatus] = await Promise.all([
          getOptimizationRun(currentRun.run_id),
          getOptimizationStatus(),
        ])
        setCurrentRun(refreshedRun)
        setOptimizationStatus(refreshedStatus)
      } catch (_err) {
        // Keep polling silent during transient backend hiccups.
      }
    }, 3000)

    return () => window.clearInterval(intervalId)
  }, [currentRun?.run_id, isActiveRun])

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams)

    if (selectedServiceDate) {
      nextParams.set("date", selectedServiceDate)
    } else {
      nextParams.delete("date")
    }

    if (currentRun?.run_id) {
      nextParams.set("run", currentRun.run_id)
    } else {
      nextParams.delete("run")
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true })
    }
  }, [currentRun?.run_id, searchParams, selectedServiceDate, setSearchParams])

  const serviceDateOptions = useMemo(
    () => [...new Set(pickupJobs.map((item) => item.service_date).filter(Boolean))].sort(),
    [pickupJobs]
  )

  const batchJobs = useMemo(
    () => pickupJobs.filter((item) => item.service_date === selectedServiceDate),
    [pickupJobs, selectedServiceDate]
  )

  const waitingJobs = useMemo(
    () => batchJobs.filter((item) => item.optimization_status === "waiting"),
    [batchJobs]
  )

  const draftJobs = useMemo(
    () => batchJobs.filter((item) => item.request_status === "draft"),
    [batchJobs]
  )

  const validatedJobs = useMemo(
    () => batchJobs.filter((item) => item.request_status === "validated"),
    [batchJobs]
  )

  async function handleCreateRunAndGenerateClusters() {
    if (!selectedServiceDate) {
      setError("Select a service date first before generating clusters.")
      return
    }

    if (waitingJobs.length === 0) {
      setError("There are no waiting pickup jobs available for the selected service date.")
      return
    }

    setActionLoading("clusters")
    setError("")
    setSuccess("")

    try {
      const run = await createOptimizationRun({
        service_date: selectedServiceDate,
        trigger_type: "manual",
        job_codes: waitingJobs.map((job) => job.job_code),
        force_run: false,
      })

      const queuedRun = await generateClusters(run.run_id)
      setCurrentRun(queuedRun)
      setSuccess(`Cluster generation started for ${queuedRun.total_jobs} pickup jobs. The page will refresh automatically.`)
      const refreshedStatus = await getOptimizationStatus()
      setOptimizationStatus(refreshedStatus)
    } catch (err) {
      setError(err.message || "Failed to generate clusters")
    } finally {
      setActionLoading("")
    }
  }

  async function handleRunOptimization() {
    if (!currentRun?.run_id) {
      setError("Generate clusters first before running route optimization.")
      return
    }

    setActionLoading("optimize")
    setError("")
    setSuccess("")

    try {
      const optimizingRun = await runRouteOptimization(currentRun.run_id)
      setCurrentRun(optimizingRun)
      setSuccess("Route optimization started. We'll keep refreshing this run until the final result is ready.")
      const refreshedStatus = await getOptimizationStatus()
      setOptimizationStatus(refreshedStatus)
    } catch (err) {
      setError(err.message || "Failed to run route optimization")
    } finally {
      setActionLoading("")
    }
  }

  async function handleRefreshCurrentRun() {
    if (!currentRun?.run_id) {
      await loadPageData()
      return
    }

    setActionLoading("refresh")
    setError("")

    try {
      const refreshedRun = await getOptimizationRun(currentRun.run_id)
      const refreshedStatus = await getOptimizationStatus()
      setCurrentRun(refreshedRun)
      setOptimizationStatus(refreshedStatus)
    } catch (err) {
      setError(err.message || "Failed to refresh optimization run")
    } finally {
      setActionLoading("")
    }
  }

  async function handleResetBatch() {
    if (!selectedServiceDate) {
      setError("Select a service date first before resetting the batch.")
      return
    }

    const confirmed = window.confirm(
      `Reset all pickup jobs for ${selectedServiceDate} back to waiting so the batch can be optimized again?`
    )
    if (!confirmed) return

    setActionLoading("reset")
    setError("")
    setSuccess("")

    try {
      const result = await resetPickupBatch(selectedServiceDate)
      setCurrentRun(null)
      setSuccess(`${result.total_queued} pickup jobs were reset to waiting for ${selectedServiceDate}.`)
      await loadPageData()
    } catch (err) {
      setError(err.message || "Failed to reset pickup batch")
    } finally {
      setActionLoading("")
    }
  }

  async function handleValidateBatch() {
    if (!selectedServiceDate) {
      setError("Select a service date first before validating the batch.")
      return
    }

    if (draftJobs.length === 0) {
      setError("All pickup jobs in this batch are already validated.")
      return
    }

    const confirmed = window.confirm(
      `Validate all draft pickup jobs for ${selectedServiceDate} so this batch is ready for operations review?`
    )
    if (!confirmed) return

    setActionLoading("validate")
    setError("")
    setSuccess("")

    try {
      const result = await validatePickupBatch(selectedServiceDate)
      setSuccess(`${result.total_queued} pickup jobs were updated to validated for ${selectedServiceDate}.`)
      await loadPageData()
    } catch (err) {
      setError(err.message || "Failed to validate pickup batch")
    } finally {
      setActionLoading("")
    }
  }

  async function handleAdjustCluster(payload) {
    if (!adjustingCluster) return

    setActionLoading("adjust")
    setError("")
    setSuccess("")

    try {
      await adjustCluster(adjustingCluster.cluster_id, payload)
      const refreshedRun = await getOptimizationRun(currentRun.run_id)
      setCurrentRun(refreshedRun)
      setSuccess(`Adjustment applied to ${adjustingCluster.cluster_code}.`)
      setAdjustingCluster(null)
    } catch (err) {
      setError(err.message || "Failed to adjust cluster")
    } finally {
      setActionLoading("")
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <SectionCard
          title="Route Optimization"
          subtitle="Prepare one service date at a time, validate the batch, then generate cluster and route results for operations review."
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)]">
            <div className="flex flex-wrap gap-4">
              <div className="min-w-[180px] rounded-[24px] border border-teal-200 bg-teal-50/40 px-5 py-4">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Selected Date</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">{selectedServiceDate || "-"}</p>
              </div>
              <div className="min-w-[220px] rounded-[24px] border border-slate-200 bg-white px-5 py-4">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-400">Current Run</p>
                <p className="mt-2 text-xl font-semibold text-slate-900">{currentRun?.run_code || "No active run"}</p>
                <div className="mt-3">
                  <StatusBadge value={currentRun?.status || "idle"} />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard
                label="Waiting Jobs"
                value={waitingJobs.length}
                hint={selectedServiceDate ? `Ready to optimize for ${selectedServiceDate}` : "Select a service date first"}
                tone="teal"
              />
              <StatCard
                label="Validated Jobs"
                value={validatedJobs.length}
                hint={`${draftJobs.length} draft jobs remaining`}
                tone="emerald"
              />
              <StatCard
                label="Clusters"
                value={currentRun?.total_clusters ?? 0}
                hint="Generated from the current run"
                tone="slate"
              />
              <StatCard
                label="Routes"
                value={currentRun?.total_routes ?? 0}
                hint={currentRun?.optimization_summary?.total_distance_km ? `${currentRun.optimization_summary.total_distance_km} km total distance` : "Route plan not finalized yet"}
                tone="amber"
              />
            </div>
          </div>
        </SectionCard>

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

        <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
          <SectionCard
            title="Optimization Status"
            subtitle="Quick status panel for the selected batch and scheduler."
            className="xl:sticky xl:top-6 xl:self-start"
          >
            {loading ? (
              <div className="space-y-3">
                <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
                <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-[24px] bg-slate-50 p-5">
                  <p className="text-sm text-slate-500">Next Scheduled Run</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900">{formatDateTime(optimizationStatus?.next_run_at)}</p>
                </div>
                <div className="rounded-[24px] bg-slate-50 p-5">
                  <p className="text-sm text-slate-500">Batch Window</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900">
                    Every {optimizationStatus?.batch_window_minutes || 0} minutes
                  </p>
                </div>
                <div className="rounded-[24px] bg-slate-50 p-5">
                  <p className="text-sm text-slate-500">Pending Jobs</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900">{optimizationStatus?.pending_jobs ?? 0}</p>
                  <div className="mt-3">
                    <StatusBadge value={optimizationStatus?.run_status || "idle"} />
                  </div>
                </div>
                <div className="rounded-[24px] border border-dashed border-slate-200 p-5">
                  <p className="text-sm font-medium text-slate-700">Recommended Flow</p>
                  <ol className="mt-3 space-y-2 text-sm text-slate-500">
                    <li>1. Select one service date.</li>
                    <li>2. Validate the batch if draft jobs still exist.</li>
                    <li>3. Generate clusters for the selected batch.</li>
                    <li>4. Run route optimization after clustering is ready.</li>
                  </ol>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Action Control Panel"
            subtitle="Follow the main preparation steps from left to right, then use the support actions when needed."
          >
            <div className="space-y-6">
              <div className="grid gap-5 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:items-start">
                <div className="rounded-[24px] border border-teal-200 bg-teal-50/40 p-5">
                  <label className="block text-sm font-semibold uppercase tracking-[0.14em] text-teal-800">Service Date</label>
                  <div className="mt-4">
                    <input
                      type="date"
                      list="route-service-date-options"
                      value={selectedServiceDate}
                      onChange={(event) => {
                        setSelectedServiceDate(event.target.value)
                        setCurrentRun(null)
                      }}
                      className="route-date-input w-full rounded-[20px] border border-teal-200 bg-white px-4 py-4 text-lg font-semibold text-slate-900 shadow-sm outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-100"
                    />
                    <datalist id="route-service-date-options">
                      {serviceDateOptions.map((option) => (
                        <option key={option} value={option} />
                      ))}
                    </datalist>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    Pilih tanggal batch harian yang mau kamu review, cluster, atau rerun.
                  </p>
                </div>

                <div className="rounded-[24px] border border-slate-200 bg-slate-50/70 p-5">
                  <p className="text-sm font-semibold text-slate-900">Quick Batch Summary</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-[20px] bg-white p-4 ring-1 ring-slate-200">
                      <p className="text-xs uppercase tracking-[0.14em] text-slate-400">Waiting</p>
                      <p className="mt-2 text-2xl font-semibold text-slate-900">{waitingJobs.length}</p>
                    </div>
                    <div className="rounded-[20px] bg-white p-4 ring-1 ring-slate-200">
                      <p className="text-xs uppercase tracking-[0.14em] text-slate-400">Validated</p>
                      <p className="mt-2 text-2xl font-semibold text-slate-900">{validatedJobs.length}</p>
                    </div>
                    <div className="rounded-[20px] bg-white p-4 ring-1 ring-slate-200">
                      <p className="text-xs uppercase tracking-[0.14em] text-slate-400">Current Status</p>
                      <div className="mt-3">
                        <StatusBadge value={currentRun?.status || "idle"} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 xl:grid-cols-3">
                <ActionTile
                  step="Step 1"
                  title="Validate Batch"
                  description="Confirm draft jobs so the selected batch is ready for route preparation."
                >
                  <Button
                    onClick={handleValidateBatch}
                    loading={actionLoading === "validate"}
                    disabled={!selectedServiceDate || draftJobs.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    Validate Batch
                  </Button>
                </ActionTile>

                <ActionTile
                  step="Step 2"
                  title="Generate Clusters"
                  description="Create a fresh run and group waiting jobs into clusters for review."
                >
                  <Button
                    onClick={handleCreateRunAndGenerateClusters}
                    loading={actionLoading === "clusters"}
                    disabled={!selectedServiceDate || waitingJobs.length === 0 || isActiveRun}
                  >
                    Generate Clusters
                  </Button>
                </ActionTile>

                <ActionTile
                  step="Step 3"
                  title="Run Route Optimization"
                  description="Finalize route order with the GA engine after clustering is complete."
                >
                  <Button
                    onClick={handleRunOptimization}
                    loading={actionLoading === "optimize"}
                    disabled={!currentRun?.clusters?.length || isActiveRun}
                  >
                    Run Route Optimization
                  </Button>
                </ActionTile>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <ActionTile
                  tone="secondary"
                  title="Refresh Run"
                  description="Reload the latest persisted run state from the backend."
                >
                  <Button
                    onClick={handleRefreshCurrentRun}
                    loading={actionLoading === "refresh"}
                    className="bg-slate-700 hover:bg-slate-800"
                  >
                    Refresh Run
                  </Button>
                </ActionTile>

                <ActionTile
                  tone="secondary"
                  title="Reset Batch"
                  description="Return the selected batch to waiting so you can rerun the preparation flow."
                >
                  <Button
                    onClick={handleResetBatch}
                    loading={actionLoading === "reset"}
                    className="bg-rose-600 hover:bg-rose-700"
                  >
                    Reset Batch
                  </Button>
                </ActionTile>
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
          <SectionCard
            title="Batch Pickup Overview"
            subtitle="Review the selected daily batch and make sure request and optimization statuses are aligned."
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Selected Service Date</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{selectedServiceDate || "-"}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Batch Health</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{validatedJobs.length}/{batchJobs.length} validated</p>
                </div>
              </div>

              <div className="max-h-[460px] overflow-auto rounded-2xl border border-slate-100">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Job Code</th>
                      <th className="px-4 py-3 font-semibold">Node</th>
                      <th className="px-4 py-3 font-semibold">Area</th>
                      <th className="px-4 py-3 font-semibold">Bags</th>
                      <th className="px-4 py-3 font-semibold">Request</th>
                      <th className="px-4 py-3 font-semibold">Optimization</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {batchJobs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                          No pickup jobs found for this service date.
                        </td>
                      </tr>
                    )}
                    {batchJobs.map((job) => (
                      <tr key={job.job_code}>
                        <td className="px-4 py-3 font-medium text-slate-900">{job.job_code}</td>
                        <td className="px-4 py-3">{job.node_code}</td>
                        <td className="px-4 py-3">{job.service_area || "-"}</td>
                        <td className="px-4 py-3">{job.estimated_bag_count}</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={job.request_status} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={job.optimization_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </SectionCard>

          <MapStage
            selectedServiceDate={selectedServiceDate}
            run={currentRun}
            jobs={batchJobs}
            waitingJobs={waitingJobs.length}
            validatedJobs={validatedJobs.length}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <SectionCard
            title="Cluster Result Table"
            subtitle="Detailed cluster review stays below the map so the page keeps an overview-first workflow."
          >
            <div className="max-h-[420px] overflow-auto rounded-2xl border border-slate-100">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Cluster</th>
                    <th className="px-4 py-3 font-semibold">Area</th>
                    <th className="px-4 py-3 font-semibold">Total Jobs</th>
                    <th className="px-4 py-3 font-semibold">Vehicle</th>
                    <th className="px-4 py-3 font-semibold">Capacity</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {(currentRun?.clusters || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Generate clusters to review capacity distribution.
                      </td>
                    </tr>
                  )}
                  {(currentRun?.clusters || []).map((cluster) => (
                    <tr key={cluster.cluster_id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{cluster.cluster_code}</td>
                      <td className="px-4 py-3">{cluster.area_label}</td>
                      <td className="px-4 py-3">{cluster.total_jobs}</td>
                      <td className="px-4 py-3">{cluster.vehicle_code || "-"}</td>
                      <td className="px-4 py-3">{cluster.estimated_capacity_usage}%</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={cluster.cluster_status} />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setAdjustingCluster(cluster)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Adjust
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard
            title="GA Table Result"
            subtitle="Route table stays with the detailed review section after the map overview."
          >
            <div className="max-h-[420px] overflow-auto rounded-2xl border border-slate-100">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Route</th>
                    <th className="px-4 py-3 font-semibold">Vehicle</th>
                    <th className="px-4 py-3 font-semibold">Distance</th>
                    <th className="px-4 py-3 font-semibold">Time</th>
                    <th className="px-4 py-3 font-semibold">Fuel</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {(currentRun?.routes || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Run route optimization after clustering to see route summaries.
                      </td>
                    </tr>
                  )}
                  {(currentRun?.routes || []).map((route) => (
                    <tr key={route.route_id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{route.route_code}</td>
                      <td className="px-4 py-3">{route.vehicle_code || "-"}</td>
                      <td className="px-4 py-3">{route.total_distance_km} km</td>
                      <td className="px-4 py-3">{minutesToText(route.estimated_duration_min)}</td>
                      <td className="px-4 py-3">{route.estimated_fuel_l} L</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={route.route_status} />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/admin/route/${route.route_id}${currentSearchString ? `?${currentSearchString}` : ""}`
                            )
                          }
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          View Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>

      <AdjustClusterModal
        open={Boolean(adjustingCluster)}
        cluster={adjustingCluster}
        onClose={() => setAdjustingCluster(null)}
        onSubmit={handleAdjustCluster}
        loading={actionLoading === "adjust"}
      />
    </AdminLayout>
  )
}

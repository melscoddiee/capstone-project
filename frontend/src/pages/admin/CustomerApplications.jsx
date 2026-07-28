import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import AdminLayout from "../../components/layout/AdminLayout"
import Button from "../../components/ui/Button"
import ErrorAlert from "../../components/ui/ErrorAlert"
import Input from "../../components/ui/Input"
import Select from "../../components/ui/Select"
import { usePreferences } from "../../hooks/usePreferences"
import {
  approveAdminServiceApplication,
  confirmAdminServiceApplicationManualPayment,
  getAdminServiceApplicationDetail,
  getAdminServiceApplications,
  rejectAdminServiceApplication,
  retryAdminServiceApplicationMayarInvoice,
} from "../../lib/serviceRegistrationApi"

const PACKAGE_LABELS = {
  none: "None",
  medium_40l: "Non-organic Set M",
  large_120l: "Non-organic Set L",
  extra_large_200l: "Non-organic Set XL",
  bucket_1: "Organic 30L",
  bucket_2: "Organic 40L",
  bucket_3: "Organic 60L",
  bucket_4: "Organic 80L",
  bucket_5: "Organic 100L",
}

function formatMoney(value, locale) {
  const numeric = Number(value || 0)
  return `Rp ${new Intl.NumberFormat(locale).format(numeric)}`
}

function formatDateTime(value, locale) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "-"
  return date.toLocaleString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatStatus(value, t) {
  if (!value) return "-"
  return t(`status.${value}`, String(value).replaceAll("_", " "))
}

function statusTone(value) {
  if (["paid", "active", "auto_approved", "passed", true].includes(value)) return "emerald"
  if (["unpaid", "pending_payment", "pending_application", "pending_confirmation"].includes(value)) return "amber"
  if (["needs_review", "failed", "cancelled"].includes(value)) return "rose"
  return "slate"
}

function StatusBadge({ value }) {
  const { t } = usePreferences()
  const tone = statusTone(value)
  const toneClass = {
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/14 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-400/14 dark:text-amber-200",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-400/14 dark:text-rose-200",
    slate: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  }

  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${toneClass[tone]}`}>
      {formatStatus(value, t)}
    </span>
  )
}

function StatCard({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10">
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">{value}</p>
      <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
    </div>
  )
}

function packageSummary(row) {
  const parts = []
  if (row?.non_organic_package && row.non_organic_package !== "none") {
    parts.push(PACKAGE_LABELS[row.non_organic_package] || row.non_organic_package)
  }
  if (row?.organic_package && row.organic_package !== "none") {
    parts.push(PACKAGE_LABELS[row.organic_package] || row.organic_package)
  }
  return parts.length ? parts.join(" + ") : "-"
}

function pickupDays(row, t) {
  const days = row?.pickup_schedule_days?.length ? row.pickup_schedule_days : row?.pickup_day_preferences || [row?.pickup_day]
  return days.filter(Boolean).map((day) => t(`day.${day}`, day)).join(", ") || "-"
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-b-0 dark:border-white/10">
      <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="max-w-[60%] text-right text-sm font-semibold text-slate-900 dark:text-white">{value || "-"}</dd>
    </div>
  )
}

function LoadingBlock() {
  return (
    <div className="grid gap-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-white/8" />
      ))}
    </div>
  )
}

export default function CustomerApplications() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"
  const [rows, setRows] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [paymentFilter, setPaymentFilter] = useState("all")
  const [subscriptionFilter, setSubscriptionFilter] = useState("all")
  const [actionNote, setActionNote] = useState("")
  const [actionLoading, setActionLoading] = useState("")
  const [actionMessage, setActionMessage] = useState("")

  const loadRows = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const data = await getAdminServiceApplications()
      setRows(data)
      setSelectedId((current) => current || data[0]?.id || null)
    } catch (err) {
      setError(err.message || t("customer_applications.load_failed", "Failed to load customer applications."))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadRows()
  }, [loadRows])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }

    let active = true
    setDetailLoading(true)
    getAdminServiceApplicationDetail(selectedId)
      .then((data) => {
        if (active) setDetail(data)
      })
      .catch(() => {
        if (active) setDetail(null)
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })

    return () => {
      active = false
    }
  }, [selectedId])

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesSearch = !needle || [
        row.application_code,
        row.customer_name,
        row.email,
        row.phone,
        row.service_area,
        row.pickup_node?.node_code,
      ].some((value) => String(value || "").toLowerCase().includes(needle))
      const matchesPayment = paymentFilter === "all" || row.payment_status === paymentFilter
      const matchesSubscription = subscriptionFilter === "all" || row.subscription_status === subscriptionFilter
      return matchesSearch && matchesPayment && matchesSubscription
    })
  }, [paymentFilter, query, rows, subscriptionFilter])

  useEffect(() => {
    if (!filteredRows.length) {
      setSelectedId(null)
      return
    }
    if (!filteredRows.some((row) => row.id === selectedId)) {
      setSelectedId(filteredRows[0].id)
    }
  }, [filteredRows, selectedId])

  const stats = useMemo(() => {
    const paid = rows.filter((row) => row.payment_status === "paid").length
    const pending = rows.filter((row) => row.payment_status !== "paid").length
    const active = rows.filter((row) => row.subscription_status === "active").length
    const needsReview = rows.filter((row) => row.status === "needs_review").length
    return { paid, pending, active, needsReview }
  }, [rows])

  const selectedRow = detail || rows.find((row) => row.id === selectedId)
  const canApprove = selectedRow && selectedRow.status !== "auto_approved" && selectedRow.status !== "rejected"
  const canReject = selectedRow && selectedRow.status !== "rejected" && selectedRow.payment_status !== "paid"
  const canConfirmManualPayment =
    selectedRow &&
    selectedRow.status === "auto_approved" &&
    selectedRow.payment_status !== "paid" &&
    selectedRow.pickup_node_id
  const canRetryInvoice =
    selectedRow &&
    selectedRow.status === "auto_approved" &&
    selectedRow.subscription_status === "pending_payment" &&
    selectedRow.payment_status !== "paid"
  const hasAdminActions = Boolean(canApprove || canReject || canConfirmManualPayment || canRetryInvoice)
  const isActivePaidApplication =
    selectedRow?.payment_status === "paid" && selectedRow?.subscription_status === "active"

  async function runAdminAction(actionKey, actionFn, successMessage) {
    if (!selectedRow?.id) return
    setActionLoading(actionKey)
    setActionMessage("")
    setError("")
    try {
      const updated = await actionFn(selectedRow.id, actionNote.trim())
      if (updated) {
        setDetail(updated)
        setRows((currentRows) => currentRows.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)))
      }
      setActionNote("")
      setActionMessage(successMessage)
      await loadRows()
    } catch (err) {
      setError(err.message || t("customer_applications.action_failed", "Failed to run admin action."))
    } finally {
      setActionLoading("")
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="rounded-[26px] bg-white p-6 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.24em] text-teal-600 dark:text-teal-200">
                {t("customer_applications.eyebrow", "Customer Intake")}
              </p>
              <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">
                {t("customer_applications.title", "Customer Applications")}
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("customer_applications.subtitle", "Review paid customers, pickup node creation, and schedule readiness before the data flows into Pickup Data.")}
              </p>
            </div>
            <div className="w-36">
              <Button onClick={loadRows} loading={loading}>
                {t("common.refresh", "Refresh")}
              </Button>
            </div>
          </div>
        </div>

        <ErrorAlert message={error} onRefresh={loadRows} />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t("customer_applications.paid_customers", "Paid Customers")} value={stats.paid} hint={t("customer_applications.paid_customers_hint", "Ready for active pickup schedule generation.")} />
          <StatCard label={t("customer_applications.pending_payment", "Pending Payment")} value={stats.pending} hint={t("customer_applications.pending_payment_hint", "Waiting invoice payment or manual review.")} />
          <StatCard label={t("customer_applications.active_plans", "Active Plans")} value={stats.active} hint={t("customer_applications.active_plans_hint", "Subscription has been activated.")} />
          <StatCard label={t("customer_applications.needs_review", "Needs Review")} value={stats.needsReview} hint={t("customer_applications.needs_review_hint", "Operational team must check before pickup master data is created.")} />
        </div>

        <div className="rounded-[26px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10">
          <div className="grid gap-3 lg:grid-cols-[1fr_220px_220px]">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("customer_applications.search_placeholder", "Search customer, email, application code, pickup node, or area")}
              className="rounded-2xl border-slate-200 text-sm"
            />
            <Select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
              className="rounded-2xl border-slate-200 text-sm"
            >
              <option value="all">{t("customer_applications.all_payments", "All payments")}</option>
              <option value="paid">{t("status.paid", "Paid")}</option>
              <option value="unpaid">{t("status.unpaid", "Unpaid")}</option>
              <option value="pending_confirmation">{t("status.pending_confirmation", "Pending confirmation")}</option>
            </Select>
            <Select
              value={subscriptionFilter}
              onChange={(event) => setSubscriptionFilter(event.target.value)}
              className="rounded-2xl border-slate-200 text-sm"
            >
              <option value="all">{t("customer_applications.all_subscriptions", "All subscriptions")}</option>
              <option value="active">{t("status.active", "Active")}</option>
              <option value="pending_payment">{t("status.pending_payment", "Pending payment")}</option>
              <option value="pending_application">{t("status.pending_application", "Pending application")}</option>
            </Select>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(360px,0.7fr)]">
          <div className="rounded-[26px] bg-white shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10">
            <div className="border-b border-slate-100 px-5 py-4 dark:border-white/10">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t("customer_applications.queue", "Application Queue")}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {t("customer_applications.records_shown", "{shown} of {total} records shown.", { shown: filteredRows.length, total: rows.length })}
              </p>
            </div>

            <div className="p-4">
              {loading ? (
                <LoadingBlock />
              ) : filteredRows.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      <tr>
                        <th className="px-3 py-3 font-semibold">{t("common.customer", "Customer")}</th>
                        <th className="px-3 py-3 font-semibold">{t("customer_applications.plan", "Plan")}</th>
                        <th className="px-3 py-3 font-semibold">{t("customer_applications.payment", "Payment")}</th>
                        <th className="px-3 py-3 font-semibold">{t("customer_applications.schedule", "Schedule")}</th>
                        <th className="px-3 py-3 font-semibold">{t("common.amount", "Amount")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                      {filteredRows.map((row) => (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedId(row.id)}
                          className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/5 ${
                            selectedId === row.id ? "bg-teal-50/80 dark:bg-teal-400/10" : ""
                          }`}
                        >
                          <td className="px-3 py-4 align-top">
                            <p className="font-semibold text-slate-900 dark:text-white">{row.customer_name || "-"}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{row.application_code}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{row.email || row.phone || "-"}</p>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">{packageSummary(row)}</p>
                            <p className="mt-1 text-xs capitalize text-slate-500 dark:text-slate-400">
                              {formatStatus(row.customer_type, t)} | {row.service_area || "-"}
                            </p>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <div className="space-y-2">
                              <StatusBadge value={row.payment_status} />
                              <StatusBadge value={row.subscription_status} />
                            </div>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <p className="font-semibold text-slate-800 dark:text-slate-100">
                              {row.pickup_node?.node_code || "-"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{pickupDays(row, t)}</p>
                          </td>
                          <td className="px-3 py-4 align-top font-semibold text-slate-900 dark:text-white">
                            {formatMoney(row.payment_amount_idr, locale)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                  {t("customer_applications.no_match", "No customer applications match the current filter.")}
                </div>
              )}
            </div>
          </div>

          <aside className="rounded-[26px] bg-white p-5 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-950 dark:ring-white/10">
            {detailLoading ? (
              <LoadingBlock />
            ) : selectedRow ? (
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-200">
                    {t("customer_applications.selected", "Selected Application")}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                    {selectedRow.customer_name || "-"}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{selectedRow.application_code}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <StatusBadge value={selectedRow.status} />
                  <StatusBadge value={selectedRow.payment_status} />
                  <StatusBadge value={selectedRow.subscription_status} />
                </div>

                <div className="rounded-2xl border border-slate-100 p-4 dark:border-white/10">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {hasAdminActions ? t("customer_applications.admin_actions", "Admin Actions") : t("customer_applications.application_status", "Application Status")}
                  </h3>
                  {actionMessage ? (
                    <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-200">
                      {actionMessage}
                    </p>
                  ) : null}
                  {hasAdminActions ? (
                    <>
                      <textarea
                        value={actionNote}
                        onChange={(event) => setActionNote(event.target.value)}
                        rows={3}
                        placeholder={t("customer_applications.audit_note_placeholder", "Audit note for approval, rejection, or manual payment")}
                        className="mt-3 w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-teal-400/20"
                      />
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {canApprove ? (
                          <Button
                            onClick={() =>
                              runAdminAction("approve", approveAdminServiceApplication, t("customer_applications.approved_message", "Application approved and prepared for payment."))
                            }
                            loading={actionLoading === "approve"}
                            disabled={Boolean(actionLoading)}
                            className="rounded-2xl py-2.5 text-sm"
                          >
                            {t("common.approve", "Approve")}
                          </Button>
                        ) : null}
                        {canReject ? (
                          <Button
                            onClick={() =>
                              runAdminAction("reject", rejectAdminServiceApplication, t("customer_applications.rejected_message", "Application rejected."))
                            }
                            loading={actionLoading === "reject"}
                            disabled={Boolean(actionLoading)}
                            className="rounded-2xl bg-rose-600 py-2.5 text-sm hover:bg-rose-700"
                          >
                            {t("common.reject", "Reject")}
                          </Button>
                        ) : null}
                        {canConfirmManualPayment ? (
                          <Button
                            onClick={() =>
                              runAdminAction(
                                "manual-payment",
                                confirmAdminServiceApplicationManualPayment,
                                t("customer_applications.manual_payment_message", "Manual payment confirmed and pickup schedule activated.")
                              )
                            }
                            loading={actionLoading === "manual-payment"}
                            disabled={Boolean(actionLoading)}
                            className="rounded-2xl bg-emerald-600 py-2.5 text-sm hover:bg-emerald-700"
                          >
                            {t("customer_applications.confirm_manual_payment", "Confirm Manual Payment")}
                          </Button>
                        ) : null}
                        {canRetryInvoice ? (
                          <Button
                            onClick={() =>
                              runAdminAction(
                                "retry-invoice",
                                (applicationId) => retryAdminServiceApplicationMayarInvoice(applicationId),
                                t("customer_applications.invoice_recreated", "Mayar invoice recreated.")
                              )
                            }
                            loading={actionLoading === "retry-invoice"}
                            disabled={Boolean(actionLoading)}
                            className="rounded-2xl bg-slate-800 py-2.5 text-sm hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600"
                          >
                            {t("customer_applications.retry_invoice", "Retry Mayar Invoice")}
                          </Button>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600 dark:bg-white/6 dark:text-slate-300">
                      {isActivePaidApplication
                        ? t("customer_applications.active_no_action", "This application is already paid and active. No admin action is required; continue to pickup schedules or pickup data for operational follow-up.")
                        : t("customer_applications.no_action", "No manual admin action is available for the current application status.")}
                    </div>
                  )}
                </div>

                <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                  <InfoRow label={t("customer_applications.plan", "Plan")} value={packageSummary(selectedRow)} />
                  <InfoRow label={t("customer_applications.duration", "Duration")} value={t("customer_applications.months", "{count} months", { count: selectedRow.subscription_months || 6 })} />
                  <InfoRow label={t("common.amount", "Amount")} value={formatMoney(selectedRow.payment_amount_idr, locale)} />
                  <InfoRow label={t("common.submitted", "Submitted")} value={formatDateTime(selectedRow.submitted_at, locale)} />
                  <InfoRow label={t("customer_applications.paid_at", "Paid at")} value={formatDateTime(selectedRow.paid_at, locale)} />
                  <InfoRow label={t("customer_applications.pickup_node", "Pickup node")} value={selectedRow.pickup_node?.node_code || "-"} />
                  <InfoRow label={t("customer_applications.pickup_days", "Pickup days")} value={pickupDays(selectedRow, t)} />
                  <InfoRow label={t("customer_applications.active_schedules", "Active schedules")} value={String(selectedRow.pickup_schedule_active_count ?? 0)} />
                </dl>

                <div className="grid gap-3">
                  <Link
                    to="/admin/pickup-schedules"
                    className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                  >
                    {t("customer_applications.view_schedules", "View Pickup Schedules")}
                  </Link>
                  <Link
                    to="/admin/pickup"
                    className="inline-flex items-center justify-center rounded-2xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
                  >
                    {t("customer_applications.continue_pickup", "Continue to Pickup Data")}
                  </Link>
                </div>

                {selectedRow.payment_events?.length ? (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t("customer_applications.payment_events", "Payment Events")}</h3>
                    <div className="mt-3 space-y-2">
                      {selectedRow.payment_events.slice(0, 4).map((event) => (
                        <div
                          key={event.id}
                          className="rounded-2xl border border-slate-100 p-3 text-sm dark:border-white/10"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatStatus(event.event_type, t)}
                            </span>
                            <StatusBadge value={event.processing_status} />
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {formatDateTime(event.received_at, locale)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                {t("customer_applications.select_prompt", "Select an application to inspect operational readiness.")}
              </div>
            )}
          </aside>
        </div>
      </div>
    </AdminLayout>
  )
}

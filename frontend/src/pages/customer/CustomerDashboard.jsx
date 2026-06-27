import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { createCustomerServicePayment, getCustomerServiceOverview } from "../../lib/serviceRegistrationApi"
import { customerMenu } from "./customerNavigation"

function StatusCard({ title, value, helper, tone = "slate" }) {
  const toneClass = {
    teal: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/20 dark:bg-teal-500/10 dark:text-teal-100",
    amber: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100",
    slate: "border-slate-200 bg-white text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100",
  }[tone]

  return (
    <div className={`rounded-xl border p-5 shadow-sm ${toneClass}`}>
      <p className="text-sm font-semibold opacity-75">{title}</p>
      <p className="mt-3 text-2xl font-bold capitalize">{String(value || "-").replace(/_/g, " ")}</p>
      {helper ? <p className="mt-2 text-sm opacity-75">{helper}</p> : null}
    </div>
  )
}

function formatPackage(value) {
  return String(value || "none").replace(/_/g, " ")
}

function formatPickupDays(value) {
  const days = Array.isArray(value) && value.length ? value : []
  return days.length ? days.map((day) => String(day).replace(/_/g, " ")).join(", ") : "-"
}

function nextPickupHelper(nextPickup) {
  if (!nextPickup) return "Available after activation"
  if (nextPickup.source === "pickup_schedule") return "Calculated from active pickup schedule"
  return nextPickup.optimization_status ? String(nextPickup.optimization_status).replace(/_/g, " ") : "Scheduled pickup job"
}

function nextPickupDescription(nextPickup) {
  if (!nextPickup) return "Pickup jobs are generated after service activation."
  if (nextPickup.job_code) return nextPickup.job_code
  if (nextPickup.source === "pickup_schedule") return "Pickup job is not generated yet, but your active schedule is visible."
  return "Pickup job is being prepared."
}

function formatMobileDate(value, fallback = "-") {
  if (!value) return fallback
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatMobileDay(value) {
  if (!value) return "Jadwal menunggu aktivasi"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Jadwal menunggu aktivasi"
  return date.toLocaleDateString("id-ID", { weekday: "long" })
}

function formatShortDate(value) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })
}

function formatCustomerName(value) {
  const name = String(value || "Customer").trim()
  if (!name) return "Customer"
  if (name === name.toUpperCase()) {
    return name
      .toLowerCase()
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
  }
  return name
}

function packageSummary(application) {
  const packages = [application?.non_organic_package, application?.organic_package]
    .filter((item) => item && item !== "none")
    .map(formatPackage)
  return packages.length ? packages.join(" + ") : application?.service_type ? formatPackage(application.service_type) : "-"
}

function CustomerMobileDashboard({
  application,
  nextPickup,
  loading,
  error,
  canContinuePayment,
  paymentLoading,
  onPay,
  onRegister,
  onRefresh,
}) {
  const nextDate = nextPickup?.service_date || application?.preferred_start_date
  const paymentDate = formatShortDate(application?.paid_at)
  const paymentLabel = application?.payment_status === "paid"
    ? `Paid${paymentDate ? ` (${paymentDate})` : ""}`
    : String(application?.payment_status || "Menunggu").replace(/_/g, " ")
  const isActive = application?.subscription_status === "active"

  return (
    <div className="customer-mobile-page customer-mobile-dashboard">
      <div className="customer-mobile-content">
        {error ? (
          <button type="button" onClick={onRefresh} className="customer-mobile-error">
            {error}
          </button>
        ) : null}

        {loading ? (
          <div className="customer-mobile-card customer-mobile-loading">Memuat data layanan...</div>
        ) : !application ? (
          <section className="customer-mobile-empty">
            <p className="customer-mobile-section-title">STATUS PENJEMPUTAN</p>
            <div className="customer-mobile-card">
              <h2>Mulai layanan penjemputan</h2>
              <p>Lengkapi registrasi agar jadwal pickup dapat dibuat.</p>
              <button type="button" onClick={onRegister} className="customer-mobile-primary-btn">
                Daftar Layanan
              </button>
            </div>
          </section>
        ) : (
          <>
            <p className="customer-mobile-section-title customer-mobile-fade-in">STATUS PENJEMPUTAN</p>
            <section className="customer-mobile-pickup-card customer-mobile-fade-in customer-mobile-fade-in-delay-1">
              <div className="customer-mobile-card-label">
                <DashboardIcon name="calendar" className="h-7 w-7" />
                <span>Jadwal Berikutnya</span>
              </div>
              <h2>{formatMobileDate(nextDate, "Menunggu Jadwal")}</h2>
              <div className="customer-mobile-pickup-meta">
                <span>{formatMobileDay(nextDate)}, {application.frequency_per_week || 1}x seminggu</span>
                <span className="customer-mobile-waiting-pill">
                  <DashboardIcon name="clock" className="h-5 w-5" />
                  {nextPickup ? "Menunggu" : "Disiapkan"}
                </span>
              </div>
            </section>

            <section className="customer-mobile-subscription-card customer-mobile-fade-in customer-mobile-fade-in-delay-2">
              <div className="customer-mobile-subscription-head">
                <span>Status Langganan</span>
                <strong>{isActive ? "Active" : formatPackage(application.subscription_status)}</strong>
              </div>
              <div className="customer-mobile-subscription-grid">
                <div>
                  <span>Paket Layanan</span>
                  <strong>{packageSummary(application)}</strong>
                </div>
                <div>
                  <span>Pembayaran</span>
                  <strong>{paymentLabel}</strong>
                </div>
              </div>
            </section>

            {canContinuePayment ? (
              <button
                type="button"
                onClick={onPay}
                disabled={paymentLoading}
                className="customer-mobile-action-row customer-mobile-pay-row customer-mobile-fade-in customer-mobile-fade-in-delay-3"
              >
                <span>
                  <DashboardIcon name="clock" className="h-7 w-7" />
                </span>
                <strong>{paymentLoading ? "Menyiapkan pembayaran..." : "Lanjutkan Pembayaran"}</strong>
                <DashboardIcon name="chevronRight" className="h-7 w-7" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onRegister}
                className="customer-mobile-action-row customer-mobile-fade-in customer-mobile-fade-in-delay-3"
              >
                <span>
                  <DashboardIcon name="plus" className="h-7 w-7" />
                </span>
                <span>
                  <strong>Request Extra Pickup</strong>
                  <small>Jadwalkan angkut tambahan</small>
                </span>
                <DashboardIcon name="chevronRight" className="h-7 w-7" />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function CustomerDashboard() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [error, setError] = useState("")

  async function loadOverview() {
    setLoading(true)
    setError("")
    try {
      setOverview(await getCustomerServiceOverview())
    } catch (loadError) {
      setError(loadError.message || "Failed to load customer dashboard.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadOverview()
  }, [])

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0)
      window.requestAnimationFrame(() => {
        document.querySelector(".role-mobile-content")?.scrollTo({ top: 0 })
      })
    }
  }, [])

  async function continuePayment() {
    if (!application) return
    setError("")

    if (application.payment_checkout_url) {
      window.location.replace(application.payment_checkout_url)
      return
    }

    setPaymentLoading(true)
    try {
      const payment = await createCustomerServicePayment()
      if (payment?.payment_checkout_url) {
        window.location.replace(payment.payment_checkout_url)
        return
      }
      await loadOverview()
      setError("Payment link could not be created yet. Please try again.")
    } catch (paymentError) {
      setError(paymentError.message || "Failed to prepare Mayar payment.")
    } finally {
      setPaymentLoading(false)
    }
  }

  const application = overview?.application
  const nextPickup = overview?.next_pickup
  const lastPickup = overview?.last_pickup
  const canContinuePayment =
    application &&
    application.payment_status !== "paid" &&
    application.status === "auto_approved" &&
    application.subscription_status === "pending_payment"
  const customerReadiness = useMemo(() => ({
    registered: Boolean(application),
    approved: application?.status === "auto_approved",
    paid: application?.payment_status === "paid",
    active: application?.subscription_status === "active",
    scheduled: Boolean(nextPickup),
  }), [application, nextPickup])
  const readinessBlockers = [
    !customerReadiness.registered ? "service application missing" : "",
    customerReadiness.registered && !customerReadiness.approved ? "application not approved" : "",
    customerReadiness.approved && !customerReadiness.paid ? "payment not paid" : "",
    customerReadiness.paid && !customerReadiness.active ? "subscription not active" : "",
    customerReadiness.active && !customerReadiness.scheduled ? "next pickup or operational job not generated yet" : "",
  ].filter(Boolean)

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : application ? application.subscription_status || application.status : "no_service_application",
    },
    visibleActions: [
      "Refresh",
      canContinuePayment ? "Pay Now" : "",
      !application ? "Register Service" : "",
      application && !canContinuePayment ? "Request Extra Pickup" : "",
    ].filter(Boolean),
    summaryCards: [
      { label: "Application Status", value: application?.status || "missing" },
      { label: "Payment Status", value: application?.payment_status || "missing" },
      { label: "Subscription", value: application?.subscription_status || "missing" },
      { label: "Next Pickup", value: nextPickup?.service_date || "not scheduled" },
    ],
    pageData: {
      applicationStatus: application?.status || "missing",
      paymentStatus: application?.payment_status || "missing",
      subscriptionStatus: application?.subscription_status || "missing",
      nextPickup: nextPickup?.service_date || "",
      pickupSource: nextPickup?.source || "",
      readiness: customerReadiness,
      readinessBlockers,
      nextRecommendedStep: !application
        ? "Register waste collection service"
        : canContinuePayment
          ? "Continue payment"
          : readinessBlockers[0] || "Review next pickup and service overview",
    },
  })

  return (
    <DriverLayout
      brand="Customer Portal"
      accountLabel="Waste Collection Customer"
      menu={customerMenu}
      mobileTitle={`Hi, ${formatCustomerName(application?.business_name || application?.customer_name || "Customer")}! 👋`}
      mobileSubtitle="Customer Portal"
      shellClassName="customer-role-mobile-shell"
    >
      <CustomerMobileDashboard
        application={application}
        nextPickup={nextPickup}
        loading={loading}
        error={error}
        canContinuePayment={canContinuePayment}
        paymentLoading={paymentLoading}
        onPay={continuePayment}
        onRegister={() => navigate("/customer/service-registration")}
        onRefresh={loadOverview}
      />

      <div className="customer-desktop-content mx-auto max-w-6xl space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">
                Customer Dashboard
              </p>
              <h1 className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">Service Overview</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Track registration, payment activation, schedule, and pickup status.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
                Refresh
              </button>
              {canContinuePayment ? (
                <button
                  onClick={continuePayment}
                  disabled={paymentLoading}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-wait disabled:bg-slate-300"
                >
                  {paymentLoading ? "Preparing..." : "Pay Now"}
                </button>
              ) : null}
              {!application ? (
                <button onClick={() => navigate("/customer/service-registration")} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700">
                  Register Service
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            Loading customer service data...
          </div>
        ) : !application ? (
          <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-8 text-center dark:border-teal-500/30 dark:bg-teal-500/10">
            <h2 className="text-xl font-bold text-teal-900 dark:text-teal-100">No service application yet</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-teal-700 dark:text-teal-200">
              Submit your waste collection registration first. After validation, the system will prepare your draft pickup node and schedule.
            </p>
            <button onClick={() => navigate("/customer/service-registration")} className="mt-5 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white hover:bg-teal-700">
              Register Waste Collection Service
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <StatusCard title="Application Status" value={application.status} helper={application.application_code} tone="teal" />
              <StatusCard title="Payment Status" value={application.payment_status} helper={application.payment_status === "paid" ? "Payment completed" : "Waiting for payment"} tone={application.payment_status === "paid" ? "emerald" : "amber"} />
              <StatusCard title="Subscription" value={application.subscription_status} helper={application.activated_at ? `Activated ${application.activated_at}` : "Waiting activation"} tone={application.subscription_status === "active" ? "emerald" : "amber"} />
              <StatusCard title="Next Pickup" value={nextPickup?.service_date || "Not scheduled"} helper={nextPickupHelper(nextPickup)} />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">Service Application</h2>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <p><span className="font-semibold text-slate-500">Customer:</span> {application.business_name || application.customer_name}</p>
                  <p><span className="font-semibold text-slate-500">Type:</span> {application.customer_type}</p>
                  <p><span className="font-semibold text-slate-500">Service:</span> {application.service_type}</p>
                  <p><span className="font-semibold text-slate-500">Area:</span> {application.service_area || "-"}</p>
                  <p><span className="font-semibold text-slate-500">Non-organic:</span> {formatPackage(application.non_organic_package)}</p>
                  <p><span className="font-semibold text-slate-500">Organic:</span> {formatPackage(application.organic_package)}</p>
                  <p><span className="font-semibold text-slate-500">Preferred day(s):</span> {formatPickupDays(application.pickup_day_preferences || [application.pickup_day])}</p>
                  <p><span className="font-semibold text-slate-500">Frequency:</span> {application.frequency_per_week}x / week</p>
                  <p className="sm:col-span-2"><span className="font-semibold text-slate-500">Address:</span> {application.address}</p>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">Pickup Status</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">Next pickup</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{nextPickup?.service_date || "Not available yet"}</p>
                    <p className="mt-1 text-slate-500">{nextPickupDescription(nextPickup)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">Last pickup</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{lastPickup?.service_date || "No completed pickup yet"}</p>
                    <p className="mt-1 text-slate-500">{lastPickup?.request_status || "Driver completion will appear here later."}</p>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </DriverLayout>
  )
}

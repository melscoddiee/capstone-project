import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { createCustomerServicePayment, getCustomerServiceOverview, verifyCustomerServicePayment } from "../../lib/serviceRegistrationApi"
import { buildCustomerSupportUrl } from "../../lib/customerSupport"
import { getCustomerMenu } from "./customerNavigation"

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

function formatEnum(value, t) {
  if (!value) return "-"
  return t(`status.${value}`, String(value).replace(/_/g, " "))
}

const PACKAGE_LABELS = {
  medium_40l: "Non-organic Set M",
  large_120l: "Non-organic Set L",
  extra_large_200l: "Non-organic Set XL",
  none: "None",
}

function formatPackage(value, t) {
  if (!value) return "-"
  return t(`customer.package.${value}`, PACKAGE_LABELS[value] || String(value).replace(/_/g, " "))
}

function formatPickupDays(value, t) {
  const days = Array.isArray(value) && value.length ? value : []
  return days.length ? days.map((day) => t(`day.${day}`, String(day).replace(/_/g, " "))).join(", ") : "-"
}

function nextPickupHelper(nextPickup, t) {
  if (!nextPickup) return t("customer.dashboard.available_after_activation", "Available after activation")
  if (nextPickup.source === "pickup_schedule") return t("customer.dashboard.calc_from_schedule", "Calculated from active pickup schedule")
  return nextPickup.optimization_status ? formatEnum(nextPickup.optimization_status, t) : t("customer.dashboard.scheduled_pickup_job", "Scheduled pickup job")
}

function nextPickupDescription(nextPickup, t) {
  if (!nextPickup) return t("customer.dashboard.jobs_after_activation", "Pickup jobs are generated after service activation.")
  if (nextPickup.job_code) return nextPickup.job_code
  if (nextPickup.source === "pickup_schedule") return t("customer.dashboard.job_not_generated", "Pickup job is not generated yet, but your active schedule is visible.")
  return t("customer.dashboard.job_preparing", "Pickup job is being prepared.")
}

function formatMobileDate(value, language, fallback = "-") {
  if (!value) return fallback
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString(language === "id" ? "id-ID" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatMobileDay(value, t, language) {
  const fallback = t("customer.dashboard.waiting_activation_day", "Schedule awaiting activation")
  if (!value) return fallback
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return fallback
  return date.toLocaleDateString(language === "id" ? "id-ID" : "en-GB", { weekday: "long" })
}

function formatShortDate(value, language) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString(language === "id" ? "id-ID" : "en-GB", { day: "2-digit", month: "short" })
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

function packageSummary(application, t) {
  const packages = [application?.non_organic_package, application?.organic_package]
    .filter((item) => item && item !== "none")
    .map((item) => formatPackage(item, t))
  return packages.length ? packages.join(" + ") : application?.service_type ? formatPackage(application.service_type, t) : "-"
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
  supportUrl,
  onRefresh,
}) {
  const { t, language } = usePreferences()
  const nextDate = nextPickup?.service_date || application?.preferred_start_date
  const paymentDate = formatShortDate(application?.paid_at, language)
  const paymentLabel = application?.payment_status === "paid"
    ? `${t("customer.dashboard.paid", "Paid")}${paymentDate ? ` (${paymentDate})` : ""}`
    : application?.payment_status
      ? formatEnum(application.payment_status, t)
      : t("customer.dashboard.payment_pending", "Pending")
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
          <div className="customer-mobile-card customer-mobile-loading">{t("customer.dashboard.loading", "Loading service data...")}</div>
        ) : !application ? (
          <section className="customer-mobile-empty">
            <p className="customer-mobile-section-title">{t("customer.dashboard.section_pickup_status", "PICKUP STATUS")}</p>
            <div className="customer-mobile-card">
              <h2>{t("customer.dashboard.empty_title", "Start your pickup service")}</h2>
              <p>{t("customer.dashboard.empty_desc", "Complete registration so a pickup schedule can be created.")}</p>
              <button type="button" onClick={onRegister} className="customer-mobile-primary-btn">
                {t("customer.dashboard.register_service", "Register Service")}
              </button>
            </div>
          </section>
        ) : (
          <>
            <p className="customer-mobile-section-title customer-mobile-fade-in">{t("customer.dashboard.section_pickup_status", "PICKUP STATUS")}</p>
            <section className="customer-mobile-pickup-card customer-mobile-fade-in customer-mobile-fade-in-delay-1">
              <div className="customer-mobile-card-label">
                <DashboardIcon name="calendar" className="h-7 w-7" />
                <span>{t("customer.dashboard.next_schedule", "Next Schedule")}</span>
              </div>
              <h2>{formatMobileDate(nextDate, language, t("customer.dashboard.waiting_schedule", "Awaiting Schedule"))}</h2>
              <div className="customer-mobile-pickup-meta">
                <span>{formatMobileDay(nextDate, t, language)}, {t("customer.dashboard.per_week", "{count}x per week", { count: application.frequency_per_week || 1 })}</span>
                <span className="customer-mobile-waiting-pill">
                  <DashboardIcon name="clock" className="h-5 w-5" />
                  {nextPickup ? t("customer.dashboard.waiting", "Waiting") : t("customer.dashboard.preparing_pill", "Preparing")}
                </span>
              </div>
            </section>

            <section className="customer-mobile-subscription-card customer-mobile-fade-in customer-mobile-fade-in-delay-2">
              <div className="customer-mobile-subscription-head">
                <span>{t("customer.dashboard.subscription_status", "Subscription Status")}</span>
                <strong>{isActive ? t("customer.dashboard.status_active", "Active") : formatEnum(application.subscription_status, t)}</strong>
              </div>
              <div className="customer-mobile-subscription-grid">
                <div>
                  <span>{t("customer.dashboard.service_package", "Service Package")}</span>
                  <strong>{packageSummary(application, t)}</strong>
                </div>
                <div>
                  <span>{t("customer.dashboard.payment", "Payment")}</span>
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
                <span>
                  <strong>{paymentLoading ? t("customer.dashboard.preparing_payment", "Preparing payment...") : t("customer.dashboard.continue_payment", "Continue Payment")}</strong>
                  <small>{t("customer.payment.return_to_sm4ils_tab", "After completing payment, return to the SM4ILS tab.")}</small>
                </span>
                <DashboardIcon name="chevronRight" className="h-7 w-7" />
              </button>
            ) : (
              <a
                href={supportUrl}
                target="_blank"
                rel="noreferrer"
                className="customer-mobile-action-row customer-mobile-fade-in customer-mobile-fade-in-delay-3"
              >
                <span>
                  <DashboardIcon name="plus" className="h-7 w-7" />
                </span>
                <span>
                  <strong>{t("customer.dashboard.need_help", "Need Help?")}</strong>
                  <small>{t("customer.dashboard.need_help_desc", "Chat with our admin on WhatsApp")}</small>
                </span>
                <DashboardIcon name="chevronRight" className="h-7 w-7" />
              </a>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default function CustomerDashboard() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [checkingPayment, setCheckingPayment] = useState(false)
  const [paymentNotice, setPaymentNotice] = useState("")
  const [error, setError] = useState("")

  function isPendingPayment(data) {
    const app = data?.application
    return Boolean(
      app &&
        app.payment_status !== "paid" &&
        app.payment_invoice_id &&
        app.subscription_status === "pending_payment",
    )
  }

  async function loadOverview({ autoVerify = false } = {}) {
    setLoading(true)
    setError("")
    try {
      let data = await getCustomerServiceOverview()
      // Fallback for the Mayar webhook: when the customer returns from the
      // payment page (redirect), reconcile the invoice status directly with
      // Mayar so the subscription activates even if the webhook never arrives.
      if (autoVerify && isPendingPayment(data)) {
        try {
          const verified = await verifyCustomerServicePayment()
          if (verified?.synced) {
            setPaymentNotice(t("customer.dashboard.payment_synced", "Payment confirmed. Your subscription is now active."))
          }
          data = verified
        } catch {
          // Keep the base overview if verification fails; the manual button remains.
        }
      }
      setOverview(data)
    } catch (loadError) {
      setError(loadError.message || t("customer.dashboard.load_failed", "Failed to load customer dashboard."))
    } finally {
      setLoading(false)
    }
  }

  async function checkPaymentStatus() {
    setCheckingPayment(true)
    setError("")
    setPaymentNotice("")
    try {
      const verified = await verifyCustomerServicePayment()
      setOverview(verified)
      setPaymentNotice(
        verified?.synced
          ? t("customer.dashboard.payment_synced", "Payment confirmed. Your subscription is now active.")
          : t("customer.dashboard.payment_still_pending", "Payment has not been confirmed by Mayar yet. Please try again in a moment."),
      )
    } catch (verifyError) {
      setError(verifyError.message || t("customer.dashboard.payment_check_failed", "Failed to check payment status."))
    } finally {
      setCheckingPayment(false)
    }
  }

  useEffect(() => {
    void loadOverview({ autoVerify: true })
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
      setError(t("customer.dashboard.payment_link_failed", "Payment link could not be created yet. Please try again."))
    } catch (paymentError) {
      setError(paymentError.message || t("customer.dashboard.payment_prepare_failed", "Failed to prepare Mayar payment."))
    } finally {
      setPaymentLoading(false)
    }
  }

  const application = overview?.application
  const nextPickup = overview?.next_pickup
  const lastPickup = overview?.last_pickup
  const customerName = formatCustomerName(application?.business_name || application?.customer_name || "Customer")
  const supportUrl = buildCustomerSupportUrl({ application, customerName })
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
      application && !canContinuePayment ? "Contact Admin via WhatsApp" : "",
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
      brand={t("customer.profile.brand", "Customer Portal")}
      accountLabel={t("customer.profile.account_label", "Waste Collection Customer")}
      menu={getCustomerMenu(t)}
      mobileTitle={`${t("customer.profile.greeting", "Hi, {name}!", { name: formatCustomerName(application?.business_name || application?.customer_name || "Customer") })} 👋`}
      mobileSubtitle={t("customer.profile.brand", "Customer Portal")}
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
        supportUrl={supportUrl}
        onRefresh={loadOverview}
      />

      <div className="customer-desktop-content mx-auto max-w-6xl space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">
                {t("customer.dashboard.desktop_eyebrow", "Customer Dashboard")}
              </p>
              <h1 className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">{t("customer.dashboard.overview_title", "Service Overview")}</h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {t("customer.dashboard.overview_desc", "Track registration, payment activation, schedule, and pickup status.")}
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
                {t("customer.profile.refresh", "Refresh")}
              </button>
              {canContinuePayment ? (
                <>
                  <button
                    onClick={checkPaymentStatus}
                    disabled={checkingPayment}
                    className="rounded-xl border border-teal-500 px-4 py-2 text-sm font-bold text-teal-700 hover:bg-teal-50 disabled:cursor-wait disabled:opacity-60 dark:text-teal-300 dark:hover:bg-teal-500/10"
                  >
                    {checkingPayment ? t("customer.dashboard.checking_payment", "Checking...") : t("customer.dashboard.check_payment", "Check Payment Status")}
                  </button>
                  <button
                    onClick={continuePayment}
                    disabled={paymentLoading}
                    className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-wait disabled:bg-slate-300"
                  >
                    {paymentLoading ? t("customer.dashboard.preparing", "Preparing...") : t("customer.dashboard.pay_now", "Pay Now")}
                  </button>
                </>
              ) : null}
              {!application ? (
                <button onClick={() => navigate("/customer/service-registration")} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700">
                  {t("customer.dashboard.register_service", "Register Service")}
                </button>
              ) : null}
            </div>
          </div>
          {canContinuePayment ? (
            <p className="mt-4 text-sm font-medium text-amber-700 dark:text-amber-300 sm:text-right">
              {t("customer.payment.return_to_sm4ils_tab", "After completing payment, return to the SM4ILS tab.")}
            </p>
          ) : null}
        </div>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}
        {paymentNotice ? <NoticeBanner message={paymentNotice} tone="info" onClose={() => setPaymentNotice("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            {t("customer.dashboard.loading_desktop", "Loading customer service data...")}
          </div>
        ) : !application ? (
          <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-8 text-center dark:border-teal-500/30 dark:bg-teal-500/10">
            <h2 className="text-xl font-bold text-teal-900 dark:text-teal-100">{t("customer.dashboard.empty_desktop_title", "No service application yet")}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-teal-700 dark:text-teal-200">
              {t("customer.dashboard.empty_desktop_desc", "Submit your waste collection registration first. After validation, the system will prepare your draft pickup node and schedule.")}
            </p>
            <button onClick={() => navigate("/customer/service-registration")} className="mt-5 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white hover:bg-teal-700">
              {t("customer.dashboard.register_full", "Register Waste Collection Service")}
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <StatusCard title={t("customer.dashboard.card_application_status", "Application Status")} value={formatEnum(application.status, t)} helper={application.application_code} tone="teal" />
              <StatusCard title={t("customer.dashboard.card_payment_status", "Payment Status")} value={formatEnum(application.payment_status, t)} helper={application.payment_status === "paid" ? t("customer.dashboard.payment_completed", "Payment completed") : t("customer.dashboard.waiting_payment", "Waiting for payment")} tone={application.payment_status === "paid" ? "emerald" : "amber"} />
              <StatusCard title={t("customer.dashboard.card_subscription", "Subscription")} value={formatEnum(application.subscription_status, t)} helper={application.activated_at ? t("customer.dashboard.activated_on", "Activated {date}", { date: application.activated_at }) : t("customer.dashboard.waiting_activation", "Waiting activation")} tone={application.subscription_status === "active" ? "emerald" : "amber"} />
              <StatusCard title={t("customer.dashboard.card_next_pickup", "Next Pickup")} value={nextPickup?.service_date || t("customer.dashboard.not_scheduled", "Not scheduled")} helper={nextPickupHelper(nextPickup, t)} />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.dashboard.service_application", "Service Application")}</h2>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_customer", "Customer:")}</span> {application.business_name || application.customer_name}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_type", "Type:")}</span> {application.customer_type}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_service", "Service:")}</span> {application.service_type}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_area", "Area:")}</span> {application.service_area || "-"}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_non_organic", "Non-organic:")}</span> {formatPackage(application.non_organic_package, t)}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_organic", "Organic:")}</span> {formatPackage(application.organic_package, t)}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_preferred_days", "Preferred day(s):")}</span> {formatPickupDays(application.pickup_day_preferences || [application.pickup_day], t)}</p>
                  <p><span className="font-semibold text-slate-500">{t("customer.dashboard.field_frequency", "Frequency:")}</span> {t("customer.dashboard.per_week_slash", "{count}x / week", { count: application.frequency_per_week })}</p>
                  <p className="sm:col-span-2"><span className="font-semibold text-slate-500">{t("customer.dashboard.field_address", "Address:")}</span> {application.address}</p>
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.dashboard.pickup_status", "Pickup Status")}</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">{t("customer.dashboard.next_pickup_label", "Next pickup")}</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{nextPickup?.service_date || t("customer.dashboard.not_available_yet", "Not available yet")}</p>
                    <p className="mt-1 text-slate-500">{nextPickupDescription(nextPickup, t)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">{t("customer.dashboard.last_pickup_label", "Last pickup")}</p>
                    <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{lastPickup?.service_date || t("customer.dashboard.no_completed_pickup", "No completed pickup yet")}</p>
                    <p className="mt-1 text-slate-500">{lastPickup?.request_status || t("customer.dashboard.driver_completion_note", "Driver completion will appear here later.")}</p>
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

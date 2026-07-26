import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { usePreferences } from "../../hooks/usePreferences"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { createCustomerServicePayment, getCustomerServiceOverview } from "../../lib/serviceRegistrationApi"
import { customerMenu } from "./customerNavigation"

const CUSTOMER_TEST_SUPPORT_EMAIL = "customer-testing@wastecollection.test"

function formatLabel(value) {
  return String(value || "-").replace(/_/g, " ")
}

function formatPickupDays(value) {
  const days = Array.isArray(value) && value.length ? value : []
  return days.length ? days.map(formatLabel).join(", ") : "-"
}

function formatDate(value) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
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

function StatusPill({ children, tone = "slate" }) {
  const toneClass = {
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/12 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-400/12 dark:text-amber-200",
    rose: "bg-rose-100 text-rose-700 dark:bg-rose-400/12 dark:text-rose-200",
    teal: "bg-teal-100 text-teal-700 dark:bg-teal-400/12 dark:text-teal-200",
    slate: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  }[tone]

  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold capitalize ${toneClass}`}>{children}</span>
}

function ReadinessStep({ title, description, done, current }) {
  return (
    <div className="flex gap-3">
      <span
        className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          done
            ? "bg-emerald-500 text-white"
            : current
            ? "bg-amber-400 text-amber-950"
            : "bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-400"
        }`}
      >
        {done ? "OK" : "-"}
      </span>
      <div>
        <p className="font-bold text-slate-950 dark:text-white">{title}</p>
        <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
      </div>
    </div>
  )
}

function InfoTile({ label, value, helper }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900">
      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-xl font-bold capitalize text-slate-950 dark:text-white">{value || "-"}</p>
      {helper ? <p className="mt-2 text-sm leading-5 text-slate-500 dark:text-slate-400">{helper}</p> : null}
    </div>
  )
}

function nextPickupCopy(nextPickup, t) {
  if (!nextPickup) {
    return {
      label: t("customer.dashboard.not_scheduled", "Not scheduled"),
      helper: t("customer.pickup.np_helper_none", "Pickup will appear after your payment and schedule are active."),
    }
  }

  if (nextPickup.source === "pickup_schedule") {
    return {
      label: formatDate(nextPickup.service_date),
      helper: t("customer.pickup.np_helper_schedule", "Calculated from your active pickup schedule. The operational job has not been generated yet."),
    }
  }

  return {
    label: formatDate(nextPickup.service_date),
    helper: nextPickup.job_code
      ? `${nextPickup.job_code} - ${formatLabel(nextPickup.optimization_status)}`
      : formatLabel(nextPickup.optimization_status || nextPickup.request_status),
  }
}

function CustomerMobileTimelineStep({ done, current, icon, title, description }) {
  return (
    <div className={`customer-mobile-timeline-step ${done ? "is-done" : ""} ${current ? "is-current" : ""}`}>
      <span className="customer-mobile-timeline-dot">
        <DashboardIcon name={done ? "check" : icon || "truck"} className="h-7 w-7" />
      </span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
  )
}

function getScheduleBadge(nextPickup, readiness, t) {
  if (nextPickup) return { label: t("customer.pickup.badge_scheduled", "Scheduled"), tone: "teal" }
  if (readiness.active) return { label: t("customer.pickup.badge_waiting_job", "Awaiting Job"), tone: "amber" }
  if (readiness.paid) return { label: t("customer.pickup.badge_activation", "Activation In Progress"), tone: "amber" }
  return { label: t("customer.pickup.badge_inactive", "Not Active"), tone: "slate" }
}

function CustomerMobilePickupStatus({ application, nextPickup, lastPickup, loading, error, readiness, onRegister, onRefresh }) {
  const { t } = usePreferences()
  const addressDetail = [application?.village, application?.district, application?.city_regency]
    .filter(Boolean)
    .join(", ")
  const nextDate = nextPickup?.service_date || application?.preferred_start_date
  const nextLabel = nextDate ? formatDate(nextDate) : t("customer.dashboard.waiting_schedule", "Awaiting Schedule")
  const pickupDays = formatPickupDays(application?.pickup_day_preferences || [application?.pickup_day].filter(Boolean))
  const scheduleBadge = getScheduleBadge(nextPickup, readiness, t)
  const serviceSummary =
    [application?.non_organic_package, application?.organic_package]
      .filter((item) => item && item !== "none")
      .map(formatLabel)
      .join(" + ") || "-"
  const supportSubject = encodeURIComponent(`Perubahan jadwal layanan ${application?.application_code || ""}`.trim())
  const supportBody = encodeURIComponent(
    `Hi, saya ingin bertanya atau mengubah detail jadwal pickup.\n\nAplikasi: ${application?.application_code || "-"}\nHari pickup: ${pickupDays}\nPickup berikutnya: ${nextLabel}\n`
  )
  const supportUrl = import.meta.env.VITE_CUSTOMER_SUPPORT_URL || `mailto:${CUSTOMER_TEST_SUPPORT_EMAIL}?subject=${supportSubject}&body=${supportBody}`
  const statusSummary = [
    {
      label: t("customer.pickup.summary_pickup_days", "Pickup days"),
      value: pickupDays,
      helper: t("customer.dashboard.per_week", "{count}x per week", { count: application?.frequency_per_week || 1 }),
    },
    {
      label: t("customer.pickup.summary_payment", "Payment"),
      value: application?.payment_status === "paid" ? t("customer.dashboard.paid", "Paid") : formatLabel(application?.payment_status),
      helper: application?.payment_status === "paid" ? t("customer.pickup.paid_on", "Paid {date}", { date: formatDate(application?.paid_at) }) : t("customer.pickup.complete_payment_hint", "Complete payment so pickup activates"),
    },
    {
      label: t("customer.pickup.summary_subscription", "Subscription"),
      value: readiness.active ? t("customer.dashboard.status_active", "Active") : formatLabel(application?.subscription_status),
      helper: application?.activated_at ? t("customer.pickup.active_since", "Active since {date}", { date: formatDate(application?.activated_at) }) : t("customer.pickup.waiting_service_activation", "Waiting for service activation"),
    },
  ]

  return (
    <div className="customer-mobile-page customer-mobile-schedule">
      <div className="customer-mobile-content">
        {error ? (
          <button type="button" onClick={onRefresh} className="customer-mobile-error">
            {error}
          </button>
        ) : null}

        {loading ? (
          <div className="customer-mobile-card customer-mobile-loading">{t("customer.pickup.loading", "Loading pickup status...")}</div>
        ) : !application ? (
          <section className="customer-mobile-empty">
            <p className="customer-mobile-section-title">{t("customer.pickup.section_schedule", "PICKUP SCHEDULE")}</p>
            <div className="customer-mobile-card">
              <h2>{t("customer.pickup.empty_title", "No service yet")}</h2>
              <p>{t("customer.pickup.empty_desc", "Register a service to see pickup status.")}</p>
              <button type="button" onClick={onRegister} className="customer-mobile-primary-btn">
                {t("customer.dashboard.register_service", "Register Service")}
              </button>
            </div>
          </section>
        ) : (
          <>
            <p className="customer-mobile-section-title">{t("customer.pickup.section_schedule", "PICKUP SCHEDULE")}</p>
            <section className="customer-mobile-schedule-hero">
              <div className="customer-mobile-card-label">
                <DashboardIcon name="calendar" className="h-7 w-7" />
                <span>{t("customer.dashboard.next_schedule", "Next Schedule")}</span>
              </div>
              <div className="customer-mobile-schedule-hero-head">
                <div>
                  <h2>{nextLabel}</h2>
                  <p>
                    {pickupDays} • {t("customer.dashboard.per_week", "{count}x per week", { count: application.frequency_per_week || 1 })}
                  </p>
                </div>
                <StatusPill tone={scheduleBadge.tone}>{scheduleBadge.label}</StatusPill>
              </div>
              <div className="customer-mobile-schedule-hero-note">
                <DashboardIcon name="truck" className="h-5 w-5" />
                <span>
                  {nextPickup
                    ? t("customer.pickup.hero_note_scheduled", "A driver will be scheduled to your address for the next pickup period.")
                    : t("customer.pickup.hero_note_pending", "The detailed schedule appears automatically once the service is active or a pickup job is created.")}
                </span>
              </div>
            </section>

            <section className="customer-mobile-schedule-summary">
              {statusSummary.map((item) => (
                <div key={item.label} className="customer-mobile-schedule-summary-card">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                  <small>{item.helper}</small>
                </div>
              ))}
            </section>

            <p className="customer-mobile-section-title">{t("customer.pickup.section_progress", "SERVICE PROGRESS")}</p>
            <section className="customer-mobile-timeline-card">
              <div className="customer-mobile-schedule-progress-head">
                <strong>{application.application_code}</strong>
                <span>{readiness.scheduled ? t("customer.pickup.ready_pickup", "Ready for pickup") : t("customer.pickup.processing", "Processing")}</span>
              </div>
              <div className="customer-mobile-schedule-progress-line" aria-hidden="true">
                <span className={readiness.registered ? "is-done" : ""} />
                <span className={readiness.approved ? "is-done" : ""} />
                <span className={readiness.paid ? "is-done" : ""} />
                <span className={readiness.scheduled ? "is-done" : ""} />
              </div>
              <div className="customer-mobile-timeline-list">
                <CustomerMobileTimelineStep
                  done={readiness.registered}
                  title={t("customer.pickup.step_registered_title", "Registration sent")}
                  description={t("customer.pickup.step_registered_desc", "Your service request has entered the system.")}
                />
                <CustomerMobileTimelineStep
                  done={readiness.approved}
                  current={readiness.registered && !readiness.approved}
                  title={t("customer.pickup.step_approved_title", "Application approved")}
                  description={t("customer.pickup.step_approved_desc", "Your address and service package have been accepted.")}
                />
                <CustomerMobileTimelineStep
                  done={readiness.paid}
                  current={readiness.approved && !readiness.paid}
                  title={t("customer.pickup.step_paid_title", "Payment verified")}
                  description={t("customer.pickup.step_paid_desc", "The subscription activates once the payment is confirmed.")}
                />
                <CustomerMobileTimelineStep
                  done={readiness.scheduled}
                  current={readiness.active && !readiness.scheduled}
                  icon="truck"
                  title={t("customer.pickup.step_scheduled_title", "Pickup scheduled")}
                  description={
                    nextPickup
                      ? t("customer.pickup.step_scheduled_done", "Your next pickup is scheduled for {date}.", { date: nextLabel })
                      : t("customer.pickup.step_scheduled_pending", "The pickup schedule appears once the operational job is created.")
                  }
                />
              </div>
            </section>

            <p className="customer-mobile-section-title">{t("customer.pickup.section_detail", "PICKUP DETAILS")}</p>
            <section className="customer-mobile-address-card">
              <div className="customer-mobile-schedule-detail-head">
                <div>
                  <span>{t("customer.pickup.address_label", "Pickup address")}</span>
                  <strong>{application.address}</strong>
                </div>
                <DashboardIcon name="pin" className="h-6 w-6" />
              </div>
              <p>{addressDetail || t("customer.pickup.area_prefix", "Area: {area}", { area: application.service_area || "-" })}</p>
              <div className="customer-mobile-schedule-detail-grid">
                <div>
                  <span>{t("customer.pickup.last_pickup", "Last pickup")}</span>
                  <strong>{lastPickup?.service_date ? formatDate(lastPickup.service_date) : t("customer.pickup.none_yet", "None yet")}</strong>
                </div>
                <div>
                  <span>{t("customer.pickup.service_package", "Service package")}</span>
                  <strong>{serviceSummary}</strong>
                </div>
              </div>
            </section>

            <a href={supportUrl} className="customer-mobile-schedule-helper-card">
              <div>
                <span>{t("customer.pickup.support_prompt", "Need to change your pickup day or details?")}</span>
                <strong>{t("customer.pickup.support_cta", "Contact our team before your next schedule is processed.")}</strong>
              </div>
              <DashboardIcon name="arrowRight" className="h-5 w-5" />
            </a>
          </>
        )}
      </div>
    </div>
  )
}

export default function CustomerPickupStatus() {
  const navigate = useNavigate()
  const { t } = usePreferences()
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
      setError(loadError.message || t("customer.pickup.load_failed", "Failed to load pickup status."))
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

  const application = overview?.application
  const nextPickup = overview?.next_pickup
  const lastPickup = overview?.last_pickup
  const nextCopy = nextPickupCopy(nextPickup, t)
  const canPay =
    application &&
    application.payment_status !== "paid" &&
    application.status === "auto_approved" &&
    application.subscription_status === "pending_payment"

  const readiness = useMemo(() => {
    const registered = Boolean(application)
    const approved = application?.status === "auto_approved"
    const paid = application?.payment_status === "paid"
    const active = application?.subscription_status === "active"
    const scheduled = Boolean(nextPickup)

    return { registered, approved, paid, active, scheduled }
  }, [application, nextPickup])
  const readinessBlockers = useMemo(() => [
    !readiness.registered ? "service application missing" : "",
    readiness.registered && !readiness.approved ? "application not approved" : "",
    readiness.approved && !readiness.paid ? "payment not paid" : "",
    readiness.paid && !readiness.active ? "subscription not active" : "",
    readiness.active && !readiness.scheduled ? "next pickup or operational job not generated yet" : "",
  ].filter(Boolean), [readiness])

  useRegisterPageSnapshot({
    pageState: {
      status: loading ? "loading" : error ? "error" : readiness.scheduled ? "scheduled" : readinessBlockers[0] || "not scheduled",
    },
    visibleActions: [
      "Refresh",
      canPay ? "Pay Now" : "",
      !application ? "Register Service" : "",
      application ? "Contact support for schedule changes" : "",
    ].filter(Boolean),
    summaryCards: [
      { label: "Next pickup", value: nextCopy.label },
      { label: "Payment", value: application?.payment_status || "missing" },
      { label: "Subscription", value: application?.subscription_status || "missing" },
      { label: "Schedule visible", value: readiness.scheduled ? "yes" : "no" },
    ],
    pageData: {
      applicationStatus: application?.status || "missing",
      paymentStatus: application?.payment_status || "missing",
      subscriptionStatus: application?.subscription_status || "missing",
      nextPickup: nextPickup?.service_date || "",
      pickupSource: nextPickup?.source || "",
      readiness,
      readinessBlockers,
      nextRecommendedStep: !application
        ? "Register service"
        : canPay
          ? "Complete payment"
          : readinessBlockers[0] || "Review pickup schedule details",
    },
  })

  async function continuePayment() {
    if (!application) return
    if (application.payment_checkout_url) {
      window.location.replace(application.payment_checkout_url)
      return
    }

    setPaymentLoading(true)
    setError("")
    try {
      const payment = await createCustomerServicePayment()
      if (payment?.payment_checkout_url) {
        window.location.replace(payment.payment_checkout_url)
        return
      }
      await loadOverview()
    } catch (paymentError) {
      setError(paymentError.message || t("customer.pickup.payment_failed", "Failed to prepare payment."))
    } finally {
      setPaymentLoading(false)
    }
  }

  return (
    <DriverLayout
      brand={t("customer.profile.brand", "Customer Portal")}
      accountLabel={t("customer.profile.account_label", "Waste Collection Customer")}
      menu={customerMenu}
      mobileTitle={`${t("customer.profile.greeting", "Hi, {name}!", { name: formatCustomerName(application?.business_name || application?.customer_name || "Customer") })} 👋`}
      mobileSubtitle={t("customer.profile.brand", "Customer Portal")}
      shellClassName="customer-role-mobile-shell"
    >
      <CustomerMobilePickupStatus
        application={application}
        nextPickup={nextPickup}
        lastPickup={lastPickup}
        loading={loading}
        error={error}
        readiness={readiness}
        onRegister={() => navigate("/customer/service-registration")}
        onRefresh={loadOverview}
      />

      <div className="customer-desktop-content mx-auto max-w-6xl space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">{t("customer.pickup.eyebrow", "Pickup Status")}</p>
              <h1 className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">{t("customer.pickup.title", "Collection Readiness")}</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t("customer.pickup.desc", "Monitor whether your service is approved, paid, active, and visible in the pickup schedule.")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
                {t("customer.profile.refresh", "Refresh")}
              </button>
              {canPay ? (
                <button
                  onClick={continuePayment}
                  disabled={paymentLoading}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-wait disabled:bg-slate-300"
                >
                  {paymentLoading ? t("customer.dashboard.preparing", "Preparing...") : t("customer.dashboard.pay_now", "Pay Now")}
                </button>
              ) : null}
            </div>
          </div>
          {canPay ? (
            <p className="mt-4 text-sm font-medium text-amber-700 dark:text-amber-300 sm:text-right">
              {t("customer.payment.return_to_sm4ils_tab", "After completing payment, return to the SM4ILS tab.")}
            </p>
          ) : null}
        </section>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            {t("customer.pickup.loading", "Loading pickup status...")}
          </div>
        ) : !application ? (
          <section className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-8 text-center dark:border-teal-500/30 dark:bg-teal-500/10">
            <h2 className="text-xl font-bold text-teal-900 dark:text-teal-100">{t("customer.pickup.empty_desktop_title", "No pickup service yet")}</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-teal-700 dark:text-teal-200">
              {t("customer.pickup.empty_desktop_desc", "Register your service first so the team can validate your address and prepare a pickup schedule.")}
            </p>
            <button onClick={() => navigate("/customer/service-registration")} className="mt-5 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white hover:bg-teal-700">
              {t("customer.dashboard.register_service", "Register Service")}
            </button>
          </section>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <InfoTile label={t("customer.pickup.tile_next_pickup", "Next pickup")} value={nextCopy.label} helper={nextCopy.helper} />
              <InfoTile label={t("customer.pickup.tile_pickup_days", "Pickup day(s)")} value={formatPickupDays(application.pickup_day_preferences || [application.pickup_day])} helper={t("customer.dashboard.per_week", "{count}x per week", { count: application.frequency_per_week || 1 })} />
              <InfoTile label={t("customer.pickup.tile_payment", "Payment")} value={formatLabel(application.payment_status)} helper={application.payment_status === "paid" ? t("customer.pickup.paid_on", "Paid {date}", { date: formatDate(application.paid_at) }) : t("customer.pickup.payment_hint_pending", "Payment must be completed before pickup starts")} />
              <InfoTile label={t("customer.pickup.tile_subscription", "Subscription")} value={formatLabel(application.subscription_status)} helper={application.activated_at ? t("customer.pickup.active_since", "Active since {date}", { date: formatDate(application.activated_at) }) : t("customer.dashboard.waiting_activation", "Waiting activation")} />
            </div>

            <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.pickup.pickup_flow", "Pickup Flow")}</h2>
                  <StatusPill tone={readiness.active ? "emerald" : "amber"}>
                    {readiness.active ? t("customer.pickup.pill_active", "active") : t("customer.pickup.pill_not_active", "not active")}
                  </StatusPill>
                </div>
                <div className="mt-5 space-y-5">
                  <ReadinessStep title={t("customer.pickup.rs_registered_title", "Registration submitted")} description={application.application_code} done={readiness.registered} />
                  <ReadinessStep title={t("customer.pickup.rs_approved_title", "Application approved")} description={readiness.approved ? t("customer.pickup.rs_approved_done", "Your address and package are accepted.") : t("customer.pickup.rs_approved_pending", "Operations team still needs to review your service request.")} done={readiness.approved} current={readiness.registered && !readiness.approved} />
                  <ReadinessStep title={t("customer.pickup.rs_paid_title", "Payment confirmed")} description={readiness.paid ? t("customer.pickup.rs_paid_done", "Subscription payment has been confirmed.") : t("customer.pickup.rs_paid_pending", "Complete payment before pickup becomes active.")} done={readiness.paid} current={readiness.approved && !readiness.paid} />
                  <ReadinessStep title={t("customer.pickup.rs_schedule_title", "Schedule visible")} description={readiness.scheduled ? t("customer.pickup.rs_schedule_done", "Your upcoming pickup date is visible.") : t("customer.pickup.rs_schedule_pending", "Schedule will appear after activation or job generation.")} done={readiness.scheduled} current={readiness.active && !readiness.scheduled} />
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">{t("customer.pickup.collection_details", "Collection Details")}</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">{t("customer.pickup.address_label", "Pickup address")}</p>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">{application.address}</p>
                    <p className="mt-1 text-slate-500">{[application.village, application.district, application.city_regency].filter(Boolean).join(", ") || application.service_area || "-"}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                      <p className="font-semibold text-slate-500">{t("customer.pickup.tile_next_pickup", "Next pickup")}</p>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{nextCopy.label}</p>
                      <p className="mt-1 text-slate-500">{nextCopy.helper}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                      <p className="font-semibold text-slate-500">{t("customer.pickup.last_pickup", "Last pickup")}</p>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatDate(lastPickup?.service_date) || "-"}</p>
                      <p className="mt-1 text-slate-500">{lastPickup?.request_status ? formatLabel(lastPickup.request_status) : t("customer.dashboard.no_completed_pickup", "No completed pickup yet")}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">{t("customer.pickup.service_package", "Service package")}</p>
                    <p className="mt-1 font-bold capitalize text-slate-900 dark:text-white">
                      {[application.non_organic_package, application.organic_package].filter((item) => item && item !== "none").map(formatLabel).join(" + ") || "-"}
                    </p>
                    <p className="mt-1 text-slate-500">{t("customer.pickup.service_suffix", "{type} service", { type: formatLabel(application.service_type) })}</p>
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

import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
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

function nextPickupCopy(nextPickup) {
  if (!nextPickup) {
    return {
      label: "Not scheduled",
      helper: "Pickup will appear after your payment and schedule are active.",
    }
  }

  if (nextPickup.source === "pickup_schedule") {
    return {
      label: formatDate(nextPickup.service_date),
      helper: "Calculated from your active pickup schedule. The operational job has not been generated yet.",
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

function getScheduleBadge(nextPickup, readiness) {
  if (nextPickup) return { label: "Terjadwal", tone: "teal" }
  if (readiness.active) return { label: "Menunggu Job", tone: "amber" }
  if (readiness.paid) return { label: "Aktivasi Diproses", tone: "amber" }
  return { label: "Belum Aktif", tone: "slate" }
}

function CustomerMobilePickupStatus({ application, nextPickup, lastPickup, loading, error, readiness, onRegister, onRefresh }) {
  const addressDetail = [application?.village, application?.district, application?.city_regency]
    .filter(Boolean)
    .join(", ")
  const nextDate = nextPickup?.service_date || application?.preferred_start_date
  const nextLabel = nextDate ? formatDate(nextDate) : "Menunggu Jadwal"
  const pickupDays = formatPickupDays(application?.pickup_day_preferences || [application?.pickup_day].filter(Boolean))
  const scheduleBadge = getScheduleBadge(nextPickup, readiness)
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
      label: "Hari pickup",
      value: pickupDays,
      helper: `${application?.frequency_per_week || 1}x seminggu`,
    },
    {
      label: "Pembayaran",
      value: application?.payment_status === "paid" ? "Lunas" : formatLabel(application?.payment_status),
      helper: application?.payment_status === "paid" ? `Dibayar ${formatDate(application?.paid_at)}` : "Selesaikan pembayaran agar pickup aktif",
    },
    {
      label: "Langganan",
      value: readiness.active ? "Aktif" : formatLabel(application?.subscription_status),
      helper: application?.activated_at ? `Aktif sejak ${formatDate(application?.activated_at)}` : "Menunggu aktivasi layanan",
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
          <div className="customer-mobile-card customer-mobile-loading">Memuat status pickup...</div>
        ) : !application ? (
          <section className="customer-mobile-empty">
            <p className="customer-mobile-section-title">JADWAL PENJEMPUTAN</p>
            <div className="customer-mobile-card">
              <h2>Belum ada layanan</h2>
              <p>Daftarkan layanan untuk melihat status pickup.</p>
              <button type="button" onClick={onRegister} className="customer-mobile-primary-btn">
                Daftar Layanan
              </button>
            </div>
          </section>
        ) : (
          <>
            <p className="customer-mobile-section-title">JADWAL PENJEMPUTAN</p>
            <section className="customer-mobile-schedule-hero">
              <div className="customer-mobile-card-label">
                <DashboardIcon name="calendar" className="h-7 w-7" />
                <span>Jadwal Berikutnya</span>
              </div>
              <div className="customer-mobile-schedule-hero-head">
                <div>
                  <h2>{nextLabel}</h2>
                  <p>
                    {pickupDays} • {application.frequency_per_week || 1}x seminggu
                  </p>
                </div>
                <StatusPill tone={scheduleBadge.tone}>{scheduleBadge.label}</StatusPill>
              </div>
              <div className="customer-mobile-schedule-hero-note">
                <DashboardIcon name="truck" className="h-5 w-5" />
                <span>
                  {nextPickup
                    ? "Driver akan dijadwalkan ke alamat Anda sesuai periode pickup berikutnya."
                    : "Jadwal detail akan muncul otomatis setelah layanan aktif atau job pickup dibuat."}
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

            <p className="customer-mobile-section-title">PROGRES LAYANAN</p>
            <section className="customer-mobile-timeline-card">
              <div className="customer-mobile-schedule-progress-head">
                <strong>{application.application_code}</strong>
                <span>{readiness.scheduled ? "Siap pickup" : "Sedang diproses"}</span>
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
                  title="Registrasi dikirim"
                  description="Permintaan layanan Anda sudah masuk ke sistem."
                />
                <CustomerMobileTimelineStep
                  done={readiness.approved}
                  current={readiness.registered && !readiness.approved}
                  title="Aplikasi disetujui"
                  description="Alamat dan paket layanan sudah diterima."
                />
                <CustomerMobileTimelineStep
                  done={readiness.paid}
                  current={readiness.approved && !readiness.paid}
                  title="Pembayaran terverifikasi"
                  description="Langganan akan aktif setelah pembayaran berhasil dikonfirmasi."
                />
                <CustomerMobileTimelineStep
                  done={readiness.scheduled}
                  current={readiness.active && !readiness.scheduled}
                  icon="truck"
                  title="Pickup dijadwalkan"
                  description={
                    nextPickup
                      ? `Pickup berikutnya dijadwalkan pada ${nextLabel}.`
                      : "Jadwal pickup akan muncul begitu job operasional dibuat."
                  }
                />
              </div>
            </section>

            <p className="customer-mobile-section-title">DETAIL PENJEMPUTAN</p>
            <section className="customer-mobile-address-card">
              <div className="customer-mobile-schedule-detail-head">
                <div>
                  <span>Alamat pickup</span>
                  <strong>{application.address}</strong>
                </div>
                <DashboardIcon name="pin" className="h-6 w-6" />
              </div>
              <p>{addressDetail || `Area: ${application.service_area || "-"}`}</p>
              <div className="customer-mobile-schedule-detail-grid">
                <div>
                  <span>Pickup terakhir</span>
                  <strong>{lastPickup?.service_date ? formatDate(lastPickup.service_date) : "Belum ada"}</strong>
                </div>
                <div>
                  <span>Paket layanan</span>
                  <strong>{serviceSummary}</strong>
                </div>
              </div>
            </section>

            <a href={supportUrl} className="customer-mobile-schedule-helper-card">
              <div>
                <span>Butuh ubah hari atau detail pickup?</span>
                <strong>Hubungi tim kami sebelum jadwal berikutnya diproses.</strong>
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
      setError(loadError.message || "Failed to load pickup status.")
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
  const nextCopy = nextPickupCopy(nextPickup)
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
      setError(paymentError.message || "Failed to prepare payment.")
    } finally {
      setPaymentLoading(false)
    }
  }

  return (
    <DriverLayout
      brand="Customer Portal"
      accountLabel="Waste Collection Customer"
      menu={customerMenu}
      mobileTitle={`Hi, ${formatCustomerName(application?.business_name || application?.customer_name || "Customer")}! 👋`}
      mobileSubtitle="Customer Portal"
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
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">Pickup Status</p>
              <h1 className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">Collection Readiness</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">
                Monitor whether your service is approved, paid, active, and visible in the pickup schedule.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
                Refresh
              </button>
              {canPay ? (
                <button
                  onClick={continuePayment}
                  disabled={paymentLoading}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-wait disabled:bg-slate-300"
                >
                  {paymentLoading ? "Preparing..." : "Pay Now"}
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            Loading pickup status...
          </div>
        ) : !application ? (
          <section className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-8 text-center dark:border-teal-500/30 dark:bg-teal-500/10">
            <h2 className="text-xl font-bold text-teal-900 dark:text-teal-100">No pickup service yet</h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-teal-700 dark:text-teal-200">
              Register your service first so the team can validate your address and prepare a pickup schedule.
            </p>
            <button onClick={() => navigate("/customer/service-registration")} className="mt-5 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white hover:bg-teal-700">
              Register Service
            </button>
          </section>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <InfoTile label="Next pickup" value={nextCopy.label} helper={nextCopy.helper} />
              <InfoTile label="Pickup day(s)" value={formatPickupDays(application.pickup_day_preferences || [application.pickup_day])} helper={`${application.frequency_per_week || 1}x per week`} />
              <InfoTile label="Payment" value={formatLabel(application.payment_status)} helper={application.payment_status === "paid" ? `Paid ${formatDate(application.paid_at)}` : "Payment must be completed before pickup starts"} />
              <InfoTile label="Subscription" value={formatLabel(application.subscription_status)} helper={application.activated_at ? `Active since ${formatDate(application.activated_at)}` : "Waiting activation"} />
            </div>

            <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">Pickup Flow</h2>
                  <StatusPill tone={readiness.active ? "emerald" : "amber"}>
                    {readiness.active ? "active" : "not active"}
                  </StatusPill>
                </div>
                <div className="mt-5 space-y-5">
                  <ReadinessStep title="Registration submitted" description={application.application_code} done={readiness.registered} />
                  <ReadinessStep title="Application approved" description={readiness.approved ? "Your address and package are accepted." : "Operations team still needs to review your service request."} done={readiness.approved} current={readiness.registered && !readiness.approved} />
                  <ReadinessStep title="Payment confirmed" description={readiness.paid ? "Subscription payment has been confirmed." : "Complete payment before pickup becomes active."} done={readiness.paid} current={readiness.approved && !readiness.paid} />
                  <ReadinessStep title="Schedule visible" description={readiness.scheduled ? "Your upcoming pickup date is visible." : "Schedule will appear after activation or job generation."} done={readiness.scheduled} current={readiness.active && !readiness.scheduled} />
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">Collection Details</h2>
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">Pickup address</p>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">{application.address}</p>
                    <p className="mt-1 text-slate-500">{[application.village, application.district, application.city_regency].filter(Boolean).join(", ") || application.service_area || "-"}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                      <p className="font-semibold text-slate-500">Next pickup</p>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{nextCopy.label}</p>
                      <p className="mt-1 text-slate-500">{nextCopy.helper}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                      <p className="font-semibold text-slate-500">Last pickup</p>
                      <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{formatDate(lastPickup?.service_date) || "-"}</p>
                      <p className="mt-1 text-slate-500">{lastPickup?.request_status ? formatLabel(lastPickup.request_status) : "No completed pickup yet"}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950/50">
                    <p className="font-semibold text-slate-500">Service package</p>
                    <p className="mt-1 font-bold capitalize text-slate-900 dark:text-white">
                      {[application.non_organic_package, application.organic_package].filter((item) => item && item !== "none").map(formatLabel).join(" + ") || "-"}
                    </p>
                    <p className="mt-1 text-slate-500">{formatLabel(application.service_type)} service</p>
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

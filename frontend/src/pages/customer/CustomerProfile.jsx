import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useAuth } from "../../hooks/useAuth"
import { usePreferences } from "../../hooks/usePreferences"
import { getCustomerServiceOverview } from "../../lib/serviceRegistrationApi"
import { supabase } from "../../lib/supabase"
import { getRoleLabel } from "../../utils/authFlow"
import { customerMenu } from "./customerNavigation"

const CUSTOMER_TEST_SUPPORT_EMAIL = "customer-testing@wastecollection.test"

const PACKAGE_LABELS = {
  medium_40l: "Non-organic Set M",
  large_120l: "Non-organic Set L",
  extra_large_200l: "Non-organic Set XL",
  bucket_1: "Organic 30L",
  bucket_2: "Organic 40L",
  bucket_3: "Organic 60L",
  bucket_4: "Organic 80L",
  bucket_5: "Organic 100L",
  none: "None",
}

function formatLabel(value) {
  return String(value || "-").replace(/_/g, " ")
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

function formatPackageName(value) {
  return PACKAGE_LABELS[value] || formatLabel(value)
}

function formatPickupDays(value) {
  const days = Array.isArray(value) && value.length ? value : []
  return days.length ? days.map(formatLabel).join(", ") : "-"
}

function splitAddressParts(value) {
  const text = String(value || "")
  if (!text) return { main: "-", note: "" }
  const [main, ...rest] = text.split("\n")
  return {
    main: main || "-",
    note: rest.join("\n").replace(/^Note:\s*/i, "").trim(),
  }
}

function packageSummary(application) {
  const packages = [application?.non_organic_package, application?.organic_package]
    .filter((item) => item && item !== "none")
    .map(formatPackageName)
  return packages.length ? packages.join(" + ") : application?.service_type ? formatLabel(application.service_type) : "-"
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-b-0 dark:border-white/10">
      <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="max-w-[62%] text-right text-sm font-bold text-slate-950 dark:text-white">{value || "-"}</dd>
    </div>
  )
}

function ProfileCard({ title, children, action }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-950 dark:text-white">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function CompletenessBar({ value }) {
  const { t } = usePreferences()
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-500 dark:text-slate-400">{t("customer.profile.completeness", "Profile completeness")}</span>
        <span className="font-bold text-slate-950 dark:text-white">{value}%</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-white/10">
        <div className="h-2 rounded-full bg-teal-500" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function CustomerMobileDetailRow({ label, value, accent = false }) {
  return (
    <div className="customer-mobile-detail-row">
      <span>{label}</span>
      <strong className={accent ? "is-accent" : ""}>{value || "-"}</strong>
    </div>
  )
}

function CustomerMobileMenuRow({
  icon,
  label,
  trailingIcon = "chevronRight",
  onClick,
  danger = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`customer-mobile-profile-row ${danger ? "is-danger" : ""}`}
    >
      <DashboardIcon name={icon} className="h-8 w-8" />
      <span className="customer-mobile-profile-row-copy">
        <strong>{label}</strong>
      </span>
      {trailingIcon ? <DashboardIcon name={trailingIcon} className="h-7 w-7" /> : <span aria-hidden="true" />}
    </button>
  )
}

function CustomerMobileDetailSheet({ title, rows, onClose }) {
  const { t } = usePreferences()
  if (!title || !rows?.length) return null

  return (
    <div className="customer-mobile-sheet-backdrop" role="presentation" onClick={onClose}>
      <section
        className="customer-mobile-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="customer-mobile-sheet-handle" />
        <div className="customer-mobile-sheet-header">
          <div>
            <h3>{title}</h3>
            <p>{t("customer.profile.sheet_subtitle", "Data mapped from your existing service registration.")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("customer.profile.sheet_close", "Close detail")}>
            <DashboardIcon name="x" className="h-5 w-5" />
          </button>
        </div>
        <div className="customer-mobile-sheet-body">
          {rows.map((row) => (
            <CustomerMobileDetailRow
              key={row.label}
              label={row.label}
              value={row.value}
              accent={row.accent}
            />
          ))}
        </div>
      </section>
    </div>
  )
}

function CustomerMobileProfile({
  user,
  application,
  displayName,
  initials,
  completeness,
  supportUrl,
  onLogout,
  activeSection,
  onSectionChange,
}) {
  const { t } = usePreferences()
  const addressParts = splitAddressParts(application?.address)
  const serviceSummary = packageSummary(application)
  const sectionRows = {
    account: [
      { label: t("customer.profile.label.full_name", "Full name"), value: displayName },
      { label: t("customer.profile.label.email", "Email"), value: user?.email || application?.email },
      { label: t("customer.profile.label.whatsapp", "WhatsApp"), value: application?.phone || user?.phone },
      { label: t("customer.profile.label.customer_type", "Customer type"), value: formatLabel(application?.customer_type) },
      { label: t("customer.profile.label.business_name", "Business name"), value: application?.business_name || "-" },
      { label: t("customer.profile.label.account_role", "Account role"), value: getRoleLabel(user?.role || user?.requested_role) },
    ],
    service: [
      { label: t("customer.profile.label.application_code", "Application code"), value: application?.application_code },
      { label: t("customer.profile.label.customer_name", "Customer name"), value: application?.customer_name || displayName },
      { label: t("customer.profile.label.service_area", "Service area"), value: application?.service_area || application?.district },
      { label: t("customer.profile.label.main_address", "Main address"), value: addressParts.main },
      { label: t("customer.profile.label.address_note", "Address note"), value: addressParts.note || "-" },
      { label: t("customer.profile.label.village", "Village"), value: application?.village },
      { label: t("customer.profile.label.district", "District"), value: application?.district },
      { label: t("customer.profile.label.city_regency", "City / Regency"), value: application?.city_regency },
      { label: t("customer.profile.label.non_organic_package", "Non-organic package"), value: formatPackageName(application?.non_organic_package) },
      { label: t("customer.profile.label.organic_package", "Organic package"), value: formatPackageName(application?.organic_package) },
    ],
    billing: [
      { label: t("customer.profile.label.application_status", "Application status"), value: formatLabel(application?.status) },
      { label: t("customer.profile.label.payment_status", "Payment status"), value: formatLabel(application?.payment_status), accent: true },
      { label: t("customer.profile.label.subscription_status", "Subscription status"), value: formatLabel(application?.subscription_status), accent: true },
      { label: t("customer.profile.label.active_package", "Active package"), value: serviceSummary },
      { label: t("customer.profile.label.pickup_days", "Pickup days"), value: formatPickupDays(application?.pickup_day_preferences || [application?.pickup_day].filter(Boolean)) },
      { label: t("customer.profile.label.frequency", "Frequency"), value: application?.frequency_per_week ? t("customer.profile.value.per_week", "{count}x per week", { count: application.frequency_per_week }) : "-" },
      { label: t("customer.profile.label.subscription_duration", "Subscription duration"), value: application?.subscription_months ? t("customer.profile.value.months", "{count} months", { count: application.subscription_months }) : "-" },
      { label: t("customer.profile.label.service_start", "Service start"), value: formatDate(application?.preferred_start_date) },
      { label: t("customer.profile.label.paid_date", "Payment date"), value: formatDate(application?.paid_at) },
      { label: t("customer.profile.label.active_since", "Active since"), value: formatDate(application?.activated_at) },
    ],
  }
  const sectionTitle = {
    account: t("customer.profile.section_title_account", "Account Information"),
    service: t("customer.profile.section_title_service", "Service Identity"),
    billing: t("customer.profile.section_title_billing", "Subscription & Billing Details"),
  }[activeSection] || ""

  return (
    <div className="customer-mobile-page customer-mobile-profile">
      <div className="customer-mobile-content">
        <section className="customer-mobile-profile-identity">
          <div className="customer-mobile-avatar">{initials || "C"}</div>
          <div className="customer-mobile-profile-copy">
            <h2>{displayName}</h2>
            <p>{user?.email || application?.email || "-"}</p>
          </div>
        </section>

        <section className="customer-mobile-completion-card">
          <div>
            <span>{t("customer.profile.completeness", "Profile completeness")}</span>
            <strong>{completeness}%</strong>
          </div>
          <div className="customer-mobile-progress-track">
            <span style={{ width: `${completeness}%` }} />
          </div>
        </section>

        <a href={supportUrl} className="customer-mobile-support-link">
          <span className="customer-mobile-support-copy">
            <small>{t("customer.profile.support_prompt", "Need to change your subscription details?")}</small>
            <strong>{t("customer.profile.support_cta", "Contact us to help update the details")}</strong>
          </span>
          <DashboardIcon name="arrowRight" className="h-5 w-5" />
        </a>

        <p className="customer-mobile-section-title">{t("customer.profile.section_group", "SERVICE & ACCOUNT")}</p>
        <div className="customer-mobile-profile-list">
          <CustomerMobileMenuRow
            icon="profile"
            label={t("customer.profile.menu_account", "Account Information")}
            onClick={() => onSectionChange("account")}
          />
          <CustomerMobileMenuRow
            icon="layers"
            label={t("customer.profile.menu_service", "Service Identity")}
            onClick={() => onSectionChange("service")}
          />
          <CustomerMobileMenuRow
            icon="clipboard"
            label={t("customer.profile.menu_billing", "Subscription Details")}
            onClick={() => onSectionChange("billing")}
          />
          <CustomerMobileMenuRow
            icon="logout"
            label={t("customer.profile.logout", "Log out")}
            trailingIcon={null}
            danger
            onClick={() => {
              onLogout()
            }}
          />
        </div>
       
        {/* <div className="customer-mobile-profile-list">
           <CustomerMobileMenuRow icon="shield" label="Kebijakan Privasi" trailingIcon="arrowRight" onClick={() => {}} /> 
          <CustomerMobileMenuRow icon="logout" label="Keluar" trailingIcon="chevronRight" onClick={onLogout} danger />
        </div> */}
      </div>

      <CustomerMobileDetailSheet
        title={sectionTitle}
        rows={activeSection ? sectionRows[activeSection] : []}
        onClose={() => onSectionChange("")}
      />
    </div>
  )
}

export default function CustomerProfile() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = usePreferences()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [activeSection, setActiveSection] = useState("")

  async function loadOverview() {
    setLoading(true)
    setError("")
    try {
      setOverview(await getCustomerServiceOverview())
    } catch (loadError) {
      setError(loadError.message || t("customer.profile.load_failed", "Failed to load customer profile."))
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
  const displayName = formatCustomerName(application?.business_name || application?.customer_name || user?.full_name || user?.username || "Customer")
  const supportSubject = encodeURIComponent(`Perubahan data langganan ${application?.application_code || ""}`.trim())
  const supportBody = encodeURIComponent(
    `Hi, saya ingin mengajukan perubahan data langganan.\n\nAplikasi: ${application?.application_code || "-"}\nNama: ${displayName}\nPaket aktif: ${packageSummary(application)}\n`
  )
  const supportUrl = import.meta.env.VITE_CUSTOMER_SUPPORT_URL || `mailto:${CUSTOMER_TEST_SUPPORT_EMAIL}?subject=${supportSubject}&body=${supportBody}`
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")

  useEffect(() => {
    document.body.classList.toggle("customer-mobile-sheet-open", Boolean(activeSection))
    return () => document.body.classList.remove("customer-mobile-sheet-open")
  }, [activeSection])

  const completeness = useMemo(() => {
    const checks = [
      user?.full_name || application?.customer_name,
      user?.email || application?.email,
      application?.phone,
      application?.address,
      application?.service_area,
      application?.pickup_day || application?.pickup_day_preferences?.[0],
      application?.non_organic_package !== "none" || application?.organic_package !== "none",
      application?.preferred_start_date,
      application?.payment_status === "paid" || application?.subscription_status === "active",
    ]
    return Math.round((checks.filter(Boolean).length / checks.length) * 100)
  }, [application, user])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  return (
    <DriverLayout
      brand={t("customer.profile.brand", "Customer Portal")}
      accountLabel={t("customer.profile.account_label", "Waste Collection Customer")}
      menu={customerMenu}
      mobileTitle={`${t("customer.profile.greeting", "Hi, {name}!", { name: displayName })} 👋`}
      mobileSubtitle={t("customer.profile.brand", "Customer Portal")}
      shellClassName="customer-role-mobile-shell"
    >
      <CustomerMobileProfile
        user={user}
        application={application}
        displayName={displayName}
        initials={initials}
        completeness={completeness}
        supportUrl={supportUrl}
        onLogout={handleLogout}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
      />

      <div className="customer-desktop-content mx-auto max-w-6xl space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-900">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-xl font-bold text-white">
                {initials || "C"}
              </div>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">{t("customer.profile.desktop_eyebrow", "Customer Profile")}</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">{displayName}</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("customer.profile.account_suffix", "{role} account", { role: getRoleLabel(user?.role || user?.requested_role) })}</p>
              </div>
            </div>
            <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
              {t("customer.profile.refresh", "Refresh")}
            </button>
          </div>
        </section>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            {t("customer.profile.loading", "Loading profile...")}
          </div>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
              <ProfileCard title={t("customer.profile.card_account", "Account")}>
                <div className="space-y-5">
                  <CompletenessBar value={completeness} />
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label={t("customer.profile.label.full_name", "Full name")} value={user?.full_name || application?.customer_name} />
                    <InfoRow label={t("customer.profile.label.email", "Email")} value={user?.email || application?.email} />
                    <InfoRow label={t("customer.profile.label.username", "Username")} value={user?.username} />
                    <InfoRow label={t("customer.profile.label.role", "Role")} value={getRoleLabel(user?.role || user?.requested_role)} />
                    <InfoRow label={t("customer.profile.label.approval_status", "Approval status")} value={formatLabel(user?.status)} />
                  </dl>
                </div>
              </ProfileCard>

              <ProfileCard
                title={t("customer.profile.card_service_identity", "Service Identity")}
                action={
                  <button onClick={() => navigate("/customer/service-registration")} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700">
                    {t("customer.profile.update_service", "Update Service")}
                  </button>
                }
              >
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label={t("customer.profile.label.application_code", "Application code")} value={application.application_code} />
                    <InfoRow label={t("customer.profile.label.customer_type", "Customer type")} value={formatLabel(application.customer_type)} />
                    <InfoRow label={t("customer.profile.label.business_name", "Business name")} value={application.business_name} />
                    <InfoRow label={t("customer.profile.label.phone", "Phone")} value={application.phone} />
                    <InfoRow label={t("customer.profile.label.service_type", "Service type")} value={formatLabel(application.service_type)} />
                    <InfoRow label={t("customer.profile.label.package", "Package")} value={[application.non_organic_package, application.organic_package].filter((item) => item && item !== "none").map(formatPackageName).join(" + ")} />
                  </dl>
                ) : (
                  <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-6 text-sm leading-6 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-100">
                    {t("customer.profile.empty_service", "No service application has been submitted yet. Complete service registration so your pickup address and package can be linked to this profile.")}
                  </div>
                )}
              </ProfileCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <ProfileCard title={t("customer.profile.card_pickup_address", "Pickup Address")}>
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label={t("customer.profile.label.address", "Address")} value={application.address} />
                    <InfoRow label={t("customer.profile.label.village", "Village")} value={application.village} />
                    <InfoRow label={t("customer.profile.label.district", "District")} value={application.district} />
                    <InfoRow label={t("customer.profile.label.city_regency", "City / Regency")} value={application.city_regency} />
                    <InfoRow label={t("customer.profile.label.service_area", "Service area")} value={application.service_area} />
                    <InfoRow label={t("customer.profile.label.preferred_start", "Preferred start")} value={formatDate(application.preferred_start_date)} />
                  </dl>
                ) : (
                  <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">{t("customer.profile.empty_pickup", "Pickup address will appear after service registration.")}</p>
                )}
              </ProfileCard>

              <ProfileCard title={t("customer.profile.card_subscription", "Subscription")}>
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label={t("customer.profile.label.application_status", "Application status")} value={formatLabel(application.status)} />
                    <InfoRow label={t("customer.profile.label.payment_status", "Payment status")} value={formatLabel(application.payment_status)} />
                    <InfoRow label={t("customer.profile.label.subscription", "Subscription")} value={formatLabel(application.subscription_status)} />
                    <InfoRow label={t("customer.profile.label.duration", "Duration")} value={t("customer.profile.value.months", "{count} months", { count: application.subscription_months || 6 })} />
                    <InfoRow label={t("customer.profile.label.paid_at", "Paid at")} value={formatDate(application.paid_at)} />
                    <InfoRow label={t("customer.profile.label.activated_at", "Activated at")} value={formatDate(application.activated_at)} />
                  </dl>
                ) : (
                  <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">{t("customer.profile.empty_subscription", "Subscription details will appear once the service application exists.")}</p>
                )}
              </ProfileCard>
            </div>
          </>
        )}
      </div>
    </DriverLayout>
  )
}

import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import DashboardIcon from "../../components/layout/DashboardIcon"
import DriverLayout from "../../components/layout/DriverLayout"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useAuth } from "../../hooks/useAuth"
import { getCustomerServiceOverview } from "../../lib/serviceRegistrationApi"
import { supabase } from "../../lib/supabase"
import { getRoleLabel } from "../../utils/authFlow"
import { customerMenu } from "./customerNavigation"

const CUSTOMER_TEST_SUPPORT_EMAIL = "customer-testing@wastecollection.test"

const PACKAGE_LABELS = {
  medium_40l: "Medium 40L",
  large_120l: "Large 120L",
  extra_large_200l: "Extra Large 200L",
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
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-500 dark:text-slate-400">Profile completeness</span>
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
            <p>Data dipetakan dari service registration yang sudah ada.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup detail">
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
  const addressParts = splitAddressParts(application?.address)
  const serviceSummary = packageSummary(application)
  const sectionRows = {
    account: [
      { label: "Nama lengkap", value: displayName },
      { label: "Email", value: user?.email || application?.email },
      { label: "WhatsApp", value: application?.phone || user?.phone },
      { label: "Tipe pelanggan", value: formatLabel(application?.customer_type) },
      { label: "Nama usaha", value: application?.business_name || "-" },
      { label: "Role akun", value: getRoleLabel(user?.role || user?.requested_role) },
    ],
    service: [
      { label: "Kode aplikasi", value: application?.application_code },
      { label: "Nama pelanggan", value: application?.customer_name || displayName },
      { label: "Area layanan", value: application?.service_area || application?.district },
      { label: "Alamat utama", value: addressParts.main },
      { label: "Catatan alamat", value: addressParts.note || "-" },
      { label: "Kelurahan / Desa", value: application?.village },
      { label: "Kecamatan", value: application?.district },
      { label: "Kota / Kabupaten", value: application?.city_regency },
      { label: "Paket non-organik", value: formatPackageName(application?.non_organic_package) },
      { label: "Paket organik", value: formatPackageName(application?.organic_package) },
    ],
    billing: [
      { label: "Status aplikasi", value: formatLabel(application?.status) },
      { label: "Status pembayaran", value: formatLabel(application?.payment_status), accent: true },
      { label: "Status langganan", value: formatLabel(application?.subscription_status), accent: true },
      { label: "Paket aktif", value: serviceSummary },
      { label: "Hari penjemputan", value: formatPickupDays(application?.pickup_day_preferences || [application?.pickup_day].filter(Boolean)) },
      { label: "Frekuensi", value: application?.frequency_per_week ? `${application.frequency_per_week}x seminggu` : "-" },
      { label: "Durasi langganan", value: application?.subscription_months ? `${application.subscription_months} bulan` : "-" },
      { label: "Mulai layanan", value: formatDate(application?.preferred_start_date) },
      { label: "Tanggal bayar", value: formatDate(application?.paid_at) },
      { label: "Aktif sejak", value: formatDate(application?.activated_at) },
    ],
  }
  const sectionTitle = {
    account: "Informasi Akun",
    service: "Identitas Layanan",
    billing: "Detail Langganan & Tagihan",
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
            <span>Kelengkapan Profil</span>
            <strong>{completeness}%</strong>
          </div>
          <div className="customer-mobile-progress-track">
            <span style={{ width: `${completeness}%` }} />
          </div>
        </section>

        <a href={supportUrl} className="customer-mobile-support-link">
          <span className="customer-mobile-support-copy">
            <small>Ada perubahan data langganan?</small>
            <strong>Hubungi kami untuk bantu update detailnya</strong>
          </span>
          <DashboardIcon name="arrowRight" className="h-5 w-5" />
        </a>

        <p className="customer-mobile-section-title">SERVICE & ACCOUNT</p>
        <div className="customer-mobile-profile-list">
          <CustomerMobileMenuRow
            icon="profile"
            label="Informasi Akun"
            onClick={() => onSectionChange("account")}
          />
          <CustomerMobileMenuRow
            icon="layers"
            label="Identitas Layanan"
            onClick={() => onSectionChange("service")}
          />
          <CustomerMobileMenuRow
            icon="clipboard"
            label="Detail Langganan"
            onClick={() => onSectionChange("billing")}
          />
          <CustomerMobileMenuRow
            icon="logout"
            label="Keluar"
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
      setError(loadError.message || "Failed to load customer profile.")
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
      brand="Customer Portal"
      accountLabel="Waste Collection Customer"
      menu={customerMenu}
      mobileTitle={`Hi, ${displayName}! 👋`}
      mobileSubtitle="Customer Portal"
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
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-600 dark:text-teal-300">Customer Profile</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">{displayName}</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{getRoleLabel(user?.role || user?.requested_role)} account</p>
              </div>
            </div>
            <button onClick={loadOverview} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:text-slate-200">
              Refresh
            </button>
          </div>
        </section>

        {error ? <NoticeBanner message={error} tone="error" onClose={() => setError("")} /> : null}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
            Loading profile...
          </div>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
              <ProfileCard title="Account">
                <div className="space-y-5">
                  <CompletenessBar value={completeness} />
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label="Full name" value={user?.full_name || application?.customer_name} />
                    <InfoRow label="Email" value={user?.email || application?.email} />
                    <InfoRow label="Username" value={user?.username} />
                    <InfoRow label="Role" value={getRoleLabel(user?.role || user?.requested_role)} />
                    <InfoRow label="Approval status" value={formatLabel(user?.status)} />
                  </dl>
                </div>
              </ProfileCard>

              <ProfileCard
                title="Service Identity"
                action={
                  <button onClick={() => navigate("/customer/service-registration")} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700">
                    Update Service
                  </button>
                }
              >
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label="Application code" value={application.application_code} />
                    <InfoRow label="Customer type" value={formatLabel(application.customer_type)} />
                    <InfoRow label="Business name" value={application.business_name} />
                    <InfoRow label="Phone" value={application.phone} />
                    <InfoRow label="Service type" value={formatLabel(application.service_type)} />
                    <InfoRow label="Package" value={[application.non_organic_package, application.organic_package].filter((item) => item && item !== "none").map(formatLabel).join(" + ")} />
                  </dl>
                ) : (
                  <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-6 text-sm leading-6 text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-100">
                    No service application has been submitted yet. Complete service registration so your pickup address and package can be linked to this profile.
                  </div>
                )}
              </ProfileCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <ProfileCard title="Pickup Address">
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label="Address" value={application.address} />
                    <InfoRow label="Village" value={application.village} />
                    <InfoRow label="District" value={application.district} />
                    <InfoRow label="City / Regency" value={application.city_regency} />
                    <InfoRow label="Service area" value={application.service_area} />
                    <InfoRow label="Preferred start" value={formatDate(application.preferred_start_date)} />
                  </dl>
                ) : (
                  <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">Pickup address will appear after service registration.</p>
                )}
              </ProfileCard>

              <ProfileCard title="Subscription">
                {application ? (
                  <dl className="rounded-2xl border border-slate-100 px-4 dark:border-white/10">
                    <InfoRow label="Application status" value={formatLabel(application.status)} />
                    <InfoRow label="Payment status" value={formatLabel(application.payment_status)} />
                    <InfoRow label="Subscription" value={formatLabel(application.subscription_status)} />
                    <InfoRow label="Duration" value={`${application.subscription_months || 6} months`} />
                    <InfoRow label="Paid at" value={formatDate(application.paid_at)} />
                    <InfoRow label="Activated at" value={formatDate(application.activated_at)} />
                  </dl>
                ) : (
                  <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">Subscription details will appear once the service application exists.</p>
                )}
              </ProfileCard>
            </div>
          </>
        )}
      </div>
    </DriverLayout>
  )
}

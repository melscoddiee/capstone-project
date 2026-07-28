import { useEffect, useMemo, useState } from "react"

import DashboardIcon from "../../components/layout/DashboardIcon"
import AdminLayout from "../../components/layout/AdminLayout"
import AccountSecurityPanel from "../../components/profile/AccountSecurityPanel"
import { useAuth } from "../../context/AuthContext"
import { getAccountsByRole } from "../../lib/adminApi"
import { supabase } from "../../lib/supabase"
import { getEffectiveRole, getRoleLabel } from "../../utils/authFlow"
import { sanitizeFullName, validateFullName } from "../../utils/authValidation"

function ProfileField({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 break-words text-sm font-semibold text-slate-900">{value || "-"}</p>
    </div>
  )
}

function SummaryCard({ label, value, helper, icon }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <DashboardIcon name={icon} className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-500">{helper}</p>
    </div>
  )
}

export default function AdminProfile() {
  const { user, refreshUser } = useAuth()
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    phone: "",
    site: "",
  })
  const [accountSummary, setAccountSummary] = useState({
    vendors: 0,
    drivers: 0,
    procurement: 0,
    pendingVendors: 0,
  })
  const [loadingSummary, setLoadingSummary] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const role = getEffectiveRole(user)
  const isSuperAdmin = role === "super_admin"

  useEffect(() => {
    setForm({
      full_name: user?.full_name || "",
      username: user?.username || "",
      phone: user?.phone || "",
      site: user?.site || "Operations Administration",
    })
  }, [user])

  useEffect(() => {
    if (!isSuperAdmin) {
      setLoadingSummary(false)
      setAccountSummary({
        vendors: "Scoped",
        drivers: "Scoped",
        procurement: "Restricted",
        pendingVendors: "Restricted",
      })
      return
    }

    async function loadSummary() {
      setLoadingSummary(true)

      try {
        const [vendors, drivers, procurement] = await Promise.all([
          getAccountsByRole("vendor").catch(() => []),
          getAccountsByRole("driver").catch(() => []),
          getAccountsByRole("procurement_staff").catch(() => []),
        ])

        setAccountSummary({
          vendors: vendors.length,
          drivers: drivers.length,
          procurement: procurement.length,
          pendingVendors: vendors.filter((item) => item.status !== "approved").length,
        })
      } finally {
        setLoadingSummary(false)
      }
    }

    void loadSummary()
  }, [isSuperAdmin])

  const displayName = user?.full_name || user?.username || "Admin User"
  const initials = useMemo(() => {
    return displayName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((item) => item.charAt(0))
      .join("")
      .toUpperCase()
  }, [displayName])

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: field === "full_name" ? sanitizeFullName(value) : value,
    }))
  }

  async function handleSaveProfile(event) {
    event.preventDefault()

    if (!user?.id) {
      setError("Profile session is not available.")
      return
    }

    setSaving(true)
    setError("")
    setNotice("")

    try {
      const fullNameError = validateFullName(form.full_name)
      if (fullNameError) {
        throw new Error(fullNameError)
      }

      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: form.full_name.trim(),
          username: form.username.trim(),
          phone: form.phone.trim(),
          site: form.site.trim(),
        })
        .eq("id", user.id)

      if (updateError) {
        throw updateError
      }

      await refreshUser()
      setNotice("Profile updated successfully.")
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
            Admin Profile
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Account settings and security
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
            Manage your admin identity, password, logout, and account security from one profile page.
          </p>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {notice}
          </div>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
          <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-950 text-xl font-semibold text-white">
                {initials || "A"}
              </div>
              <div className="min-w-0">
                <p className="truncate text-2xl font-semibold text-slate-950">{displayName}</p>
                <p className="mt-1 text-sm font-medium text-teal-700">{getRoleLabel(role)}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-3">
              <ProfileField label="Name" value={displayName} />
              <ProfileField label="Email" value={user?.email} />
              <ProfileField label="Role" value={getRoleLabel(role)} />
              <ProfileField label="Workspace" value={user?.site || "Operations Administration"} />
            </div>
          </section>

          <form onSubmit={handleSaveProfile} className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <DashboardIcon name="user" className="h-5 w-5 text-teal-700" />
              <p className="text-xl font-semibold text-slate-950">Edit profile</p>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {[
                ["full_name", "Full Name"],
                ["username", "Username"],
                ["phone", "Phone"],
                ["site", "Workspace"],
              ].map(([field, label]) => (
                <label key={field} className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">{label}</span>
                  <input
                    value={form[field]}
                    onChange={(event) => updateField(field, event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </label>
              ))}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <DashboardIcon name="check" className="h-4 w-4" />
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </div>

        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
            <p className="text-xl font-semibold text-slate-950">Operational access summary</p>
          </div>

          {loadingSummary ? (
            <div className="mt-6 grid gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-28 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {isSuperAdmin ? (
                <>
                  <SummaryCard label="Vendor Accounts" value={accountSummary.vendors} helper="Vendor profiles in super admin scope" icon="building" />
                  <SummaryCard label="Pending Vendors" value={accountSummary.pendingVendors} helper="Need review or follow-up" icon="shield" />
                  <SummaryCard label="Driver Accounts" value={accountSummary.drivers} helper="Driver account management" icon="users" />
                  <SummaryCard label="Procurement Staff" value={accountSummary.procurement} helper="DSS evaluator accounts" icon="clipboard" />
                </>
              ) : (
                <>
                  <SummaryCard label="Route Module" value="Full" helper="Operational route workspace access" icon="activity" />
                  <SummaryCard label="Vendor Selection" value="Restricted" helper="Handled by procurement staff and super admin" icon="building" />
                  <SummaryCard label="Account Management" value="Restricted" helper="Managed only by super admin" icon="shield" />
                  <SummaryCard label="Approval Scope" value="Route Ops" helper="Focus on route execution and monitoring" icon="clipboard" />
                </>
              )}
            </div>
          )}
        </section>

        <AccountSecurityPanel accountType="admin" />
      </div>
    </AdminLayout>
  )
}

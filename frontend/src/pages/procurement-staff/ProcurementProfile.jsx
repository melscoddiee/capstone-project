import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import AccountSecurityPanel from "../../components/profile/AccountSecurityPanel"
import { useAuth } from "../../context/AuthContext"
import { supabase } from "../../lib/supabase"
import { getVendorDashboardSummary, getVendorEvaluationRanking } from "../../lib/vendorsApi"
import { getRoleLabel } from "../../utils/authFlow"

function formatDate(value) {
  if (!value) {
    return "-"
  }

  return new Date(value).toLocaleString("id-ID")
}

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

export default function ProcurementProfile() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [summary, setSummary] = useState(null)
  const [rankings, setRankings] = useState([])
  const [profileForm, setProfileForm] = useState({
    full_name: "",
    username: "",
    phone: "",
    site: "",
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  useEffect(() => {
    setProfileForm({
      full_name: user?.full_name || "",
      username: user?.username || "",
      phone: user?.phone || "",
      site: user?.site || "Procurement and Vendor Governance",
    })
  }, [user])

  useEffect(() => {
    async function loadProfileSummary() {
      setLoading(true)
      setError("")

      try {
        const [summaryData, rankingData] = await Promise.all([
          getVendorDashboardSummary(),
          getVendorEvaluationRanking().catch(() => []),
        ])
        setSummary(summaryData)
        setRankings(rankingData)
      } catch (nextError) {
        setError(nextError.message)
      } finally {
        setLoading(false)
      }
    }

    loadProfileSummary()
  }, [])

  function updateProfileField(field, value) {
    setProfileForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSaveProfile(event) {
    event.preventDefault()

    if (!user?.id) {
      setError("Profile session is not available.")
      return
    }

    setSavingProfile(true)
    setError("")
    setNotice("")

    try {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: profileForm.full_name.trim(),
          username: profileForm.username.trim(),
          phone: profileForm.phone.trim(),
          site: profileForm.site.trim(),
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
      setSavingProfile(false)
    }
  }

  const displayName = user?.full_name || user?.username || "Procurement Staff"
  const email = user?.email || "-"
  const role = user?.role || user?.requested_role || "procurement"
  const vendorSummary = summary?.vendors || {}
  const totalVendorCount = vendorSummary.total ?? 0
  const approvedCount = vendorSummary.approved ?? 0
  const pendingCount = vendorSummary.pending ?? 0
  const readyCount = vendorSummary.ready_for_evaluation ?? 0
  const latestEvaluation = rankings[0]
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((item) => item.charAt(0))
    .join("")
    .toUpperCase()

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-teal-600">
                Procurement Profile
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                Account and activity summary
              </h1>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-500">
                Review procurement staff identity, department context, and current vendor decision activity.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/procurement/evaluation")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
            >
              <DashboardIcon name="clipboard" className="h-4 w-4" />
              Evaluation Queue
            </button>
          </div>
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
                {initials || "P"}
              </div>
              <div className="min-w-0">
                <p className="truncate text-2xl font-semibold text-slate-950">{displayName}</p>
                <p className="mt-1 text-sm font-medium text-teal-700">{getRoleLabel(role)}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-3">
              <ProfileField label="Name" value={displayName} />
              <ProfileField label="Email" value={email} />
              <ProfileField label="Role" value={getRoleLabel(role)} />
              <ProfileField label="Department" value={user?.site || "Procurement and Vendor Governance"} />
            </div>
          </section>

          <form onSubmit={handleSaveProfile} className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <DashboardIcon name="user" className="h-5 w-5 text-teal-700" />
              <p className="text-xl font-semibold text-slate-950">Edit profile</p>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">Full Name</span>
                <input
                  value={profileForm.full_name}
                  onChange={(event) => updateProfileField("full_name", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">Username</span>
                <input
                  value={profileForm.username}
                  onChange={(event) => updateProfileField("username", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">Phone</span>
                <input
                  value={profileForm.phone}
                  onChange={(event) => updateProfileField("phone", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-slate-700">Department</span>
                <input
                  value={profileForm.site}
                  onChange={(event) => updateProfileField("site", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <DashboardIcon name="check" className="h-4 w-4" />
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        </div>

        <section className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <DashboardIcon name="activity" className="h-5 w-5 text-teal-700" />
              <p className="text-xl font-semibold text-slate-950">Activity summary</p>
            </div>

            {loading ? (
              <div className="mt-6 rounded-lg border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
                Loading activity summary...
              </div>
            ) : (
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <SummaryCard label="Total Vendors" value={totalVendorCount} helper="Vendor profiles visible to procurement" icon="users" />
                <SummaryCard label="Approved Vendors" value={approvedCount} helper="Approved by verification flow" icon="check" />
                <SummaryCard label="Ready for Evaluation" value={readyCount} helper="Ready to be scored by procurement" icon="clipboard" />
                <SummaryCard label="Pending Verification" value={pendingCount} helper="Waiting for profile or document progress" icon="shield" />
              </div>
            )}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1fr_0.85fr]">
          <div className="rounded-lg border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xl font-semibold text-slate-950">Latest DSS activity</p>
                <p className="mt-1 text-sm text-slate-500">Most recent vendor evaluation visible to procurement.</p>
              </div>
              <DashboardIcon name="clock" className="h-5 w-5 text-teal-700" />
            </div>

            <div className="mt-5 rounded-lg bg-slate-50 p-5">
              <p className="text-sm font-semibold text-slate-950">
                {latestEvaluation ? latestEvaluation.vendor_name : "No evaluation submitted yet"}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {latestEvaluation
                  ? `Score ${latestEvaluation.total_score}, ML prediction ${latestEvaluation.ml_prediction || latestEvaluation.status}, submitted ${formatDate(latestEvaluation.created_at)}.`
                  : "Open the vendor evaluation queue to start scoring approved vendors."}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-sky-100 bg-sky-50 p-6 text-sky-800 shadow-sm">
            <div className="flex items-center gap-3">
              <DashboardIcon name="info" className="h-5 w-5" />
              <p className="text-xl font-semibold text-sky-950">Procurement responsibility</p>
            </div>
            <p className="mt-4 text-sm leading-6">
              KPI scores and ML predictions are decision support signals. Procurement remains responsible for reviewing evidence, applying consistent scoring, and making final vendor decisions.
            </p>
          </div>
        </section>

        <AccountSecurityPanel accountType="procurement" />
      </div>
    </ProcurementLayout>
  )
}

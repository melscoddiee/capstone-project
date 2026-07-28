import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../../components/layout/DashboardIcon"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import AccountSecurityPanel from "../../components/profile/AccountSecurityPanel"
import { useAuth } from "../../context/AuthContext"
import { usePreferences } from "../../hooks/usePreferences"
import { supabase } from "../../lib/supabase"
import { getVendorDashboardSummary, getVendorEvaluationRanking } from "../../lib/vendorsApi"
import { getRoleLabel } from "../../utils/authFlow"
import { sanitizeFullName, validateFullName } from "../../utils/authValidation"

function formatDate(value, language) {
  if (!value) return "-"
  return new Date(value).toLocaleString(language === "id" ? "id-ID" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function StatPill({ label, value, tone = "slate" }) {
  const tones = {
    slate: "text-slate-700 dark:text-slate-200",
    teal: "text-teal-700 dark:text-teal-300",
    emerald: "text-emerald-700 dark:text-emerald-300",
    amber: "text-amber-700 dark:text-amber-300",
  }
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2 last:border-b-0 dark:border-slate-800">
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-sm font-semibold ${tones[tone]}`}>{value}</span>
    </div>
  )
}

export default function ProcurementProfile() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const { t, language } = usePreferences()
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
    setProfileForm((current) => ({
      ...current,
      [field]: field === "full_name" ? sanitizeFullName(value) : value,
    }))
  }

  async function handleSaveProfile(event) {
    event.preventDefault()
    if (!user?.id) {
      setError(t("procurement.profile.session_unavailable", "Profile session is not available."))
      return
    }
    setSavingProfile(true)
    setError("")
    setNotice("")
    try {
      const fullNameError = validateFullName(profileForm.full_name, t)
      if (fullNameError) throw new Error(fullNameError)

      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: profileForm.full_name.trim(),
          username: profileForm.username.trim(),
          phone: profileForm.phone.trim(),
          site: profileForm.site.trim(),
        })
        .eq("id", user.id)
      if (updateError) throw updateError
      await refreshUser()
      setNotice(t("procurement.profile.updated", "Profile updated successfully."))
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setSavingProfile(false)
    }
  }

  const displayName = user?.full_name || user?.username || t("procurement.profile.staff", "Procurement Staff")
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
      <div className="space-y-4">
        {/* Compact Header */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-600 dark:text-teal-300">
                {t("procurement.profile.title", "Procurement Profile")}
              </p>
              <h1 className="mt-0.5 text-xl font-semibold text-slate-950 dark:text-white">
                {t("procurement.profile.subtitle", "Account & activity")}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => navigate("/procurement/evaluation")}
              className="inline-flex h-9 items-center gap-2 self-start rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              <DashboardIcon name="clipboard" className="h-3.5 w-3.5" />
              {t("procurement.profile.evaluation_queue", "Evaluation Queue")}
            </button>
          </div>
        </section>

        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-300/60 dark:bg-emerald-400/10 dark:text-emerald-100">
            {notice}
          </div>
        ) : null}

        {/* Main grid: Identity card (left) + Edit form (right) */}
        <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
          {/* Identity Card — Compact */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-base font-semibold text-white">
                {initials || "P"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold text-slate-950 dark:text-white">{displayName}</p>
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300">{t(`role.${role}`, getRoleLabel(role))}</p>
              </div>
            </div>

            <div className="mt-4 space-y-0.5">
              <StatPill label={t("common.email", "Email")} value={email} />
              <StatPill label={t("procurement.profile.department", "Department")} value={user?.site || t("procurement.profile.default_department", "Procurement & Vendor Governance")} />
              <StatPill label={t("common.phone", "Phone")} value={user?.phone || "-"} />
              <StatPill label={t("procurement.profile.member_since", "Member since")} value={formatDate(user?.created_at, language)} />
            </div>
          </section>

          {/* Edit Form — Compact 2-column grid */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none"
          >
            <div className="flex items-center gap-2">
              <DashboardIcon name="pencil" className="h-4 w-4 text-teal-700 dark:text-teal-300" />
              <p className="text-base font-semibold text-slate-950 dark:text-white">{t("procurement.profile.edit_profile", "Edit Profile")}</p>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("procurement.profile.full_name", "Full Name")}</span>
                <input
                  value={profileForm.full_name}
                  onChange={(event) => updateProfileField("full_name", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("common.username", "Username")}</span>
                <input
                  value={profileForm.username}
                  onChange={(event) => updateProfileField("username", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("common.phone", "Phone")}</span>
                <input
                  value={profileForm.phone}
                  onChange={(event) => updateProfileField("phone", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("procurement.profile.department", "Department")}</span>
                <input
                  value={profileForm.site}
                  onChange={(event) => updateProfileField("site", event.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-teal-600 px-4 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <DashboardIcon name="check" className="h-3.5 w-3.5" />
                {savingProfile ? t("common.saving", "Saving...") : t("procurement.profile.save", "Save Profile")}
              </button>
            </div>
          </form>
        </div>

        {/* Activity Summary — Inline stats */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <DashboardIcon name="activity" className="h-4 w-4 text-teal-700 dark:text-teal-300" />
              <p className="text-base font-semibold text-slate-950 dark:text-white">{t("procurement.profile.activity_summary", "Activity summary")}</p>
            </div>
            <p className="text-xs text-slate-400">{t("procurement.profile.pipeline_glance", "Vendor pipeline at a glance")}</p>
          </div>

          {loading ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400 dark:border-slate-700">
              {t("common.loading", "Loading…")}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
              {[
                { label: t("vendor.management.total_vendors", "Total Vendors"), value: totalVendorCount, icon: "users", tone: "teal" },
                { label: t("status.approved", "Approved"), value: approvedCount, icon: "check", tone: "emerald" },
                { label: t("procurement.dashboard.ready_evaluation", "Ready for Evaluation"), value: readyCount, icon: "clipboard", tone: "teal" },
                { label: t("procurement.dashboard.pending_reviews", "Pending Verification"), value: pendingCount, icon: "shield", tone: "amber" },
              ].map((stat) => {
                const tones = {
                  teal: "bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-100",
                  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-100",
                  amber: "bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-100",
                }
                return (
                  <div
                    key={stat.label}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tones[stat.tone]}`}>
                      <DashboardIcon name={stat.icon} className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                      <p className="text-lg font-semibold text-slate-950 dark:text-white">{stat.value}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Latest DSS activity — Compact horizontal */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-950 dark:text-white">{t("procurement.profile.latest_activity", "Latest DSS activity")}</p>
              <DashboardIcon name="clock" className="h-4 w-4 text-teal-700 dark:text-teal-300" />
            </div>
            {latestEvaluation ? (
              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-900/40">
                <p className="text-sm font-semibold text-slate-950 dark:text-white">{latestEvaluation.vendor_name}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>{t("procurement.profile.score", "Score")} <span className="font-semibold text-slate-700 dark:text-slate-200">{latestEvaluation.total_score}</span></span>
                  <span>{t("procurement.profile.ml", "ML")} <span className="font-semibold text-slate-700 dark:text-slate-200">{latestEvaluation.ml_prediction || latestEvaluation.status}</span></span>
                  <span>{t("procurement.profile.submitted", "Submitted")} <span className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(latestEvaluation.created_at, language)}</span></span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">{t("procurement.profile.no_evaluation", "No evaluation submitted yet. Open the evaluation queue to start scoring.")}</p>
            )}
          </div>

          <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100/30 p-4 text-sky-800 shadow-sm dark:border-sky-400/30 dark:from-sky-950/40 dark:to-sky-900/20 dark:text-sky-100">
            <div className="flex items-center gap-2">
              <DashboardIcon name="info" className="h-4 w-4" />
              <p className="text-sm font-semibold text-sky-950 dark:text-sky-100">{t("procurement.profile.responsibility", "Procurement responsibility")}</p>
            </div>
            <p className="mt-2 text-xs leading-5 text-sky-700 dark:text-sky-200">
              {t("procurement.profile.responsibility_desc", "KPI scores and ML predictions are decision support. Procurement remains responsible for reviewing evidence, applying consistent scoring, and making final vendor decisions.")}
            </p>
          </div>
        </section>

        <AccountSecurityPanel />
      </div>
    </ProcurementLayout>
  )
}

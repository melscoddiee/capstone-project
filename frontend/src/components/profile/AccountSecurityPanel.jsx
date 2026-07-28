import { useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../layout/DashboardIcon"
import { usePreferences } from "../../hooks/usePreferences"
import { supabase } from "../../lib/supabase"

export default function AccountSecurityPanel() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [passwordForm, setPasswordForm] = useState({
    password: "",
    confirmPassword: "",
  })
  const [savingPassword, setSavingPassword] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate("/login", { replace: true })
  }

  async function handlePasswordUpdate(event) {
    event.preventDefault()
    setError("")
    setNotice("")

    if (passwordForm.password.length < 8) {
      setError(t("validation.password_min", "Password must be at least 8 characters."))
      return
    }

    if (passwordForm.password !== passwordForm.confirmPassword) {
      setError(t("common.password_mismatch", "Passwords do not match."))
      return
    }

    setSavingPassword(true)

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: passwordForm.password,
      })

      if (updateError) {
        throw updateError
      }

      setPasswordForm({ password: "", confirmPassword: "" })
      setNotice(t("common.password_updated", "Password updated successfully."))
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-none">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <DashboardIcon name="shield" className="h-4 w-4 text-teal-700 dark:text-teal-300" />
            <p className="text-base font-semibold text-slate-900 dark:text-white">{t("common.account_security", "Account Security")}</p>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {t("common.account_security_desc", "Update your password or sign out of this session.")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10 dark:hover:text-teal-100"
        >
          <DashboardIcon name="logout" className="h-3.5 w-3.5" />
          {t("common.logout", "Logout")}
        </button>
      </div>

      {error ? (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-300/60 dark:bg-rose-400/10 dark:text-rose-100">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-300/60 dark:bg-emerald-400/10 dark:text-emerald-100">
          {notice}
        </div>
      ) : null}

      <form onSubmit={handlePasswordUpdate} className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("common.new_password", "New Password")}</span>
          <input
            type="password"
            value={passwordForm.password}
            onChange={(event) => setPasswordForm((current) => ({ ...current, password: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            placeholder={t("common.password_min_8", "Minimum 8 characters")}
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t("common.confirm_password", "Confirm Password")}</span>
          <input
            type="password"
            value={passwordForm.confirmPassword}
            onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-1 focus:ring-teal-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            placeholder={t("common.repeat_password", "Repeat new password")}
          />
        </label>

        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <DashboardIcon name="check" className="h-3.5 w-3.5" />
          {savingPassword ? t("common.processing", "Processing...") : t("common.update_password", "Update Password")}
        </button>
      </form>
    </section>
  )
}

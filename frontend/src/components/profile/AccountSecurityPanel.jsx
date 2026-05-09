import { useState } from "react"
import { useNavigate } from "react-router-dom"

import DashboardIcon from "../layout/DashboardIcon"
import { supabase } from "../../lib/supabase"

export default function AccountSecurityPanel({ accountType = "account" }) {
  const navigate = useNavigate()
  const [passwordForm, setPasswordForm] = useState({
    password: "",
    confirmPassword: "",
  })
  const [savingPassword, setSavingPassword] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteText, setDeleteText] = useState("")
  const [deleting, setDeleting] = useState(false)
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
      setError("Password must be at least 8 characters.")
      return
    }

    if (passwordForm.password !== passwordForm.confirmPassword) {
      setError("Password confirmation does not match.")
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
      setNotice("Password updated successfully.")
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setSavingPassword(false)
    }
  }

  async function handleDeleteRequest() {
    if (deleteText.trim().toUpperCase() !== "DELETE") {
      setError("Type DELETE to confirm account deletion.")
      return
    }

    setDeleting(true)
    setError("")
    setNotice("")

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          account_deletion_requested_at: new Date().toISOString(),
          account_deletion_requested_from: accountType,
        },
      })

      if (updateError) {
        throw updateError
      }

      await supabase.auth.signOut()
      navigate("/login", { replace: true })
    } catch (nextError) {
      setError(nextError.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="rounded-lg bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <DashboardIcon name="shield" className="h-5 w-5 text-teal-700" />
            <p className="text-xl font-semibold text-slate-900">Account Security</p>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Update password, sign out safely, or request permanent account deletion.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
        >
          <DashboardIcon name="logout" className="h-4 w-4" />
          Logout
        </button>
      </div>

      {error ? (
        <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      ) : null}

      <form onSubmit={handlePasswordUpdate} className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="space-y-2">
          <span className="text-sm font-semibold text-slate-700">New Password</span>
          <input
            type="password"
            value={passwordForm.password}
            onChange={(event) => setPasswordForm((current) => ({ ...current, password: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            placeholder="Minimum 8 characters"
          />
        </label>

        <label className="space-y-2">
          <span className="text-sm font-semibold text-slate-700">Confirm Password</span>
          <input
            type="password"
            value={passwordForm.confirmPassword}
            onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            placeholder="Repeat new password"
          />
        </label>

        <button
          type="submit"
          disabled={savingPassword}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <DashboardIcon name="check" className="h-4 w-4" />
          {savingPassword ? "Updating..." : "Update Password"}
        </button>
      </form>

      <div className="mt-6 rounded-lg border border-rose-100 bg-rose-50 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="font-semibold text-rose-900">Delete account</p>
            <p className="mt-1 text-sm leading-6 text-rose-700">
              This action cannot be undone. A deletion request signs you out and flags the account for secure removal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteOpen(true)
              setDeleteText("")
              setError("")
              setNotice("")
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            <DashboardIcon name="trash" className="h-4 w-4" />
            Delete Account
          </button>
        </div>
      </div>

      {deleteOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xl font-semibold text-slate-950">Confirm account deletion</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Are you sure you want to delete your account? This action cannot be undone. Type DELETE to continue.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50"
                aria-label="Close delete confirmation"
              >
                <DashboardIcon name="x" className="h-5 w-5" />
              </button>
            </div>

            <input
              value={deleteText}
              onChange={(event) => setDeleteText(event.target.value)}
              className="mt-5 w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              placeholder="Type DELETE"
            />

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteRequest}
                disabled={deleting}
                className="rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? "Processing..." : "Delete Account"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

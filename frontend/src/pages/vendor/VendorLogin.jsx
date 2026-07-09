import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { usePreferences } from "../../hooks/usePreferences"
import { loginVendor } from "../../services/vendorService"
import "./vendor.css"

const initialState = {
  email: "",
  password: "",
}

export default function VendorLogin() {
  const navigate = useNavigate()
  const { t } = usePreferences()
  const [form, setForm] = useState(initialState)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    document.body.classList.add("vendor-auth-body")
    return () => {
      document.body.classList.remove("vendor-auth-body")
    }
  }, [])

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!form.email.trim() || !form.password.trim()) {
      setError(t("vendor.auth.err_credentials_required", "Email and password are required."))
      return
    }

    setLoading(true)
    setError("")

    try {
      await loginVendor({
        email: form.email.trim(),
        password: form.password,
      })
      navigate("/vendor/portal")
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="vendor-shell">
      <section className="vendor-card">
        <div className="vendor-card__intro">
          <span className="vendor-eyebrow">{t("vendor.auth.login_eyebrow", "Secure Access")}</span>
          <h1>{t("vendor.auth.login_title", "Vendor sign in")}</h1>
          <p>{t("vendor.auth.login_desc", "Use your vendor credentials to open your operational dashboard.")}</p>
        </div>

        <form className="vendor-form" onSubmit={handleSubmit}>
          <label className="vendor-field">
            <span>{t("vendor.auth.email", "Email")}</span>
            <input name="email" type="email" value={form.email} onChange={handleChange} disabled={loading} />
          </label>

          <label className="vendor-field">
            <span>{t("vendor.auth.password", "Password")}</span>
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              disabled={loading}
            />
          </label>

          {error ? <p className="vendor-feedback vendor-feedback--error">{error}</p> : null}

          <button className="vendor-button" type="submit" disabled={loading}>
            {loading ? t("vendor.auth.signing_in", "Signing in...") : t("vendor.auth.login", "Login")}
          </button>
        </form>

        <p className="vendor-footnote">
          {t("vendor.auth.need_account", "Need an account?")} <Link to="/vendor/register">{t("vendor.auth.register_here", "Register here")}</Link>
        </p>
      </section>
    </main>
  )
}

import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { usePreferences } from "../../hooks/usePreferences"
import { registerVendor } from "../../services/vendorService"
import "./vendor.css"

const initialState = {
  name: "",
  email: "",
  password: "",
  phone: "",
}

export default function VendorRegister() {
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

    if (!form.name.trim() || !form.email.trim() || !form.password.trim() || !form.phone.trim()) {
      setError(t("vendor.auth.err_all_fields", "Please complete all fields."))
      return
    }

    if (form.password.length < 8) {
      setError(t("vendor.auth.err_password_length", "Password must be at least 8 characters."))
      return
    }

    setLoading(true)
    setError("")

    try {
      await registerVendor({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim(),
      })
      navigate("/vendor/login")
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
          <span className="vendor-eyebrow">{t("vendor.auth.register_eyebrow", "Vendor Portal")}</span>
          <h1>{t("vendor.auth.register_title", "Create vendor account")}</h1>
          <p>{t("vendor.auth.register_desc", "Register your vendor identity to access the logistics dashboard securely.")}</p>
        </div>

        <form className="vendor-form" onSubmit={handleSubmit}>
          <label className="vendor-field">
            <span>{t("vendor.auth.name", "Name")}</span>
            <input name="name" type="text" value={form.name} onChange={handleChange} disabled={loading} />
          </label>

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

          <label className="vendor-field">
            <span>{t("vendor.auth.phone", "Phone")}</span>
            <input name="phone" type="text" value={form.phone} onChange={handleChange} disabled={loading} />
          </label>

          {error ? <p className="vendor-feedback vendor-feedback--error">{error}</p> : null}

          <button className="vendor-button" type="submit" disabled={loading}>
            {loading ? t("vendor.auth.creating_account", "Creating account...") : t("vendor.auth.register", "Register")}
          </button>
        </form>

        <p className="vendor-footnote">
          {t("vendor.auth.have_account", "Already have an account?")} <Link to="/vendor/login">{t("vendor.auth.sign_in", "Sign in")}</Link>
        </p>
      </section>
    </main>
  )
}

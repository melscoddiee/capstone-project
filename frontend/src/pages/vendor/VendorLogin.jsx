import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"

import { loginVendor } from "../../services/vendorService"
import "./vendor.css"

const initialState = {
  email: "",
  password: "",
}

export default function VendorLogin() {
  const navigate = useNavigate()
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
      setError("Email and password are required.")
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
          <span className="vendor-eyebrow">Secure Access</span>
          <h1>Vendor sign in</h1>
          <p>Use your vendor credentials to open your operational dashboard.</p>
        </div>

        <form className="vendor-form" onSubmit={handleSubmit}>
          <label className="vendor-field">
            <span>Email</span>
            <input name="email" type="email" value={form.email} onChange={handleChange} disabled={loading} />
          </label>

          <label className="vendor-field">
            <span>Password</span>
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
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>

        <p className="vendor-footnote">
          Need an account? <Link to="/vendor/register">Register here</Link>
        </p>
      </section>
    </main>
  )
}

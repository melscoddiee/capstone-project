import { useState } from "react"

import { usePreferences } from "../../hooks/usePreferences"
import "./vendor.css"

const initialState = {
  company_name: "",
  address: "",
  city: "",
}

export default function CompanyForm({ onSubmit, submitting }) {
  const { t } = usePreferences()
  const [form, setForm] = useState(initialState)
  const [error, setError] = useState("")

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!form.company_name.trim() || !form.address.trim() || !form.city.trim()) {
      setError(t("vendor.company.err_required", "All company fields are required."))
      return
    }

    setError("")

    try {
      await onSubmit({
        company_name: form.company_name.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
      })
      setForm(initialState)
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  return (
    <form className="vendor-form vendor-form--inline" onSubmit={handleSubmit}>
      <div className="vendor-form__header">
        <h2>{t("vendor.company.title", "Create Company")}</h2>
        <p>{t("vendor.company.desc", "Complete your company profile to continue onboarding your vendor account.")}</p>
      </div>

      <label className="vendor-field">
        <span>{t("vendor.company.name", "Company Name")}</span>
        <input
          name="company_name"
          type="text"
          value={form.company_name}
          onChange={handleChange}
          placeholder="PT Logistic Nusantara"
          disabled={submitting}
        />
      </label>

      <label className="vendor-field">
        <span>{t("vendor.company.address", "Address")}</span>
        <textarea
          name="address"
          value={form.address}
          onChange={handleChange}
          placeholder="Jl. Sudirman No. 10"
          rows="4"
          disabled={submitting}
        />
      </label>

      <label className="vendor-field">
        <span>{t("vendor.company.city", "City")}</span>
        <input
          name="city"
          type="text"
          value={form.city}
          onChange={handleChange}
          placeholder="Jakarta"
          disabled={submitting}
        />
      </label>

      {error ? <p className="vendor-feedback vendor-feedback--error">{error}</p> : null}

      <button className="vendor-button" type="submit" disabled={submitting}>
        {submitting ? t("vendor.company.saving", "Saving...") : t("vendor.company.submit", "Create Company")}
      </button>
    </form>
  )
}

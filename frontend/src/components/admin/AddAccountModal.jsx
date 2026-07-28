import { useState } from "react"
import Input from "../ui/Input"
import Select from "../ui/Select"
import Button from "../ui/Button"
import NoticeBanner from "../ui/NoticeBanner"
import { api } from "../../lib/api"
import { usePreferences } from "../../hooks/usePreferences"
import { sanitizeFullName, validateFullName } from "../../utils/authValidation"

export default function AddAccountModal({
  open,
  onClose,
  onCreated,
  roleLabel,
  defaultRole,
}) {
  const { t } = usePreferences()
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    site: "",
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  if (!open) return null

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: field === "full_name" ? sanitizeFullName(value) : value,
    }))
  }

  const resetState = () => {
    setForm({
      full_name: "",
      username: "",
      email: "",
      phone: "",
      password: "",
      site: "",
    })
    setError("")
    setSuccess("")
    setLoading(false)
  }

  const handleClose = () => {
    resetState()
    onClose()
  }

  const handleSubmit = async () => {
    setLoading(true)
    setError("")
    setSuccess("")

    try {
      const payload = {
        full_name: form.full_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        site: form.site,
        role: defaultRole,
      }

      if (
        !payload.full_name ||
        !payload.username ||
        !payload.email ||
        !payload.phone ||
        !payload.password ||
        !payload.site
      ) {
        throw new Error(t("account.validation_all_fields", "All fields are required"))
      }

      if (payload.full_name.length < 3) {
        throw new Error(t("account.validation_full_name", "Full name must be at least 3 characters"))
      }

      const fullNameError = validateFullName(payload.full_name, t, { required: false })
      if (fullNameError) {
        throw new Error(fullNameError)
      }

      if (payload.username.length < 3) {
        throw new Error(t("account.validation_username", "Username must be at least 3 characters"))
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
        throw new Error(t("account.validation_email", "Email format is invalid"))
      }

      if (payload.phone.length < 6) {
        throw new Error(t("account.validation_phone", "Phone number must be at least 6 characters"))
      }

      if (payload.password.length < 8) {
        throw new Error(t("account.validation_password", "Temporary password must be at least 8 characters"))
      }

      const response = await api.post("/admin/users", payload)
      const result = response.data

      if (onCreated) {
        onCreated(result.user || result.data || result)
      }

      setSuccess(t("account.created_success", "User created successfully"))

      window.setTimeout(() => {
        resetState()
        onClose()
      }, 900)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-gray-900">
              {t("account.add_role", "Add {role}", { role: roleLabel })}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {t("account.add_desc", "Fill the user information to prepare a new account.")}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="rounded-full px-3 py-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            ✕
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Input
            placeholder={t("common.full_name", "Full Name")}
            value={form.full_name}
            onChange={(e) => handleChange("full_name", e.target.value)}
          />
          <Input
            placeholder={t("common.username", "Username")}
            value={form.username}
            onChange={(e) => handleChange("username", e.target.value)}
          />
          <Input
            placeholder={t("common.email", "Email")}
            type="email"
            value={form.email}
            onChange={(e) => handleChange("email", e.target.value)}
          />
          <Input
            placeholder={t("common.phone_number", "Phone Number")}
            value={form.phone}
            onChange={(e) => handleChange("phone", e.target.value)}
          />
          <Input
            placeholder={t("account.temporary_password", "Temporary Password")}
            type="password"
            value={form.password}
            onChange={(e) => handleChange("password", e.target.value)}
          />
          <div className="md:col-span-2">
            <Select
              value={form.site}
              onChange={(e) => handleChange("site", e.target.value)}
            >
              <option value="">{t("account.select_site", "Select Site")}</option>
              <option value="ecobali">EcoBali</option>
              <option value="jakarta">Jakarta</option>
              <option value="surabaya">Surabaya</option>
              {defaultRole === "vendor" && <option value="all">{t("account.all_sites", "All Sites")}</option>}
            </Select>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          {t("account.create_notice", "The user will be created directly from the admin dashboard through the backend service role.")}
        </div>

        {error && (
          <NoticeBanner message={error} tone="error" className="mt-4" />
        )}

        {success && (
          <NoticeBanner
            message={success}
            tone="success"
            className="mt-4"
            onClose={() => setSuccess("")}
          />
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            {t("common.cancel", "Cancel")}
          </button>

          <div className="w-40">
            <Button onClick={handleSubmit} loading={loading}>
              {t("account.add_user", "Add User")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

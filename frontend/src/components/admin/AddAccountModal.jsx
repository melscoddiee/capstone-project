import { useState } from "react"
import Input from "../ui/Input"
import Select from "../ui/Select"
import Button from "../ui/Button"
import { api } from "../../lib/api"

export default function AddAccountModal({
  open,
  onClose,
  onCreated,
  roleLabel,
  defaultRole,
}) {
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

  if (!open) return null

  const handleChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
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
    setLoading(false)
  }

  const handleClose = () => {
    resetState()
    onClose()
  }

  const handleSubmit = async () => {
    setLoading(true)
    setError("")

    try {
      if (
        !form.full_name ||
        !form.username ||
        !form.email ||
        !form.phone ||
        !form.password ||
        !form.site
      ) {
        throw new Error("All fields are required")
      }

      const response = await api.post("/admin/users", {
          ...form,
          role: defaultRole,
      })
      const result = response.data

      window.alert("User created successfully")
      resetState()
      onClose()

      if (onCreated) {
        onCreated(result.user || result.data || result)
      }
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
              Add {roleLabel}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Fill the user information to prepare a new account.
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
            placeholder="Full Name"
            value={form.full_name}
            onChange={(e) => handleChange("full_name", e.target.value)}
          />
          <Input
            placeholder="Username"
            value={form.username}
            onChange={(e) => handleChange("username", e.target.value)}
          />
          <Input
            placeholder="Email"
            type="email"
            value={form.email}
            onChange={(e) => handleChange("email", e.target.value)}
          />
          <Input
            placeholder="Phone Number"
            value={form.phone}
            onChange={(e) => handleChange("phone", e.target.value)}
          />
          <Input
            placeholder="Temporary Password"
            type="password"
            value={form.password}
            onChange={(e) => handleChange("password", e.target.value)}
          />
          <div className="md:col-span-2">
            <Select
              value={form.site}
              onChange={(e) => handleChange("site", e.target.value)}
            >
              <option value="">Select Site</option>
              <option value="ecobali">EcoBali</option>
              <option value="jakarta">Jakarta</option>
              <option value="surabaya">Surabaya</option>
              {defaultRole === "vendor" && <option value="all">All Sites</option>}
            </Select>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          User akan dibuat langsung dari dashboard admin melalui backend service role.
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            Cancel
          </button>

          <div className="w-40">
            <Button onClick={handleSubmit} loading={loading}>
              Add User
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

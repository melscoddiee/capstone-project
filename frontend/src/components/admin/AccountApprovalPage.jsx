import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  ApprovalErrorBanner,
  ApprovalFiltersCard,
  ApprovalMetricCard,
  ApprovalPageHeader,
  ApprovalTableCard,
} from "./ApprovalWorkspace"
import AccountManagementLayout from "../layout/AccountManagementLayout"
import { useAuth } from "../../context/AuthContext"
import Input from "../ui/Input"
import Select from "../ui/Select"
import DatePicker from "../ui/DatePicker"
import AddAccountModal from "./AddAccountModal"
import AccountActionMenu from "./AccountActionMenu"
import { applyAccountAction, getAccountsByRole } from "../../lib/adminApi"
import { getEffectiveRole } from "../../utils/authFlow"

const STATUS_FILTERS = [
  { value: "all", label: "Semua" },
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "send_back", label: "Send Back" },
  { value: "approved", label: "Approved" },
  { value: "on_hold", label: "On Hold" },
  { value: "rejected", label: "Rejected" },
]

function StatusBadge({ status }) {
  const styles = {
    draft: "bg-amber-100 text-amber-700",
    submitted: "bg-sky-100 text-sky-700",
    send_back: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-700",
    on_hold: "bg-violet-100 text-violet-700",
    rejected: "bg-rose-100 text-rose-700",
  }

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        styles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      {status ? String(status).replace(/_/g, " ") : "-"}
    </span>
  )
}

export default function AccountApprovalPage({
  title,
  requestedRole,
  roleLabel = "User",
  mode = "approval",
  LayoutComponent = AccountManagementLayout,
  detailBasePath = "/admin/account",
}) {
  const WrapperLayout = LayoutComponent
  const navigate = useNavigate()
  const { user } = useAuth()
  const currentRole = getEffectiveRole(user)
  const canCreateAccounts = currentRole === "super_admin"
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionLoadingId, setActionLoadingId] = useState("")
  const [showAddModal, setShowAddModal] = useState(false)
  const [filters, setFilters] = useState({
    id: "",
    username: "",
    email: "",
    phone: "",
    created_at: "",
    status: "all",
  })

  const fetchUsers = async () => {
    setLoading(true)
    setError("")

    try {
      const data = await getAccountsByRole(requestedRole)
      const sorted = [...data].sort((a, b) => {
        const priority = {
          submitted: 0,
          send_back: 1,
          on_hold: 2,
          draft: 3,
          approved: 4,
          rejected: 5,
        }

        return (priority[a.status] ?? 99) - (priority[b.status] ?? 99)
      })
      setUsers(sorted)
    } catch (err) {
      setError(err.message)
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    const fetchInitialUsers = async () => {
      setLoading(true)
      setError("")

      try {
        const data = await getAccountsByRole(requestedRole)
        if (!active) return

        const sorted = [...data].sort((a, b) => {
          const priority = {
            submitted: 0,
            send_back: 1,
            on_hold: 2,
            draft: 3,
            approved: 4,
            rejected: 5,
          }

          return (priority[a.status] ?? 99) - (priority[b.status] ?? 99)
        })
        setUsers(sorted)
      } catch (err) {
        if (!active) return
        setError(err.message)
        setUsers([])
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    fetchInitialUsers()

    return () => {
      active = false
    }
  }, [requestedRole, mode])

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const createdDate = (user.created_at || "").slice(0, 10)

      return (
        (filters.status === "all" || user.status === filters.status) &&
        (user.id || "").toLowerCase().includes(filters.id.toLowerCase()) &&
        (user.username || "").toLowerCase().includes(filters.username.toLowerCase()) &&
        (user.email || "").toLowerCase().includes(filters.email.toLowerCase()) &&
        (user.phone || "").toLowerCase().includes(filters.phone.toLowerCase()) &&
        (!filters.created_at || createdDate === filters.created_at)
      )
    })
  }, [filters, users])

  const summary = useMemo(() => {
    return users.reduce(
      (acc, user) => {
        acc.total += 1
        if (user.status === "submitted") acc.submitted += 1
        if (user.status === "approved") acc.approved += 1
        if (user.status === "draft") acc.draft += 1
        return acc
      },
      { total: 0, submitted: 0, approved: 0, draft: 0 }
    )
  }, [users])

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const handleOpenDetail = (userId) => {
    navigate(`${detailBasePath}/${requestedRole}/${userId}`)
  }

  const handleAction = async (userId, payload) => {
    setActionLoadingId(userId)
    setError("")

    try {
      const updatedUser = await applyAccountAction(userId, payload)

      setUsers((prev) =>
        prev.map((user) =>
          user.id === userId ? { ...user, ...updatedUser } : user
        )
      )

      navigate(`/admin/account/${requestedRole}/${userId}`)
    } catch (err) {
      setError(err.message)
      throw err
    } finally {
      setActionLoadingId("")
    }
  }

  return (
    <WrapperLayout>
      <div className="mx-auto max-w-[1440px] space-y-6">
        <ApprovalPageHeader
          eyebrow={`${roleLabel} Approval`}
          title={title}
          description={
            mode === "admin"
              ? "Manage internal admin-side accounts and review complete account details before updating status."
              : "Review submitted accounts, manage approval status, and inspect details before making a decision."
          }
          action={
            <div className="flex flex-wrap gap-3">
              {canCreateAccounts ? (
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
                >
                  Add {roleLabel}
                </button>
              ) : null}

              <button
                type="button"
                onClick={fetchUsers}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700"
              >
                Refresh Data
              </button>
            </div>
          }
        />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <ApprovalMetricCard label="Total Requests" value={summary.total} helper="All approval records for this role" icon="users" tone="teal" />
          <ApprovalMetricCard label="Submitted" value={summary.submitted} helper="Waiting for review decision" icon="clock" tone="amber" />
          <ApprovalMetricCard label="Approved" value={summary.approved} helper="Already approved accounts" icon="check" tone="emerald" />
          <ApprovalMetricCard label="Draft" value={summary.draft} helper="Still incomplete or not submitted" icon="file" tone="slate" />
        </div>

        <ApprovalFiltersCard>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
            <Input
              placeholder={`Cari ID ${roleLabel}`}
              value={filters.id}
              onChange={(e) => handleFilterChange("id", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <Input
              placeholder="Search Username"
              value={filters.username}
              onChange={(e) => handleFilterChange("username", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <Input
              placeholder="Cari Email"
              value={filters.email}
              onChange={(e) => handleFilterChange("email", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <Input
              placeholder="Cari No Telepon"
              value={filters.phone}
              onChange={(e) => handleFilterChange("phone", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <DatePicker
              value={filters.created_at}
              onChange={(e) => handleFilterChange("created_at", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            />
            <Select
              value={filters.status}
              onChange={(e) => handleFilterChange("status", e.target.value)}
              className="rounded-xl border-gray-200 px-3 py-2.5 text-sm"
            >
              {STATUS_FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
        </ApprovalFiltersCard>

        <ApprovalErrorBanner message={error} />

        <ApprovalTableCard>
          <div className="relative max-h-[560px] overflow-auto">
            <table className="min-w-[1140px] w-full text-left">
              <thead className="sticky top-0 z-30 bg-gray-50 text-sm text-gray-500 shadow-[inset_0_-1px_0_0_rgb(229,231,235)]">
                <tr>
                  <th className="px-5 py-4 font-semibold">Name</th>
                  <th className="px-5 py-4 font-semibold">ID</th>
                  <th className="px-5 py-4 font-semibold">Username</th>
                  <th className="px-5 py-4 font-semibold">Email</th>
                  <th className="px-5 py-4 font-semibold">Phone</th>
                  <th className="px-5 py-4 font-semibold">Site</th>
                  <th className="px-5 py-4 font-semibold">Role</th>
                  <th className="px-5 py-4 font-semibold">Created At</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="sticky right-0 top-0 z-40 border-l border-gray-100 bg-gray-50 px-5 py-4 font-semibold shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.2)]">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100 text-sm text-gray-700">
                {loading && (
                  <tr>
                    <td colSpan="10" className="px-5 py-12 text-center text-gray-400">
                      Loading account requests...
                    </td>
                  </tr>
                )}

                {!loading && filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan="10" className="px-5 py-12 text-center text-gray-400">
                      No account data found for this filter.
                    </td>
                  </tr>
                )}

                {!loading &&
                  filteredUsers.map((user) => (
                    <tr key={user.id}>
                      <td className="px-5 py-4 font-semibold text-gray-900">
                        {user.full_name || "-"}
                      </td>
                      <td className="px-5 py-4 text-xs text-gray-500">{user.id || "-"}</td>
                      <td className="px-5 py-4">{user.username || "-"}</td>
                      <td className="px-5 py-4">{user.email || "-"}</td>
                      <td className="px-5 py-4">{user.phone || "-"}</td>
                      <td className="px-5 py-4 capitalize">{user.site || "-"}</td>
                      <td className="px-5 py-4 capitalize">{user.role || user.requested_role || "-"}</td>
                      <td className="px-5 py-4">
                        {user.created_at
                          ? new Date(user.created_at).toLocaleDateString("id-ID")
                          : "-"}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={user.status} />
                      </td>
                      <td className="sticky right-0 z-20 border-l border-gray-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)]">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(user.id)}
                            className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50"
                          >
                            Lihat Detail
                          </button>
                          <AccountActionMenu
                            disabled={actionLoadingId === user.id}
                            role={requestedRole}
                            onAction={(payload) => handleAction(user.id, payload)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </ApprovalTableCard>

        {canCreateAccounts ? (
          <AddAccountModal
            open={showAddModal}
            onClose={() => setShowAddModal(false)}
            onCreated={() => fetchUsers()}
            roleLabel={roleLabel}
            defaultRole={requestedRole}
          />
        ) : null}
      </div>
    </WrapperLayout>
  )
}

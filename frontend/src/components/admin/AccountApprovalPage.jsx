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
import DashboardIcon from "../layout/DashboardIcon"
import { applyAccountAction, getAccountsByRole } from "../../lib/adminApi"
import { getEffectiveRole } from "../../utils/authFlow"
import { usePreferences } from "../../hooks/usePreferences"

const STATUS_FILTERS = [
  { value: "all", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "send_back", label: "Send Back" },
  { value: "approved", label: "Approved" },
  { value: "on_hold", label: "On Hold" },
  { value: "rejected", label: "Rejected" },
]

function StatusBadge({ status }) {
  const { t } = usePreferences()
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
      {status ? t(`status.${status}`, String(status).replace(/_/g, " ")) : "-"}
    </span>
  )
}

function getDriverDisplayId(user, t) {
  if (user?.driver_code) return user.driver_code
  if (user?.status === "approved") return t("account.pending_setup", "Pending setup")
  return t("account.pending_approval", "Pending approval")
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
  const { t, language } = usePreferences()
  const currentRole = getEffectiveRole(user)
  const canCreateAccounts = currentRole === "super_admin"
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [actionLoadingId, setActionLoadingId] = useState("")
  const [showAddModal, setShowAddModal] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [filters, setFilters] = useState({
    search: "",
    created_at: "",
    status: "all",
  })
  const [draftFilters, setDraftFilters] = useState(filters)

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
      const visibleId = requestedRole === "driver" ? getDriverDisplayId(user, t) : user.id
      const roleText = user.role || user.requested_role || ""
      const searchableText = [
        visibleId,
        user.id,
        user.full_name,
        user.username,
        user.email,
        user.phone,
        user.site,
        roleText,
        user.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      const searchKeyword = filters.search.trim().toLowerCase()

      return (
        (filters.status === "all" || user.status === filters.status) &&
        (!searchKeyword || searchableText.includes(searchKeyword)) &&
        (!filters.created_at || createdDate === filters.created_at)
      )
    })
  }, [filters, requestedRole, t, users])

  const summary = useMemo(() => {
    return users.reduce(
      (acc, user) => {
        acc.total += 1
        if (user.status === "submitted") acc.submitted += 1
        if (user.status === "send_back") acc.sendBack += 1
        if (user.status === "approved") acc.approved += 1
        if (user.status === "on_hold") acc.onHold += 1
        if (user.status === "draft") acc.draft += 1
        return acc
      },
      { total: 0, submitted: 0, sendBack: 0, approved: 0, onHold: 0, draft: 0 }
    )
  }, [users])

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const activeFilterCount = useMemo(
    () => [
      Boolean(filters.created_at),
      filters.status !== "all",
    ].filter(Boolean).length,
    [filters]
  )

  const openFilterPanel = () => {
    setDraftFilters(filters)
    setIsFilterOpen(true)
  }

  const applyFilters = () => {
    setFilters((current) => ({
      ...current,
      created_at: draftFilters.created_at,
      status: draftFilters.status,
    }))
    setIsFilterOpen(false)
  }

  const resetFilters = () => {
    const nextFilters = {
      ...draftFilters,
      created_at: "",
      status: "all",
    }
    setFilters((current) => ({
      ...current,
      created_at: "",
      status: "all",
    }))
    setDraftFilters(nextFilters)
    setIsFilterOpen(false)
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
          eyebrow={t("account.approval_eyebrow", "{role} Approval", { role: roleLabel })}
          title={title}
          description={
            mode === "admin"
              ? t("account.admin_mode_desc", "Manage internal admin-side accounts and review complete account details before updating status.")
              : t("account.approval_mode_desc", "Review submitted accounts, manage approval status, and inspect details before making a decision.")
          }
          action={
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={fetchUsers}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-100"
              >
                {t("account.refresh_data", "Refresh Data")}
              </button>
            </div>
          }
        />

        <div className={`grid gap-4 md:grid-cols-2 ${requestedRole === "driver" ? "xl:grid-cols-6" : "xl:grid-cols-4"}`}>
          <ApprovalMetricCard label={t("account.total_requests", "Total Requests")} value={summary.total} helper={t("account.total_requests_desc", "All approval records for this role")} icon="users" tone="teal" />
          <ApprovalMetricCard label={t("status.draft", "Draft")} value={summary.draft} helper={t("account.draft_desc", "Still incomplete or not submitted")} icon="file" tone="slate" />
          <ApprovalMetricCard label={t("status.submitted", "Submitted")} value={summary.submitted} helper={t("account.submitted_desc", "Waiting for review decision")} icon="clock" tone="amber" />
          {requestedRole === "driver" ? (
            <ApprovalMetricCard label={t("status.send_back", "Send Back")} value={summary.sendBack} helper={t("account.send_back_desc", "Returned for driver revision")} icon="shield" tone="amber" />
          ) : null}
          <ApprovalMetricCard label={t("status.approved", "Approved")} value={summary.approved} helper={t("account.approved_desc", "Already approved accounts")} icon="check" tone="emerald" />
          {requestedRole === "driver" ? (
            <ApprovalMetricCard label={t("status.on_hold", "On Hold")} value={summary.onHold} helper={t("account.on_hold_desc", "Paused for admin follow-up")} icon="shield" tone="violet" />
          ) : null}
        </div>

        <ApprovalFiltersCard>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 items-center gap-3">
              <label className="relative flex-1">
                <Input
                  type="search"
                  placeholder={t("common.search", "Search")}
                  value={filters.search}
                  onChange={(e) => handleFilterChange("search", e.target.value)}
                  className="w-full rounded-[28px] border-slate-200 bg-slate-50 py-4 pl-6 pr-16 text-base text-slate-700 placeholder:text-slate-400 focus:border-teal-500 focus:ring-4 focus:ring-teal-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-300 dark:focus:ring-teal-300/10"
                />
                <span className="pointer-events-none absolute inset-y-0 right-5 flex items-center text-teal-600 dark:text-teal-300">
                  <DashboardIcon name="search" className="h-5 w-5" />
                </span>
              </label>

              <button
                type="button"
                onClick={openFilterPanel}
                aria-expanded={isFilterOpen}
                aria-label={t("common.filters", "Filters")}
                className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white shadow-sm transition hover:bg-teal-400"
              >
                <DashboardIcon name="filter" className="h-5 w-5" />
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-slate-950 px-1.5 text-xs font-semibold text-white ring-1 ring-slate-700 dark:bg-slate-50 dark:text-slate-950 dark:ring-slate-700">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end lg:gap-4">
              {canCreateAccounts ? (
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
                >
                  <DashboardIcon name="plus" className="h-4 w-4" />
                  {t("account.add_role", "Add {role}", { role: roleLabel })}
                </button>
              ) : null}

              <div className="text-sm text-slate-500 dark:text-slate-400 sm:text-right">
                {t("account.showing_rows", "Showing {shown} of {total} rows", { shown: filteredUsers.length, total: users.length })}
              </div>
            </div>
          </div>
        </ApprovalFiltersCard>

        <ApprovalErrorBanner message={error} />

        <ApprovalTableCard>
          <div className="relative max-h-[560px] overflow-auto">
            <table className="min-w-[1140px] w-full text-left">
              <thead className="sticky top-0 z-30 bg-slate-50 text-sm text-slate-500 shadow-[inset_0_-1px_0_0_rgb(226,232,240)] dark:bg-slate-950 dark:text-slate-400 dark:shadow-[inset_0_-1px_0_0_rgba(148,163,184,0.22)]">
                <tr>
                  <th className="px-5 py-4 font-semibold">{t("common.name", "Name")}</th>
                  <th className="px-5 py-4 font-semibold">{requestedRole === "driver" ? t("account.driver_id", "Driver ID") : "ID"}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.username", "Username")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.email", "Email")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.phone", "Phone")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.site", "Site")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.role", "Role")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.created_at", "Created At")}</th>
                  <th className="px-5 py-4 font-semibold">{t("common.status", "Status")}</th>
                  <th className="sticky right-0 top-0 z-40 border-l border-slate-200 bg-slate-50 px-5 py-4 font-semibold shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.2)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[-8px_0_16px_-12px_rgba(0,0,0,0.6)]">
                    {t("common.action", "Action")}
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm text-slate-700 dark:divide-slate-800 dark:text-slate-300">
                {loading && (
                  <tr>
                    <td colSpan="10" className="px-5 py-12 text-center text-slate-500 dark:text-slate-500">
                      {t("account.loading_requests", "Loading account requests...")}
                    </td>
                  </tr>
                )}

                {!loading && filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan="10" className="px-5 py-12 text-center text-slate-500 dark:text-slate-500">
                      {t("account.no_data", "No account data found for this filter.")}
                    </td>
                  </tr>
                )}

                {!loading &&
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="bg-white dark:bg-slate-950">
                      <td className="px-5 py-4 font-semibold text-slate-950 dark:text-slate-50">
                        {user.full_name || "-"}
                      </td>
                      <td className={requestedRole === "driver" ? "px-5 py-4 font-semibold text-slate-950 dark:text-slate-50" : "px-5 py-4 text-xs text-slate-500"}>
                        {requestedRole === "driver" ? getDriverDisplayId(user, t) : user.id || "-"}
                      </td>
                      <td className="px-5 py-4">{user.username || "-"}</td>
                      <td className="px-5 py-4">{user.email || "-"}</td>
                      <td className="px-5 py-4">{user.phone || "-"}</td>
                      <td className="px-5 py-4 capitalize">{user.site || "-"}</td>
                      <td className="px-5 py-4 capitalize">{user.role || user.requested_role || "-"}</td>
                      <td className="px-5 py-4">
                        {user.created_at
                          ? new Date(user.created_at).toLocaleDateString(language === "id" ? "id-ID" : "en-GB")
                          : "-"}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={user.status} />
                      </td>
                      <td className="sticky right-0 z-20 border-l border-slate-100 bg-white px-5 py-4 shadow-[-8px_0_16px_-12px_rgba(15,23,42,0.16)] dark:border-slate-800 dark:bg-slate-950 dark:shadow-[-8px_0_16px_-12px_rgba(0,0,0,0.6)]">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(user.id)}
                            className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 dark:border-teal-300/70 dark:text-teal-100 dark:hover:bg-teal-300/10"
                          >
                            {t("common.view_detail", "View Detail")}
                          </button>
                          {requestedRole !== "driver" ? (
                            <AccountActionMenu
                              disabled={actionLoadingId === user.id}
                              role={requestedRole}
                              onAction={(payload) => handleAction(user.id, payload)}
                            />
                          ) : null}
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

        {isFilterOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setIsFilterOpen(false)}
          >
            <div
              className="flex h-full w-full max-w-[520px] flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t("common.filters", "Filters")}</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {t("account.filters_desc", "Narrow the approval list by date and status.")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFilterOpen(false)}
                    className="inline-flex h-12 w-11 items-center justify-center rounded-2xl border border-slate-200 text-teal-600 transition hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:text-teal-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10"
                    aria-label={t("account.close_filters", "Close filters")}
                  >
                    <DashboardIcon name="x" className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {t("account.created_date", "Created Date")}
                  </label>
                  <DatePicker
                    value={draftFilters.created_at}
                    onChange={(e) =>
                      setDraftFilters((current) => ({
                        ...current,
                        created_at: e.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] border-slate-200 bg-white px-5 py-4 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {t("common.status", "Status")}
                  </label>
                  <Select
                    value={draftFilters.status}
                    onChange={(e) =>
                      setDraftFilters((current) => ({
                        ...current,
                        status: e.target.value,
                      }))
                    }
                    className="w-full rounded-[22px] border-slate-200 bg-white px-5 py-4 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {STATUS_FILTERS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.value === "all" ? t("status.all", item.label) : t(`status.${item.value}`, item.label)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-slate-200 bg-white px-6 py-5 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-[20px] border border-slate-200 px-5 py-4 text-base font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-900"
                >
                  {t("common.reset", "Reset")}
                </button>
                <button
                  type="button"
                  onClick={applyFilters}
                  className="rounded-[20px] bg-teal-600 px-5 py-4 text-base font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400"
                >
                  {t("common.apply", "Apply")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </WrapperLayout>
  )
}

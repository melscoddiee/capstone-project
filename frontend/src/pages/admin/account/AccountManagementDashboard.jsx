import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router-dom"

import AccountManagementLayout from "../../../components/layout/AccountManagementLayout"
import { useAuth } from "../../../context/AuthContext"
import { getAccountsByRole } from "../../../lib/adminApi"
import { getEffectiveRole } from "../../../utils/authFlow"
import { usePreferences } from "../../../hooks/usePreferences"

const ACCOUNT_GROUPS = [
  {
    key: "super_admin",
    title: "Super Admin",
    path: "/admin/account/super_admin",
  },
  {
    key: "admin_operational",
    title: "Admin Operational",
    path: "/admin/account/admin_operational",
  },
  {
    key: "driver",
    title: "Driver",
    path: "/admin/account/driver",
  },
  {
    key: "vendor",
    title: "Vendor",
    path: "/admin/account/vendor",
  },
  {
    key: "procurement_staff",
    title: "Procurement Staff",
    path: "/admin/account/procurement_staff",
  },
]

function SummaryCard({ label, value, helper }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm uppercase tracking-[0.18em] text-slate-400">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
      {helper ? <p className="mt-2 text-sm text-slate-500">{helper}</p> : null}
    </div>
  )
}

function RoleCountCard({ title, value, onClick }) {
  const { t } = usePreferences()
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <p className="text-sm uppercase tracking-[0.18em] text-slate-400">{title}</p>
      <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
      <span className="mt-4 inline-flex rounded-xl bg-teal-50 px-3 py-2 text-sm font-medium text-teal-700">
        {t("common.open", "Open")}
      </span>
    </button>
  )
}

export default function AccountManagementDashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const role = getEffectiveRole(user)
  const { t } = usePreferences()
  const [counts, setCounts] = useState({})
  const [loading, setLoading] = useState(true)
  const visibleGroups = useMemo(() => {
    if (role === "admin_operational") {
      return ACCOUNT_GROUPS.filter((group) => group.key === "driver")
    }
    return ACCOUNT_GROUPS
  }, [role])

  useEffect(() => {
    let active = true

    async function loadCounts() {
      setLoading(true)
      try {
        const entries = await Promise.all(
          visibleGroups.map(async (group) => {
            try {
              const rows = await getAccountsByRole(group.key)
              return [group.key, rows]
            } catch {
              return [group.key, []]
            }
          })
        )

        if (!active) return

        const nextCounts = Object.fromEntries(
          entries.map(([key, rows]) => [key, Array.isArray(rows) ? rows : []])
        )
        setCounts(nextCounts)
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadCounts()

    return () => {
      active = false
    }
  }, [visibleGroups])

  const summary = useMemo(() => {
    const roleRows = Object.values(counts).flat()
    const pendingStatuses = new Set(["draft", "submitted", "send_back", "on_hold"])

    return {
      total: roleRows.length,
      pending: roleRows.filter((item) => pendingStatuses.has(item.status)).length,
      approved: roleRows.filter((item) => item.status === "approved").length,
      roleGroups: visibleGroups.length,
    }
  }, [counts, visibleGroups.length])

  return (
    <AccountManagementLayout>
      <div className="space-y-6">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label={t("account.total_accounts", "Total Accounts")} value={loading ? "..." : summary.total} helper="" />
          <SummaryCard label={t("account.pending_approval", "Pending Approval")} value={loading ? "..." : summary.pending} helper="" />
          <SummaryCard label={t("status.approved", "Approved")} value={loading ? "..." : summary.approved} helper="" />
          <SummaryCard label={t("account.role_groups", "Role Groups")} value={summary.roleGroups} helper="" />
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {visibleGroups.map((group) => (
            <RoleCountCard
              key={group.key}
              title={t(`role.${group.key}`, group.title)}
              value={loading ? "..." : (counts[group.key] || []).length}
              onClick={() => navigate(group.path)}
            />
          ))}
        </section>
      </div>
    </AccountManagementLayout>
  )
}

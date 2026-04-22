import { useAuth } from "../../context/AuthContext"
import ProcurementLayout from "../../components/layout/ProcurementLayout"
import { procurementPermissions } from "../../data/procurementMockData"

export default function ProcurementProfile() {
  const { user } = useAuth()

  return (
    <ProcurementLayout>
      <div className="space-y-6">
        <section className="rounded-[32px] bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <h1 className="text-3xl font-semibold text-slate-900">Procurement Profile</h1>
          <p className="mt-3 max-w-3xl text-slate-500">
            Access summary for the procurement workspace used to manage vendor evaluation and recommendation review.
          </p>
        </section>

        <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Account Summary</h2>
            <div className="mt-5 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Full Name</span>
                <span className="font-semibold text-slate-900">{user?.full_name || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Username</span>
                <span className="font-semibold text-slate-900">@{user?.username || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Email</span>
                <span className="font-semibold text-slate-900">{user?.email || "-"}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span>Role</span>
                <span className="font-semibold text-slate-900">Procurement Staff</span>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <h2 className="text-xl font-semibold text-slate-900">Workspace Permissions</h2>
            <div className="mt-5 grid gap-3">
              {procurementPermissions.map((item) => (
                <div key={item} className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  {item}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </ProcurementLayout>
  )
}

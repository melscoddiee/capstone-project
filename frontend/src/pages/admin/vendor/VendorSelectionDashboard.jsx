import { useNavigate } from "react-router-dom"
import VendorSelectionLayout from "../../../components/layout/VendorSelectionLayout"
import truckImage from "../../../assets/images/truck.jpg"

function QuickAccessCard({ title, description, actionLabel, onClick }) {
  return (
    <div className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <p className="text-sm uppercase tracking-[0.24em] text-slate-400">Account Management</p>
      <h2 className="mt-4 text-2xl font-semibold text-slate-900">{title}</h2>
      <p className="mt-3 text-sm leading-6 text-slate-500">{description}</p>
      <button
        type="button"
        onClick={onClick}
        className="mt-6 rounded-2xl bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700"
      >
        {actionLabel}
      </button>
    </div>
  )
}

function FlowItem({ step, title, description }) {
  return (
    <div className="flex gap-4 rounded-3xl border border-slate-100 bg-slate-50 px-5 py-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-sm font-semibold text-white">
        {step}
      </div>
      <div>
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
      </div>
    </div>
  )
}

export default function VendorSelectionDashboard() {
  const navigate = useNavigate()

  return (
    <VendorSelectionLayout>
      <div className="space-y-6">
        <section className="overflow-hidden rounded-[32px] bg-gradient-to-r from-teal-700 to-[#2A7C88] text-white shadow-sm">
          <div className="grid gap-6 px-7 py-7 lg:grid-cols-[1.35fr_0.65fr] lg:items-center">
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-white/70">
                Vendor Selection Module
              </p>
              <h1 className="mt-4 text-3xl font-semibold leading-tight lg:text-4xl">
                Manage vendor and procurement accounts in one focused workspace.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-white/80">
                This module is separated from route operations so account review for vendor
                onboarding and procurement access stays clean, simple, and ready to present.
              </p>
            </div>

            <div className="flex justify-center lg:justify-end">
              <img
                src={truckImage}
                alt="Vendor selection"
                className="w-full max-w-xs rounded-[28px] border border-white/15 object-cover shadow-2xl"
              />
            </div>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <QuickAccessCard
            title="Vendor Accounts"
            description="Review vendor submissions, inspect company data, open supporting documents, and manage approval without entering the route module."
            actionLabel="Open Vendor Accounts"
            onClick={() => navigate("/admin/vendor/account/vendor")}
          />
          <QuickAccessCard
            title="Procurement Staff Accounts"
            description="Keep procurement user access separate so internal reviewers can be approved and monitored from the same vendor-focused workspace."
            actionLabel="Open Procurement Accounts"
            onClick={() => navigate("/admin/vendor/account/procurement_staff")}
          />
        </section>

        <section className="rounded-[32px] bg-white p-7 shadow-sm ring-1 ring-slate-100">
          <div className="flex flex-col gap-2">
            <p className="text-sm uppercase tracking-[0.24em] text-slate-400">Recommended Flow</p>
            <h2 className="text-2xl font-semibold text-slate-900">
              Clean separation between admin governance and vendor module access
            </h2>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-3">
            <FlowItem
              step="1"
              title="Vendor or procurement user submits account data"
              description="Users register, complete their profile, and upload required documents through the existing onboarding flow."
            />
            <FlowItem
              step="2"
              title="Super admin governs the vendor selection workspace"
              description="The sidebar in this module only exposes Vendor and Procurement Staff accounts to keep the scope focused."
            />
            <FlowItem
              step="3"
              title="Approved accounts continue to operational use"
              description="Vendor and procurement users then continue with their own workspace without affecting route optimization pages."
            />
          </div>
        </section>
      </div>
    </VendorSelectionLayout>
  )
}

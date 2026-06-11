import { useEffect } from "react"
import { useNavigate } from "react-router-dom"

import routeImage from "../../assets/images/route.jpg"
import vendorImage from "../../assets/images/vendor-module.png"
import accountImage from "../../assets/images/acc-module.png"
import { useAuth } from "../../context/AuthContext"
import { getEffectiveRole } from "../../utils/authFlow"
import DashboardIcon from "../../components/layout/DashboardIcon"

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-10 w-10">
      <path
        fill="currentColor"
        d="M12 2.5 4.5 5.7v5.66c0 4.69 2.96 8.98 7.5 10.14 4.54-1.16 7.5-5.45 7.5-10.14V5.7zm3.53 7.52-4.1 4.1a.75.75 0 0 1-1.06 0l-1.9-1.9a.75.75 0 1 1 1.06-1.06l1.37 1.37 3.57-3.57a.75.75 0 1 1 1.06 1.06"
      />
    </svg>
  )
}

// function AccountManagementArtwork() {
//   return (
//     <div className="mt-8 h-56 rounded-[24px] bg-[linear-gradient(180deg,#eef9fb_0%,#f8fcfd_100%)] p-5 text-left">
//       <div className="grid grid-cols-2 gap-3">
//         {["Super Admin", "Admin Ops", "Driver", "Vendor"].map((label) => (
//           <div
//             key={label}
//             className="rounded-2xl border border-[#cfe7ea] bg-white/80 px-3 py-2 text-sm font-medium text-[#2F7F8E]"
//           >
//             {label}
//           </div>
//         ))}
//       </div>

  
//     </div>
//   )
// }

function ModuleCard({ title, image, artwork, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-[30px] border border-teal-200/80 bg-white p-6 text-center shadow-[0_14px_30px_rgba(15,23,42,0.12)] transition hover:-translate-y-1 hover:border-teal-300 hover:shadow-[0_18px_36px_rgba(15,23,42,0.16)] dark:border-teal-400/55 dark:bg-slate-950 dark:shadow-none dark:hover:border-teal-300"
    >
      <p className="text-xl font-semibold uppercase tracking-tight text-[#2F7F8E] dark:text-teal-200">{title}</p>
      {artwork || (
        <img
          src={image}
          alt={title}
          className="mx-auto mt-8 h-50 w-full rounded-[24px] border border-slate-200/80 object-cover transition group-hover:scale-[1.02] dark:border-slate-700/70"
        />
      )}
    </button>
  )
}

export default function ModuleSelection() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const role = getEffectiveRole(user)

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1)
      return
    }

    navigate("/login", { replace: true })
  }

  useEffect(() => {
    if (role === "admin_operational") {
      navigate("/admin/dashboard", { replace: true })
    }
  }, [navigate, role])

  if (role !== "super_admin") {
    return null
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] px-4 py-8 text-slate-900 dark:bg-[#071321] dark:text-slate-100 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={handleBack}
        className="fixed left-5 top-5 z-30 inline-flex min-h-11 items-center gap-2 rounded-2xl border-teal-400/55 bg-slate-950/82 px-4 py-2 text-sm font-semibold text-teal-100 shadow-none backdrop-blur transition hover:border-teal-300 hover:bg-teal-400/10"
        aria-label="Back"
      >
        <DashboardIcon name="arrowLeft" className="h-4 w-4" />
        <span>Back</span>
      </button>
      {/* <div className="mx-auto max-w-7xl rounded-[36px] bg-white px-6 py-14 shadow-[0_28px_70px_rgba(15,23,42,0.08)] ring-1 ring-slate-100 sm:px-10 lg:px-14 lg:py-20"> */}
        <div className="text-center">
          <h1 className="mx-auto max-w-4xl text-5xl font-semibold leading-tight text-teal-700 dark:text-teal-200 sm:text-6xl">
            Smart Logistic Management System
          </h1>
          <p className="mt-4 text-2xl text-teal-700 dark:text-teal-200">Select Module to start</p>
        </div>

        <div className="mx-auto mt-14 grid max-w-6xl gap-8 lg:grid-cols-3">
          <ModuleCard
            title="Route Optimization"
            image={routeImage}
            onClick={() => navigate("/admin/dashboard")}
          />
          <ModuleCard
            title="Vendor Selection"
            image={vendorImage}
            onClick={() => navigate("/procurement/dashboard")}
          />
          <ModuleCard
            title="Account Management"
            image={accountImage}
            // artwork={<AccountManagementArtwork />}
            onClick={() => navigate("/admin/account")}
          />
        </div>
      
    </div>
  )
}

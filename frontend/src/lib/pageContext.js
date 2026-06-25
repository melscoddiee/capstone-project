export const PAGE_CONTEXT_RULES = [
  {
    test: (pathname) => pathname === "/login",
    pageScope: "auth_login",
    pageLabel: "Login",
    pageHint: "proses login, input username atau email, pengecekan password, redirect ke pending workspace, dan panduan akses sesuai role.",
  },
  {
    test: (pathname) => pathname === "/register/driver",
    pageScope: "auth_register_driver",
    pageLabel: "Driver Registration",
    pageHint: "pendaftaran akun driver, pemilihan site, field wajib, aturan password, dan langkah onboarding setelah daftar.",
  },
  {
    test: (pathname) => pathname === "/register/vendor",
    pageScope: "auth_register_vendor",
    pageLabel: "Vendor Registration",
    pageHint: "pendaftaran akun vendor, pemilihan site, field wajib, kesiapan onboarding vendor, dan langkah setelah daftar.",
  },
  {
    test: (pathname) => pathname === "/register/procurement",
    pageScope: "auth_register_procurement",
    pageLabel: "Procurement Registration",
    pageHint: "pendaftaran akun procurement staff, pemilihan site, field wajib, aturan password, dan kesiapan approval setelah daftar.",
  },
  {
    test: (pathname) => pathname === "/forgot-password",
    pageScope: "auth_forgot_password",
    pageLabel: "Forgot Password",
    pageHint: "permintaan reset password, ekspektasi pemulihan akun, dan cara kembali ke login.",
  },
  {
    test: (pathname) => pathname === "/reset-password",
    pageScope: "auth_reset_password",
    pageLabel: "Reset Password",
    pageHint: "pengaturan password baru, pengecekan aturan password, dan langkah berikutnya setelah reset berhasil.",
  },
  {
    test: (pathname) => pathname === "/onboarding",
    pageScope: "pending_onboarding",
    pageLabel: "Pending Onboarding",
    pageHint: "melengkapi field profil yang masih pending, upload dokumen wajib, kelengkapan onboarding, dan kesiapan submit untuk review.",
  },
  {
    test: (pathname) => pathname === "/waiting-approval",
    pageScope: "waiting_approval",
    pageLabel: "Waiting Approval",
    pageHint: "status approval yang masih pending, timeline menunggu review, status review admin, kesiapan revisi, dan alasan akses masih dibatasi.",
  },
  {
    test: (pathname) => /^\/admin\/route\/[^/]+$/.test(pathname),
    pageScope: "admin_route_detail",
    pageLabel: "Admin Route Detail",
    pageHint: "route detail review, stop order, route geometry, driver recommendations, and assign driver actions.",
  },
  {
    test: (pathname) => pathname === "/admin/route",
    pageScope: "admin_route_optimization",
    pageLabel: "Admin Route Optimization",
    pageHint: "optimization runs, generate clusters, run optimization, adjust clusters, and review generated routes.",
  },
  {
    test: (pathname) => pathname === "/admin/pickup",
    pageScope: "admin_pickup_data",
    pageLabel: "Admin Pickup Data",
    pageHint: "pickup job generation, validation, reset batch, service date checks, and send-to-optimization steps.",
  },
  {
    test: (pathname) => pathname === "/admin/monitoring",
    pageScope: "admin_route_monitoring",
    pageLabel: "Admin Route Monitoring",
    pageHint: "route progress, route status, next stop visibility, issue count, and execution monitoring.",
  },
  {
    test: (pathname) => pathname === "/admin/history",
    pageScope: "admin_route_history",
    pageLabel: "Admin Route History",
    pageHint: "route history, older service dates, completed routes, interrupted routes, and issue review.",
  },
  {
    test: (pathname) => pathname === "/admin/report-route",
    pageScope: "admin_route_summary",
    pageLabel: "Admin Route Summary",
    pageHint: "route summaries, route reporting, and aggregate route review.",
  },
  {
    test: (pathname) => pathname === "/admin/report-issue",
    pageScope: "admin_issue_summary",
    pageLabel: "Admin Issue Summary",
    pageHint: "issue summaries, emergency stops, driver rejections, and abnormal route events.",
  },
  {
    test: (pathname) => pathname === "/admin/driver",
    pageScope: "admin_driver_management",
    pageLabel: "Admin Driver Management",
    pageHint: "driver records, active status, approval state, and assignment readiness.",
  },
  {
    test: (pathname) => pathname === "/admin/vehicle",
    pageScope: "admin_vehicle_management",
    pageLabel: "Admin Vehicle Management",
    pageHint: "vehicle setup, active vehicles, capacity, and route assignment readiness.",
  },
  {
    test: (pathname) => pathname === "/admin/pickup-nodes",
    pageScope: "admin_pickup_nodes",
    pageLabel: "Admin Pickup Nodes",
    pageHint: "pickup node records, location validity, and optimization input readiness.",
  },
  {
    test: (pathname) => pathname === "/admin/pickup-schedules",
    pageScope: "admin_pickup_schedules",
    pageLabel: "Admin Pickup Schedules",
    pageHint: "pickup schedules, active schedules, and pickup generation prerequisites.",
  },
  {
    test: (pathname) => pathname === "/admin/depots",
    pageScope: "admin_depot_management",
    pageLabel: "Admin Depot Management",
    pageHint: "depot setup, route start or end coordinates, and route readiness prerequisites.",
  },
  {
    test: (pathname) => pathname.startsWith("/admin/account"),
    pageScope: "admin_account_management",
    pageLabel: "Admin Account Management",
    pageHint: "account approval, account detail review, role-based account actions, and onboarding status.",
  },
  {
    test: (pathname) => pathname.startsWith("/admin/vendor"),
    pageScope: "admin_vendor_management",
    pageLabel: "Admin Vendor Management",
    pageHint: "vendor review, vendor account management, and vendor qualification or approval flow.",
  },
  {
    test: (pathname) => pathname === "/admin/dashboard",
    pageScope: "admin_dashboard",
    pageLabel: "Admin Dashboard",
    pageHint: "overall operational overview, route readiness, and shortcuts to admin workflows.",
  },
  {
    test: (pathname) => pathname === "/admin/profile",
    pageScope: "admin_profile",
    pageLabel: "Admin Profile",
    pageHint: "administrator account details and workspace identity settings.",
  },
  {
    test: (pathname) => pathname === "/admin",
    pageScope: "admin_module_selection",
    pageLabel: "Admin Module Selection",
    pageHint: "choosing the operational module or workflow to open next.",
  },
  {
    test: (pathname) => pathname === "/driver/dashboard",
    pageScope: "driver_dashboard",
    pageLabel: "Driver Dashboard",
    pageHint: "assigned route visibility, next stop summary, start route, confirm pickup, and emergency actions.",
  },
  {
    test: (pathname) => pathname === "/driver/route",
    pageScope: "driver_route",
    pageLabel: "Driver Route",
    pageHint: "route execution, next stop, navigate, confirm pickup, and route progress.",
  },
  {
    test: (pathname) => pathname === "/driver/history",
    pageScope: "driver_history",
    pageLabel: "Driver History",
    pageHint: "past routes, selected service date, completed routes, interrupted routes, and rejected routes.",
  },
  {
    test: (pathname) => pathname === "/driver/notifications",
    pageScope: "driver_notifications",
    pageLabel: "Driver Notifications",
    pageHint: "assigned route notifications, next stop reminders, and recent route updates.",
  },
  {
    test: (pathname) => pathname === "/driver/profile",
    pageScope: "driver_profile",
    pageLabel: "Driver Profile",
    pageHint: "driver identity, assigned vehicle, route scope, and account profile details.",
  },
  {
    test: (pathname) => pathname === "/customer/dashboard",
    pageScope: "customer_dashboard",
    pageLabel: "Customer Dashboard",
    pageHint: "service overview, payment status, subscription readiness, next pickup visibility, and customer service registration status.",
  },
  {
    test: (pathname) => pathname === "/customer/service-registration",
    pageScope: "customer_service_registration",
    pageLabel: "Customer Service Registration",
    pageHint: "customer service registration form, Bali location validation, package selection, pickup day frequency, subscription duration, and payment preparation.",
  },
  {
    test: (pathname) => pathname === "/customer/pickup-status",
    pageScope: "customer_pickup_status",
    pageLabel: "Customer Pickup Status",
    pageHint: "customer pickup readiness, application approval, payment confirmation, active subscription, next pickup visibility, and operational pickup job generation.",
  },
  {
    test: (pathname) => pathname === "/customer/profile",
    pageScope: "customer_profile",
    pageLabel: "Customer Profile",
    pageHint: "customer account, service identity, pickup address, subscription data, and support path for service data changes.",
  },
  {
    test: (pathname) => pathname === "/vendor/dashboard",
    pageScope: "vendor_dashboard",
    pageLabel: "Vendor Dashboard",
    pageHint: "ringkasan workspace vendor, batasan fitur yang masih in development, dan status vendor saat ini.",
  },
  {
    test: (pathname) => pathname === "/vendor/setup",
    pageScope: "vendor_setup",
    pageLabel: "Vendor Company Profile",
    pageHint: "company profile vendor, dokumen kualifikasi, review summary, dan keamanan akun.",
  },
  {
    test: (pathname, searchParams) => pathname === "/vendor/profile" && searchParams.get("section") === "documents",
    pageScope: "vendor_documents",
    pageLabel: "Vendor Company Profile Documents",
    pageHint: "section dokumen di company profile vendor, status upload, dokumen rejected atau missing, dan kesiapan verifikasi.",
  },
  {
    test: (pathname) => pathname === "/vendor/profile",
    pageScope: "vendor_profile",
    pageLabel: "Vendor Company Profile",
    pageHint: "company profile vendor, dokumen kualifikasi, review summary, dan keamanan akun.",
  },
  {
    test: (pathname) => pathname === "/vendor/documents",
    pageScope: "vendor_documents",
    pageLabel: "Vendor Company Profile Documents",
    pageHint: "section dokumen di company profile vendor, status upload, dan kesiapan verifikasi.",
  },
  {
    test: (pathname) => pathname === "/vendor/analytics",
    pageScope: "vendor_analytics",
    pageLabel: "Vendor Performance Feedback",
    pageHint: "hasil feedback performa vendor, rekomendasi procurement, dan next action.",
  },
  {
    test: (pathname) => pathname === "/vendor/notifications",
    pageScope: "vendor_notifications",
    pageLabel: "Vendor Notifications",
    pageHint: "update review vendor dan ringkasan evaluasi yang dipublikasikan bila tersedia.",
  },
  {
    test: (pathname) => pathname === "/vendor/feedback",
    pageScope: "vendor_feedback",
    pageLabel: "Vendor Feedback",
    pageHint: "feedback vendor yang dipublikasikan, insight review, dan batasan fitur saat ini.",
  },
  {
    test: (pathname) => pathname === "/procurement/dashboard",
    pageScope: "procurement_dashboard",
    pageLabel: "Procurement Dashboard",
    pageHint: "overview procurement, prioritas review vendor, dan ringkasan decision support.",
  },
  {
    test: (pathname) => pathname === "/procurement/vendors",
    pageScope: "procurement_vendors",
    pageLabel: "Procurement Vendor Registry",
    pageHint: "registry vendor, review akun vendor, dan eksplorasi vendor dari sisi procurement.",
  },
  {
    test: (pathname) => /^\/procurement\/vendors\/[^/]+$/.test(pathname),
    pageScope: "procurement_vendor_detail",
    pageLabel: "Procurement Vendor Detail",
    pageHint: "review detail vendor, konteks evaluasi, dan decision support dari sisi procurement.",
  },
  {
    test: (pathname) => pathname === "/procurement/evaluation" || pathname === "/procurement/evaluations",
    pageScope: "procurement_evaluations",
    pageLabel: "Procurement Evaluations",
    pageHint: "evaluasi vendor, dukungan scoring, dan batasan prototype yang masih relevan.",
  },
  {
    test: (pathname) => pathname === "/procurement/recommendations",
    pageScope: "procurement_recommendations",
    pageLabel: "Procurement Recommendations",
    pageHint: "dukungan recommendation, interpretasi ranking, dan catatan bahwa keputusan akhir tidak otomatis.",
  },
  {
    test: (pathname) => pathname === "/procurement/history",
    pageScope: "procurement_history",
    pageLabel: "Procurement History",
    pageHint: "riwayat review procurement dan pelacakan keputusan vendor.",
  },
  {
    test: (pathname) => pathname === "/procurement/ranking",
    pageScope: "procurement_ranking",
    pageLabel: "Procurement Ranking",
    pageHint: "interpretasi ranking vendor dan catatan decision-support.",
  },
  {
    test: (pathname) => pathname === "/procurement/profile",
    pageScope: "procurement_profile",
    pageLabel: "Procurement Profile",
    pageHint: "detail akun procurement dan identitas workspace reviewer.",
  },
]

export function resolvePageContext(pathname, userRole) {
  const [pathOnly, rawSearch = ""] = String(pathname || "").split("?")
  const searchParams = new URLSearchParams(rawSearch)
  const matchedContext = PAGE_CONTEXT_RULES.find((rule) => rule.test(pathOnly, searchParams))

  if (matchedContext) {
    return matchedContext
  }

  if (pathOnly.startsWith("/admin")) {
    return {
      pageScope: "admin_workspace",
      pageLabel: "Admin Workspace",
      pageHint: "admin operational workflows and prefer admin knowledge before other modules.",
    }
  }

  if (pathOnly.startsWith("/driver")) {
    return {
      pageScope: "driver_workspace",
      pageLabel: "Driver Workspace",
      pageHint: "assigned routes, route execution, history, and driver-specific actions.",
    }
  }

  if (pathOnly.startsWith("/customer")) {
    return {
      pageScope: "customer_workspace",
      pageLabel: "Customer Workspace",
      pageHint: "customer service registration, payment, subscription readiness, pickup schedule, and profile support workflow.",
    }
  }

  if (pathOnly.startsWith("/vendor")) {
    return {
      pageScope: "vendor_workspace",
      pageLabel: "Vendor Workspace",
      pageHint: "workflow vendor dan penandaan jelas untuk fitur yang belum lengkap atau masih in development.",
    }
  }

  if (pathOnly.startsWith("/procurement")) {
    return {
      pageScope: "procurement_workspace",
      pageLabel: "Procurement Workspace",
      pageHint: "workflow procurement dan penandaan jelas untuk capability yang masih prototype atau in development.",
    }
  }

  return {
    pageScope: `${userRole || "user"}_workspace`,
    pageLabel: "General Workspace",
    pageHint: "Use the user role and latest message to choose the most relevant workflow guidance.",
  }
}

import { Suspense, lazy } from "react"
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom"

import FloatingChatbot from "../components/chatbot/FloatingChatbot"
import RouteModuleScopeGate from "../components/route/RouteModuleScopeGate"
import PageSnapshotProvider from "../context/PageSnapshotProvider"
import PageLoader from "../components/ui/PageLoader"
import { useAuth } from "../hooks/useAuth"
import { getEffectiveRole } from "../utils/authFlow"
import ForgotPassword from "../pages/auth/ForgotPassword"
import Login from "../pages/auth/Login"
import RegisterDriver from "../pages/auth/RegisterDriver"
import RegisterVendor from "../pages/auth/RegisterVendor"
import ResetPassword from "../pages/auth/ResetPassword"
import WaitingApproval from "../pages/auth/WaitingApproval"
import LandingPage from "../pages/landing/LandingPage"
import ProtectedRoute from "./ProtectedRoute"

const ModuleSelection = lazy(() => import("../pages/admin/ModuleSelection"))
const AdminDashboard = lazy(() => import("../pages/admin/Dashboard"))
const AdminProfile = lazy(() => import("../pages/admin/AdminProfile"))
const DriverManagement = lazy(() => import("../pages/admin/DriverManagement"))
const VehicleManagement = lazy(() => import("../pages/admin/VehicleManagement"))
const CustomerApplications = lazy(() => import("../pages/admin/CustomerApplications"))
const PickupData = lazy(() => import("../pages/admin/PickupData"))
const RouteOptimization = lazy(() => import("../pages/admin/RouteOptimization"))
const RouteDetail = lazy(() => import("../pages/admin/RouteDetail"))
const RouteMonitoring = lazy(() => import("../pages/admin/RouteMonitoring"))
const RouteHistory = lazy(() => import("../pages/admin/RouteHistory"))
const RouteSummary = lazy(() => import("../pages/admin/RouteSummary"))
const IssueSummary = lazy(() => import("../pages/admin/IssueSummary"))
const PickupNodes = lazy(() => import("../pages/admin/PickupNodes"))
const PickupSchedules = lazy(() => import("../pages/admin/PickupSchedules"))
const DepotManagement = lazy(() => import("../pages/admin/DepotManagement"))
const AccountManagementDashboard = lazy(() => import("../pages/admin/account/AccountManagementDashboard"))
const DriverAccount = lazy(() => import("../pages/admin/account/DriverAccount"))
const VendorAccount = lazy(() => import("../pages/admin/account/VendorAccount"))
const VendorAccountDetail = lazy(() => import("../pages/admin/account/VendorAccountDetail"))
const ProcurementAccount = lazy(() => import("../pages/admin/account/ProcurementAccount"))
const AdminAccount = lazy(() => import("../pages/admin/account/AdminAccount"))
const OperationalAdminAccount = lazy(() => import("../pages/admin/account/OperationalAdminAccount"))
const AccountDetail = lazy(() => import("../pages/admin/account/AccountDetail"))

const CompleteProfile = lazy(() => import("../pages/driver/CompleteProfile"))
const DriverDashboard = lazy(() => import("../pages/driver/DriverDasboard"))

const ProcurementDashboard = lazy(() => import("../pages/procurement-staff/ProcurementDashboard"))
const VendorManagement = lazy(() => import("../pages/procurement-staff/VendorManagement"))
const ProcurementVendorDetail = lazy(() => import("../pages/procurement-staff/ProcurementVendorDetail"))
const EvaluationCriteria = lazy(() => import("../pages/procurement-staff/EvaluationCriteria"))
const VendorEvaluation = lazy(() => import("../pages/procurement-staff/VendorEvaluation"))
const VendorRecommendations = lazy(() => import("../pages/procurement-staff/VendorRecommendations"))
const VendorPerformanceHistory = lazy(() => import("../pages/procurement-staff/VendorPerformanceHistory"))
const VendorRanking = lazy(() => import("../pages/procurement-staff/VendorRanking"))
const ProcurementAnalytics = lazy(() => import("../pages/procurement-staff/ProcurementAnalytics"))
const ProcurementProfile = lazy(() => import("../pages/procurement-staff/ProcurementProfile"))

const VendorDashboard = lazy(() => import("../pages/vendor/VendorDashboard"))
const VendorProfile = lazy(() => import("../pages/vendor/VendorProfile"))
const VendorNotifications = lazy(() => import("../pages/vendor/VendorNotifications"))
const VendorFeedback = lazy(() => import("../pages/vendor/VendorFeedback"))
const CustomerLanding = lazy(() => import("../pages/customer/CustomerLanding"))
const CustomerRegister = lazy(() => import("../pages/customer/CustomerRegister"))
const CustomerDashboard = lazy(() => import("../pages/customer/CustomerDashboard"))
const ServiceRegistration = lazy(() => import("../pages/customer/ServiceRegistration"))
const CustomerPickupStatus = lazy(() => import("../pages/customer/CustomerPickupStatus"))
const CustomerProfile = lazy(() => import("../pages/customer/CustomerProfile"))

function LegacyVendorAccountDetailRedirect() {
  const { role, id } = useParams()

  if (!role || !id) {
    return <Navigate to="/admin/account" replace />
  }

  return <Navigate to={`/admin/account/${role}/${id}`} replace />
}

export default function AppRoutes() {
  const { user, loading } = useAuth()
  const userRole = getEffectiveRole(user)
  const operationsRoles = ["super_admin", "admin_operational"]
  const accountManagementRoles = ["super_admin", "admin_operational"]
  const superAdminRoles = ["super_admin"]
  const procurementRoles = ["super_admin", "procurement_staff"]

  return (
    <BrowserRouter>
      <PageSnapshotProvider userRole={userRole}>
        <Suspense fallback={<PageLoader />}>
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/service-registration" element={<Navigate to="/customer" replace />} />
          <Route path="/customer" element={<CustomerLanding />} />
          <Route path="/customer/register" element={<CustomerRegister />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route path="/register/driver" element={<RegisterDriver />} />
          <Route path="/register/vendor" element={<RegisterVendor />} />
          <Route path="/register/procurement" element={<Navigate to="/login?role=procurement_staff" replace />} />

          <Route path="/vendor/login" element={<Navigate to="/login" replace />} />
          <Route path="/vendor/register" element={<Navigate to="/register/vendor" replace />} />
          <Route path="/vendor/portal" element={<Navigate to="/vendor/dashboard" replace />} />

          <Route
            path="/customer/dashboard"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="customer">
                <CustomerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/service-registration"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="customer">
                <ServiceRegistration />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/pickup-status"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="customer">
                <CustomerPickupStatus />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/profile"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="customer">
                <CustomerProfile />
              </ProtectedRoute>
            }
          />

          <Route
            path="/onboarding"
            element={
              <ProtectedRoute user={user} loading={loading} requireApproved={false}>
                <CompleteProfile />
              </ProtectedRoute>
            }
          />

          <Route
            path="/waiting-approval"
            element={
              <ProtectedRoute user={user} loading={loading} requireApproved={false}>
                <WaitingApproval />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <ModuleSelection />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <AdminDashboard />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/profile"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <AdminProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/customer-applications"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <CustomerApplications />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pickup"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <PickupData />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/route"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <RouteOptimization />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/route/:routeId"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <RouteDetail />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/monitoring"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <RouteMonitoring />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/history"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <RouteHistory />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/report-route"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <RouteSummary />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/report-issue"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <RouteModuleScopeGate user={user}>
                  <IssueSummary />
                </RouteModuleScopeGate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/driver"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <DriverManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vehicle"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <VehicleManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pickup-nodes"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <PickupNodes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/pickup-schedules"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <PickupSchedules />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/depots"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
                <DepotManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={accountManagementRoles}>
                {getEffectiveRole(user) === "admin_operational" ? (
                  <Navigate to="/admin/account/driver" replace />
                ) : (
                  <AccountManagementDashboard />
                )}
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/super_admin"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <AdminAccount />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/admin_operational"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <OperationalAdminAccount />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/driver"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={accountManagementRoles}>
                <DriverAccount />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/vendor"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <VendorAccount />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/vendor/review/:vendorId"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <VendorAccountDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/procurement_staff"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <ProcurementAccount />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/account/:role/:id"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={accountManagementRoles}>
                <AccountDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vendor"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <Navigate to="/procurement/dashboard" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vendor/account/vendor"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <Navigate to="/admin/account/vendor" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vendor/account/procurement_staff"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <Navigate to="/admin/account/procurement_staff" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/vendor/account/:role/:id"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={superAdminRoles}>
                <LegacyVendorAccountDetailRedirect />
              </ProtectedRoute>
            }
          />

          <Route
            path="/driver/dashboard"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="driver">
                <DriverDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/driver/route"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="driver">
                <DriverDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/driver/history"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="driver">
                <DriverDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/driver/notifications"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="driver">
                <DriverDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/driver/profile"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="driver">
                <DriverDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/vendor/dashboard"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
                <VendorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/setup"
            element={
              <ProtectedRoute user={user} loading={loading} requireApproved={false}>
                <VendorProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/profile"
            element={
              <ProtectedRoute user={user} loading={loading} requireApproved={false}>
                <VendorProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/documents"
            element={
              <ProtectedRoute user={user} loading={loading} requireApproved={false}>
                <Navigate to="/vendor/profile?section=documents" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/analytics"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
                <Navigate to="/vendor/feedback" replace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/notifications"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
                <VendorNotifications />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vendor/feedback"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
                <VendorFeedback />
              </ProtectedRoute>
            }
          />

          <Route
            path="/procurement/dashboard"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <ProcurementDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/vendors"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorManagement />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/vendors/:vendorId"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <ProcurementVendorDetail />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/evaluation"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorEvaluation />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/evaluation-criteria"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <EvaluationCriteria />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/evaluations"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorEvaluation />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/recommendations"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorRecommendations />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/history"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorPerformanceHistory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/ranking"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <VendorRanking />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/analytics"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <ProcurementAnalytics />
              </ProtectedRoute>
            }
          />
          <Route
            path="/procurement/profile"
            element={
              <ProtectedRoute user={user} loading={loading} allowedRoles={procurementRoles}>
                <ProcurementProfile />
              </ProtectedRoute>
            }
          />
          </Routes>
          <FloatingChatbot />
        </Suspense>
      </PageSnapshotProvider>
    </BrowserRouter>
  )
}

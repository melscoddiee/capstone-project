import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import PageLoader from "../components/ui/PageLoader"
import { useAuth } from "../context/AuthContext"
import ModuleSelection from "../pages/admin/ModuleSelection"
import AccountDetail from "../pages/admin/account/AccountDetail"
import AdminAccount from "../pages/admin/account/AdminAccount"
import DriverAccount from "../pages/admin/account/DriverAccount"
import ProcurementAccount from "../pages/admin/account/ProcurementAccount"
import VendorAccount from "../pages/admin/account/VendorAccount"
import AdminDashboard from "../pages/admin/Dashboard"
import AdminProfile from "../pages/admin/AdminProfile"
import DriverManagement from "../pages/admin/DriverManagement"
import IssueSummary from "../pages/admin/IssueSummary"
import PickupData from "../pages/admin/PickupData"
import RouteMonitoring from "../pages/admin/RouteMonitoring"
import RouteOptimization from "../pages/admin/RouteOptimization"
import RouteSummary from "../pages/admin/RouteSummary"
import VehicleManagement from "../pages/admin/VehicleManagement"
import Login from "../pages/auth/Login"
import RegisterDriver from "../pages/auth/RegisterDriver"
import RegisterProcurement from "../pages/auth/RegisterProcurement"
import RegisterVendor from "../pages/auth/RegisterVendor"
import ResetPassword from "../pages/auth/ResetPassword"
import WaitingApproval from "../pages/auth/WaitingApproval"
import CompleteProfile from "../pages/driver/CompleteProfile"
import DriverDashboard from "../pages/driver/DriverDasboard"
import LandingPage from "../pages/landing/LandingPage"
import ProcurementDashboard from "../pages/procurement-staff/ProcurementDashboard"
import ProcurementProfile from "../pages/procurement-staff/ProcurementProfile"
import VendorEvaluation from "../pages/procurement-staff/VendorEvaluation"
import VendorDashboard from "../pages/vendor/VendorDashboard"
import VendorDashboardLegacy from "../pages/vendor/VendorDashboardLegacy"
import VendorAnalytics from "../pages/vendor/VendorAnalytics"
import VendorDocuments from "../pages/vendor/VendorDocuments"
import VendorFeedback from "../pages/vendor/VendorFeedback"
import VendorLogin from "../pages/vendor/VendorLogin"
import VendorNotifications from "../pages/vendor/VendorNotifications"
import VendorProfile from "../pages/vendor/VendorProfile"
import VendorRegister from "../pages/vendor/VendorRegister"
import ProtectedRoute from "./ProtectedRoute"


export default function AppRoutes() {
  const { user, loading } = useAuth()

  if (loading) {
    return <PageLoader />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route path="/vendor/register" element={<VendorRegister />} />
        <Route path="/vendor/login" element={<VendorLogin />} />
        <Route path="/vendor/portal" element={<VendorDashboard />} />
        <Route
          path="/vendor/setup"
          element={
            <ProtectedRoute user={user} loading={loading} requireApproved={false}>
              <VendorProfile />
            </ProtectedRoute>
          }
        />

        <Route path="/register/driver" element={<RegisterDriver />} />
        <Route path="/register/vendor" element={<RegisterVendor />} />
        <Route path="/register/procurement" element={<RegisterProcurement />} />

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
          path="/admin/dashboard"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/profile"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <AdminProfile />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/pickup"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <PickupData />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/route"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <RouteOptimization />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/monitoring"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <RouteMonitoring />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/report-route"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <RouteSummary />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/report-issue"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <IssueSummary />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/driver"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <DriverManagement />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/vehicle"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VehicleManagement />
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
          path="/vendor/dashboard"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
              <VendorDashboardLegacy />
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
              <VendorDocuments />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vendor/analytics"
          element={
            <ProtectedRoute user={user} loading={loading} requireApproved={false}>
              <VendorAnalytics />
            </ProtectedRoute>
          }
        />

        <Route
          path="/vendor/notifications"
          element={
            <ProtectedRoute user={user} loading={loading} requireApproved={false}>
              <VendorNotifications />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/dashboard"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <ProcurementDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/vendors"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <Navigate to="/procurement/dashboard" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/evaluation"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <VendorEvaluation />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/ranking"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <Navigate to="/procurement/dashboard" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/analytics"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <Navigate to="/procurement/dashboard" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/procurement/profile"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <ProcurementProfile />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/account/admin"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <AdminAccount />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/account/driver"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <DriverAccount />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/account/vendor"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VendorAccount />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/account/procurement"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <ProcurementAccount />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/account/:role/:id"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <AccountDetail />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <ModuleSelection />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

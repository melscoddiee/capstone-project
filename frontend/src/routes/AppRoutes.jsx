import { Suspense, lazy } from "react"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import LandingPage from "../pages/landing/LandingPage"
import Login from "../pages/auth/Login"
import ForgotPassword from "../pages/auth/ForgotPassword"
import RegisterDriver from "../pages/auth/RegisterDriver"
import RegisterVendor from "../pages/auth/RegisterVendor" 
import RegisterProcurement from "../pages/auth/RegisterProcurement"
import WaitingApproval from "../pages/auth/WaitingApproval"
import ResetPassword from "../pages/auth/ResetPassword"
import ProtectedRoute from "./ProtectedRoute"
import { useAuth } from "../hooks/useAuth"
import PageLoader from "../components/ui/PageLoader"
import FloatingChatbot from "../components/chatbot/FloatingChatbot"

const ModuleSelection = lazy(() => import("../pages/admin/ModuleSelection"))
const AdminDashboard = lazy(() => import("../pages/admin/Dashboard"))
const DriverAccount = lazy(() => import("../pages/admin/account/DriverAccount"))
const DriverDashboard = lazy(() => import("../pages/driver/DriverDasboard"))
const VendorAccount = lazy(() => import("../pages/admin/account/VendorAccount"))
const ProcurementAccount = lazy(() => import("../pages/admin/account/ProcurementAccount"))
const AdminAccount = lazy(() => import("../pages/admin/account/AdminAccount"))
const AccountDetail = lazy(() => import("../pages/admin/account/AccountDetail"))
const CompleteProfile = lazy(() => import("../pages/driver/CompleteProfile"))
const VendorDashboard = lazy(() => import("../pages/vendor/VendorDashboard"))
const ProcurementDashboard = lazy(() => import("../pages/procurement-staff/ProcurementDashboard"))
const VendorManagement = lazy(() => import("../pages/procurement-staff/VendorManagement"))
const EvaluationCriteria = lazy(() => import("../pages/procurement-staff/EvaluationCriteria"))
const VendorEvaluation = lazy(() => import("../pages/procurement-staff/VendorEvaluation"))
const VendorRecommendations = lazy(() => import("../pages/procurement-staff/VendorRecommendations"))
const VendorPerformanceHistory = lazy(() => import("../pages/procurement-staff/VendorPerformanceHistory"))
const ProcurementProfile = lazy(() => import("../pages/procurement-staff/ProcurementProfile"))
const DriverManagement = lazy(() => import("../pages/admin/DriverManagement"))
const VehicleManagement = lazy(() => import("../pages/admin/VehicleManagement"))
const PickupData = lazy(() => import("../pages/admin/PickupData"))
const RouteOptimization = lazy(() => import("../pages/admin/RouteOptimization"))
const RouteDetail = lazy(() => import("../pages/admin/RouteDetail"))
const RouteMonitoring = lazy(() => import("../pages/admin/RouteMonitoring"))
const RouteHistory = lazy(() => import("../pages/admin/RouteHistory"))
const IssueSummary = lazy(() => import("../pages/admin/IssueSummary"))
const PickupNodes = lazy(() => import("../pages/admin/PickupNodes"))
const PickupSchedules = lazy(() => import("../pages/admin/PickupSchedules"))
const DepotManagement = lazy(() => import("../pages/admin/DepotManagement"))
const VendorSelectionDashboard = lazy(() => import("../pages/admin/vendor/VendorSelectionDashboard"))
const VendorSelectionVendorAccount = lazy(() => import("../pages/admin/vendor/VendorSelectionVendorAccount"))
const VendorSelectionProcurementAccount = lazy(() => import("../pages/admin/vendor/VendorSelectionProcurementAccount"))
const VendorSelectionAccountDetail = lazy(() => import("../pages/admin/vendor/VendorSelectionAccountDetail"))


export default function AppRoutes() {
  const { user, loading } = useAuth()

  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>

        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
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
        
        // Admin Routes Pages

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <AdminDashboard />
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
          path="/admin/route/:routeId"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <RouteDetail />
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
          path="/admin/history"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <RouteHistory />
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
          path="/admin/pickup-nodes"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <PickupNodes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/pickup-schedules"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <PickupSchedules />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/depots"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <DepotManagement />
            </ProtectedRoute>
          }
        />

        // Admin Vendor Selection pages

        <Route
          path="/admin/vendor"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VendorSelectionDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/vendor/account/vendor"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VendorSelectionVendorAccount />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/vendor/account/procurement"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VendorSelectionProcurementAccount />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/vendor/account/:role/:id"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="admin">
              <VendorSelectionAccountDetail />
            </ProtectedRoute>
          }
        />

        // Driver Pages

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

        // Vendor Pages

        <Route
          path="/vendor/dashboard"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="vendor">
              <VendorDashboard />
            </ProtectedRoute>
          }
        />

        // Procurement Staff Pages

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
              <VendorManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/procurement/evaluation-criteria"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <EvaluationCriteria />
            </ProtectedRoute>
          }
        />
        <Route
          path="/procurement/evaluations"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <VendorEvaluation />
            </ProtectedRoute>
          }
        />
        <Route
          path="/procurement/recommendations"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <VendorRecommendations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/procurement/history"
          element={
            <ProtectedRoute user={user} loading={loading} allowedRole="procurement">
              <VendorPerformanceHistory />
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

        // Admin Account Management Pages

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
        <FloatingChatbot />
      </Suspense>
    </BrowserRouter>
  )
}

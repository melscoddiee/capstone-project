import { BrowserRouter, Routes, Route } from "react-router-dom"
import LandingPage from "../pages/landing/LandingPage"
import Login from "../pages/auth/Login"
// import Register from "../pages/auth/Register"
import RegisterDriver from "../pages/auth/RegisterDriver"
import RegisterVendor from "../pages/auth/RegisterVendor" 
import RegisterProcurement from "../pages/auth/RegisterProcurement"
import WaitingApproval from "../pages/auth/WaitingApproval"
import ResetPassword from "../pages/auth/ResetPassword"
import ModuleSelection from "../pages/admin/ModuleSelection"
import ProtectedRoute from "./ProtectedRoute"
import AdminDashboard from "../pages/admin/Dashboard"
import DriverAccount from "../pages/admin/account/DriverAccount"
import DriverDashboard from "../pages/driver/DriverDasboard"
import VendorAccount from "../pages/admin/account/VendorAccount"
import ProcurementAccount from "../pages/admin/account/ProcurementAccount"
import AdminAccount from "../pages/admin/account/AdminAccount"
import AccountDetail from "../pages/admin/account/AccountDetail"
import { useAuth } from "../context/AuthContext"
import CompleteProfile from "../pages/driver/CompleteProfile"
import VendorDashboard from "../pages/vendor/VendorDashboard"
import ProcurementDashboard from "../pages/procurement-staff/ProcurementDashboard"
import PageLoader from "../components/ui/PageLoader"
import VendorManagement from "../pages/procurement-staff/VendorManagement"
import EvaluationCriteria from "../pages/procurement-staff/EvaluationCriteria"
import VendorEvaluation from "../pages/procurement-staff/VendorEvaluation"
import VendorRecommendations from "../pages/procurement-staff/VendorRecommendations"
import VendorPerformanceHistory from "../pages/procurement-staff/VendorPerformanceHistory"
import ProcurementProfile from "../pages/procurement-staff/ProcurementProfile"
import DriverManagement from "../pages/admin/DriverManagement"
import VehicleManagement from "../pages/admin/VehicleManagement"
import PickupData from "../pages/admin/PickupData"
import RouteOptimization from "../pages/admin/RouteOptimization"
import RouteDetail from "../pages/admin/RouteDetail"
import PickupNodes from "../pages/admin/PickupNodes"
import PickupSchedules from "../pages/admin/PickupSchedules"
import DepotManagement from "../pages/admin/DepotManagement"
import VendorSelectionDashboard from "../pages/admin/vendor/VendorSelectionDashboard"
import VendorSelectionVendorAccount from "../pages/admin/vendor/VendorSelectionVendorAccount"
import VendorSelectionProcurementAccount from "../pages/admin/vendor/VendorSelectionProcurementAccount"
import VendorSelectionAccountDetail from "../pages/admin/vendor/VendorSelectionAccountDetail"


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
        {/* <Route path="/register" element={<Register />} /> */}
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

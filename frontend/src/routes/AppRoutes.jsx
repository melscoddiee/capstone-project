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

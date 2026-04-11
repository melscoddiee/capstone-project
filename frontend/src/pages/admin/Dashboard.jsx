import AdminLayout from "../../components/layout/AdminLayout"
import truckImage from "../../assets/images/truck.jpg"

export default function AdminDashboard() {
  return (
    <AdminLayout>
      <div className="flex flex-col items-center justify-center h-full">

        <h1 className="text-4xl font-semibold text-teal-700 mb-6">
          Welcome to Logistics Management System
        </h1>

        <img src={truckImage} className="w-90" />

      </div>
    </AdminLayout>
  )
}
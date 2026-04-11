import Sidebar from "./Sidebar"

export default function AdminLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-gray-100">

      {/* SIDEBAR */}
      <Sidebar />

      {/* CONTENT */}
      <div className="min-w-0 flex-1 p-5 lg:p-6 xl:p-7">
        {children}
      </div>

    </div>
  )
}

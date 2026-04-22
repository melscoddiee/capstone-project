import Sidebar from "./Sidebar"

export default function AdminLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />

      <div className="min-w-0 flex-1">
        <main className="min-h-screen p-4 lg:p-6 xl:p-7">
          {children}
        </main>
      </div>
    </div>
  )
}

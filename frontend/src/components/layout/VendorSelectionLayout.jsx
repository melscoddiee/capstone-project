import VendorSelectionSidebar from "./VendorSelectionSidebar"

export default function VendorSelectionLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-slate-100">
      <VendorSelectionSidebar />

      <div className="min-w-0 flex-1">
        <main className="min-h-screen p-4 lg:p-6 xl:p-7">
          {children}
        </main>
      </div>
    </div>
  )
}

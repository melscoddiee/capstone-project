export default function PageLoader({ message = "Loading..." }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 px-6">
      <div className="bg-white px-6 py-5 rounded-2xl shadow text-center">
        <p className="text-teal-700 font-semibold">{message}</p>
      </div>
    </div>
  )
}

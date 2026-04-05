import { useNavigate } from "react-router-dom"

export default function LandingPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <div className="w-full max-w-6xl grid md:grid-cols-2 gap-10 items-center p-8 bg-white rounded-2xl shadow-lg">

        {/* LEFT SIDE */}
        <div className="flex flex-col items-center text-center">
          <h1 className="text-2xl md:text-3xl font-semibold text-teal-600 mb-6">
            Smart Logistics <br /> Management System
          </h1>

          <img
            src="/truck.png" // nanti ganti sesuai asset kamu
            alt="truck"
            className="w-80"
          />
        </div>

        {/* RIGHT SIDE */}
        <div className="flex flex-col justify-center">
          <h2 className="text-lg font-semibold text-gray-700">
            Hi, Welcome!
          </h2>

          <p className="text-sm text-gray-500 mb-6">
            Select role to start using Logistic Management System.
          </p>

          <button
            onClick={() => navigate("/login")}
            className="bg-teal-600 text-white py-2 rounded-lg mb-3 hover:bg-teal-700 transition"
          >
            Login
          </button>

          <div className="text-center text-gray-400 mb-3">or</div>

          <button
            onClick={() => navigate("/register")}
            className="border border-teal-600 text-teal-600 py-2 rounded-lg hover:bg-teal-50 transition"
          >
            Register
          </button>
        </div>

      </div>
    </div>
  )
}
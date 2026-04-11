import { useNavigate } from "react-router-dom"
import truckImage from "../../assets/images/truck.jpg"

export default function LandingPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-full max-w-6xl grid md:grid-cols-2 gap-10 items-center">

        {/* LEFT */}
        <div className="flex flex-col items-center text-center">
          <h1 className="text-4xl md:text-5xl font-semibold text-teal-600 mb-6">
            Logistics <br /> Management System
          </h1>

          <img
            src={truckImage}
            alt="truck"
            className="w-90 mt-4"
          />
        </div>

        {/* RIGHT */}
        <div className="flex flex-col justify-center">
          <h2 className="text-xl md:text-3xl font-semibold text-gray-700">
            Hi, Welcome!
          </h2>

          <p className="text-gray-500 mb-6">
            Select role to start using Logistic Management System.
          </p>

          {/* LOGIN */}
          <button
            onClick={() => navigate("/login")}
            className="bg-teal-600 text-white py-2 rounded-lg mb-4 hover:bg-teal-700 transition"
          >
            Login
          </button>

          <div className="text-center text-gray-400 mb-4">or register as</div>

          {/* REGISTER BUTTONS */}
          <button
            onClick={() => navigate("/register/driver")}
            className="border border-teal-600 text-teal-600 py-2 rounded-lg mb-2 hover:bg-teal-50 transition"
          >
            Driver
          </button>

          <button
            onClick={() => navigate("/register/vendor")}
            className="border border-teal-600 text-teal-600 py-2 rounded-lg mb-2 hover:bg-teal-50 transition"
          >
            Vendor
          </button>

          <button
            onClick={() => navigate("/register/procurement")}
            className="border border-teal-600 text-teal-600 py-2 rounded-lg hover:bg-teal-50 transition"
          >
            Procurement Staff
          </button>
        </div>

      </div>
    </div>
  )
}

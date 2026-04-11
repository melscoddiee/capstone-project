import { useNavigate } from "react-router-dom"
import truckImage from "../../assets/images/truck.jpg"
import routeImage from "../../assets/images/route.jpg"

export default function ModuleOptions() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-[#F5F7F8] flex flex-col items-center justify-center px-6">

      {/* TITLE */}
      <h1 className="text-4xl md:text-5xl font-semibold text-teal-700 text-center">
        Logistic Management System
      </h1>

      <p className="text-gray-500 mt-2 mb-12 text-center">
        Select Module to start
      </p>

      {/* CARDS */}
      <div className="grid md:grid-cols-2 gap-10 w-full max-w-5xl">

        {/* ROUTE CARD */}
        <div
          onClick={() => navigate("/admin/dashboard")}
          className="group bg-white rounded-3xl p-8 cursor-pointer shadow-lg 
          transition-all duration-300 hover:scale-105 hover:shadow-l hover:ring-2 hover:ring-teal-500"
        >
          <h2 className="text-center text-teal-700 font-semibold text-lg mb-6">
            ROUTE OPTIMIZATION
          </h2>

          <img
            src={routeImage}
            alt="route"
            className="mx-auto w-72 transition-transform duration-300 group-hover:scale-110"
          />

          {/* Hover label */}
          <p className="text-center text-teal-600 font-medium mt-4 opacity-0 group-hover:opacity-100 transition">
            ✓ Select Module
          </p>
        </div>

        {/* VENDOR CARD */}
        <div
          onClick={() => navigate("/admin/vendor")}
          className="group bg-white rounded-3xl p-8 cursor-pointer shadow-lg 
          transition-all duration-300 hover:scale-105 hover:shadow-l hover:ring-2 hover:ring-teal-500"
        >
          <h2 className="text-center text-teal-700 font-semibold text-lg mb-6">
            VENDOR SELECTION
          </h2>

          <img
            src={truckImage}
            alt="vendor"
            className="mx-auto w-72 transition-transform duration-300 group-hover:scale-110"
          />

          {/* Hover label */}
          <p className="text-center text-teal-600 font-medium mt-4 opacity-0 group-hover:opacity-100 transition">
            ✓ Select Module
          </p>
        </div>

      </div>
    </div>
  )
}
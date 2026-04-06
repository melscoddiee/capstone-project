import { supabase } from "../../lib/supabase"
import { useState } from "react"
import { useNavigate } from "react-router-dom"

export default function Login() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const navigate = useNavigate()

  const handleLogin = async () => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) return alert(error.message)

    alert("Login success 🎉")
    // nanti kita redirect sesuai role
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-white p-10">
      
      {/* CARD */}
      <div className="flex w-full max-w-6xl bg-white rounded-[40px] shadow-lg overflow-hidden border border-gray-200">

        {/* LEFT */}
        <div className="flex-1 flex flex-col items-center justify-center p-10 border-r border-gray-100">
          <h1 className="text-2xl font-bold text-brand-teal text-center mb-6">
            Smart Logistics <br />
            <span className="text-gray-400 text-lg italic">
              Management System
            </span>
          </h1>

          <img
            src="/truck.png"
            alt="illustration"
            className="w-full max-w-[400px]"
          />
        </div>

        {/* RIGHT */}
        <div className="flex-1 flex flex-col justify-center p-16 bg-gray-50">

          <div className="max-w-sm w-full mx-auto">
            
            <h2 className="text-2xl font-bold text-brand-teal mb-2">
              Welcome Admin!
            </h2>

            <p className="text-gray-500 text-sm mb-8">
              Please enter your details to login.
            </p>

            {/* EMAIL */}
            <div className="mb-4">
              <label className="text-sm text-gray-600">
                Username or Email
              </label>
              <input
                type="email"
                placeholder="Enter your email"
                onChange={(e) => setEmail(e.target.value)}
                className="w-full mt-1 p-3 rounded-xl bg-teal-700 text-white placeholder-white outline-none"
              />
            </div>

            {/* PASSWORD */}
            <div className="mb-2">
              <label className="text-sm text-gray-600">
                Password
              </label>
              <input
                type="password"
                placeholder="Enter your password"
                onChange={(e) => setPassword(e.target.value)}
                className="w-full mt-1 p-3 rounded-xl bg-teal-700 text-white placeholder-white outline-none"
              />
            </div>

            <div className="text-right text-sm text-brand-teal mb-6 cursor-pointer">
              Forgot Password?
            </div>

            {/* BUTTON */}
            <button
              onClick={handleLogin}
              className="w-full border border-brand-teal text-brand-teal py-3 rounded-full font-semibold hover:bg-brand-teal hover:text-white transition"
            >
              Login
            </button>

          </div>
        </div>
      </div>
    </div>
  )
}
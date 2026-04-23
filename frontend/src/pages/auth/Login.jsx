import { useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import truckImage from "../../assets/images/truck.jpg"
import { useAuth } from "../../context/AuthContext"
import { getPendingRoute } from "../../utils/authFlow"

const ROLE_COPY = {
  driver: {
    title: "Welcome Driver!",
    subtitle: "Please enter your details to login.",
  },
  vendor: {
    title: "Welcome Vendor!",
    subtitle: "Please enter your details to login.",
  },
  procurement: {
    title: "Welcome Procurement Team!",
    subtitle: "Please enter your details to login.",
  },
  admin: {
    title: "Welcome Admin!",
    subtitle: "Please enter your details to login.",
  },
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { setAuthenticatedUser } = useAuth()

  const roleFromQuery = searchParams.get("role")
  const roleHint = ROLE_COPY[roleFromQuery] ? roleFromQuery : null
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  const [showForgotForm, setShowForgotForm] = useState(false)

  const roleCopy = roleHint
    ? ROLE_COPY[roleHint]
    : {
        title: "Welcome Back!",
        subtitle: "Please enter your details to login.",
      }

  const isTransientAuthLockError = (error) => {
    const message = String(error?.message || error || "")
    return message.includes("Lock was stolen by another request")
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  const resolveEmail = async (value) => {
    const trimmedValue = value.trim()

    if (!trimmedValue) {
      throw new Error("Username atau email wajib diisi")
    }

    if (trimmedValue.includes("@")) {
      return trimmedValue
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("email")
      .eq("username", trimmedValue)
      .single()

    if (error || !data?.email) {
      throw new Error("Username tidak ditemukan")
    }

    return data.email
  }

  const handleLogin = async () => {
    setLoading(true)

    try {
      const email = await resolveEmail(identifier)
      let authResult = null

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (!error) {
          authResult = data
          break
        }

        if (isTransientAuthLockError(error) && attempt < 2) {
          await sleep(250)
          continue
        }

        throw error
      }

      if (!authResult?.user) {
        throw new Error("Login failed. Please try again.")
      }

      // 🔥 ambil profile user
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authResult.user.id)
        .single()

      if (profileError) throw profileError

      const userRole = profile.role || profile.requested_role

      if (roleHint && roleHint !== "admin" && userRole !== roleHint) {
        throw new Error(`Akun ini terdaftar sebagai ${userRole || "role lain"}`)
      }

      if (roleHint === "admin" && profile.role !== "admin") {
        throw new Error("Akun ini bukan admin")
      }

      setAuthenticatedUser(profile)
      navigate(getPendingRoute(profile))
    } catch (err) {
      alert(err.message)
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async () => {
    setForgotLoading(true)

    try {
      const email = await resolveEmail(identifier)

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (error) throw error

      alert("Link reset password sudah dikirim ke email kamu")
      setShowForgotForm(false)
    } catch (err) {
      alert(err.message)
      console.error(err)
    } finally {
      setForgotLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f4fbfc] px-4 py-8 md:px-8">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-teal-100 bg-white shadow-[0_24px_80px_rgba(42,124,136,0.12)]">
        <button
          onClick={() => navigate("/")}
          className="ml-6 mt-6 text-teal-600 hover:underline md:ml-10"
        >
          ← Back
        </button>

        <div className="grid min-h-[700px] md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center px-8 pb-10 pt-4 md:px-14">
            <div className="text-center">
              <h1 className="text-4xl font-semibold leading-tight text-teal-700 md:text-5xl">
                Smart Logistics
                <br />
                Management System
              </h1>
            </div>

            <div className="mt-10 flex justify-center">
              <img
                src={truckImage}
                alt="Logistics Illustration"
                className="w-full max-w-[520px] rounded-3xl object-cover"
              />
            </div>
          </div>

          <div className="flex items-center px-8 pb-12 pt-4 md:px-12">
            <div className="w-full max-w-md">
              <h2 className="text-3xl font-semibold text-teal-700">
                {roleCopy.title}
              </h2>

              <p className="mt-2 text-lg text-teal-600/80">
                {roleCopy.subtitle}
              </p>

              <div className="mt-10 space-y-6">
                <div>
                  <label className="mb-2 block text-lg text-teal-700">
                    Username or Email
                  </label>

                  <Input
                    placeholder="Enter your username or email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="rounded-2xl border-teal-600 bg-teal-600 px-6 py-4 text-base text-white placeholder:text-white/80 focus:ring-teal-300"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-lg text-teal-700">
                    Password
                  </label>

                  <Input
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="rounded-2xl border-teal-600 bg-teal-600 px-6 py-4 text-base text-white placeholder:text-white/80 focus:ring-teal-300"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowForgotForm((prev) => !prev)}
                    className="text-base text-teal-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>

                {showForgotForm && (
                  <div className="rounded-2xl border border-teal-100 bg-teal-50 p-5">
                    <p className="text-sm text-teal-700">
                      Masukkan username atau email kamu, lalu kami kirim link reset password.
                    </p>

                    <div className="mt-4">
                      <Button
                        onClick={handleForgotPassword}
                        loading={forgotLoading}
                        className="rounded-2xl"
                      >
                        Send Reset Link
                      </Button>
                    </div>
                  </div>
                )}

                <Button
                  onClick={handleLogin}
                  loading={loading}
                  className="rounded-2xl border border-teal-600 bg-white !text-teal-700 hover:!bg-teal-50"
                >
                  Login
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

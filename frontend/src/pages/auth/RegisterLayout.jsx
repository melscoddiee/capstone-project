import { useMemo, useState } from "react"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import Select from "../../components/ui/Select"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useNavigate } from "react-router-dom"
import { useRegisterPageSnapshot } from "../../hooks/usePageSnapshot"
import { usePreferences } from "../../hooks/usePreferences"
import { APPROVAL_STATUS } from "../../utils/authFlow"
import {
  sanitizeFullName,
  sanitizePhoneNumber,
  validateEmail,
  validateFullName,
  validatePassword,
  validatePasswordConfirmation,
  validatePhoneNumber,
  validateRequired,
} from "../../utils/authValidation"
import DashboardIcon from "../../components/layout/DashboardIcon"


export default function RegisterLayout({ role }) {
  const navigate = useNavigate()
  const { t } = usePreferences()

  // Vendor mendaftar sebagai calon supplier eksternal, bukan ditempatkan di
  // satu cabang seperti driver — jadi "Operational Site" tidak relevan buat vendor.
  const isVendor = role === "vendor"

  function handleBack() {
    navigate("/", { replace: true })
  }

  const [form, setForm] = useState({
    username: "",
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    site: "",
  })

  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState({ tone: "", message: "" })
  const [touched, setTouched] = useState({})

  const handleChange = (field, value) => {
    const nextValue =
      field === "phone"
        ? sanitizePhoneNumber(value)
        : field === "fullName"
          ? sanitizeFullName(value)
          : value
    setForm((current) => ({ ...current, [field]: nextValue }))
    setTouched((current) => ({ ...current, [field]: true }))
  }

  const markTouched = (field) => {
    setTouched((current) => ({ ...current, [field]: true }))
  }

  const fieldErrors = {
    username: validateRequired(
      form.username,
      t("validation.username_required", "Username is required.")
    ),
    fullName: validateFullName(
      form.fullName,
      t,
      {
        requiredMessage: t(
          "validation.full_name_required",
          "Full name is required."
        ),
      }
    ),
    email: validateEmail(form.email, t),
    phone: validatePhoneNumber(form.phone, t),
    password: validatePassword(form.password, t),
    confirmPassword: validatePasswordConfirmation(form.password, form.confirmPassword, t),
    site: isVendor
      ? ""
      : validateRequired(
          form.site,
          t("validation.site_required", "Please select a site.")
        ),
  }

  // Untuk vendor, field site sengaja dikosongkan jadi jangan ikut disyaratkan terisi.
  const requiredFieldsFilled = Object.entries(form).every(([field, value]) =>
    field === "site" && isVendor ? true : String(value || "").trim()
  )

  const isFormValid =
    Object.values(fieldErrors).every((error) => !error) && requiredFieldsFilled

  const visibleError =
    Object.entries(fieldErrors).find(([field, error]) => error && touched[field])?.[1] || ""
  const roleLabel = useMemo(() => {
    if (role === "procurement") return "procurement staff"
    return String(role || "account").replace(/_/g, " ")
  }, [role])
  const completedFields = useMemo(
    () => Object.values(form).filter((value) => String(value || "").trim()).length,
    [form]
  )
  const registrationSnapshot = useMemo(() => {
    const totalFields = isVendor ? 6 : 7
    const nextRecommendedStep = loading
      ? "Tunggu proses pembuatan akun selesai."
      : isFormValid
        ? "Klik Create Account untuk mengirim pendaftaran, lalu login setelah akun disetujui."
        : isVendor || form.site
          ? "Lengkapi field wajib dan pastikan password memenuhi aturan sebelum membuat akun."
          : "Pilih operational site lebih dulu, lalu lengkapi data akun."

    return {
      pageTitle: `Register ${roleLabel}`,
      visibleActions: [
        "Create Account",
        ...(isVendor ? [] : ["Select Site"]),
        "Back",
      ],
      summaryCards: [
        { label: "Target role", value: roleLabel },
        { label: "Selected site", value: isVendor ? "n/a" : form.site || "not selected" },
        { label: "Completed fields", value: `${completedFields}/${totalFields}` },
        { label: "Form status", value: isFormValid ? "ready" : "incomplete" },
      ],
      pageState: {
        status: loading
          ? "creating_account"
          : isFormValid
            ? "ready_to_submit_registration"
            : "registration_form_incomplete",
      },
      pageData: {
        targetRole: roleLabel,
        selectedSite: form.site || "",
        formError: visibleError || feedback.message || "",
        nextRecommendedStep,
      },
    }
  }, [
    completedFields,
    feedback.message,
    form.site,
    isFormValid,
    isVendor,
    loading,
    roleLabel,
    visibleError,
  ])
  useRegisterPageSnapshot(registrationSnapshot)

  const buildProfilePayload = (userId) => ({
    id: userId,
    username: form.username.trim(),
    full_name: form.fullName.trim(),
    email: form.email.trim(),
    phone: form.phone,
    role: null,
    requested_role: role,
    site: isVendor ? null : form.site,
    status: APPROVAL_STATUS.DRAFT,
  })

  const isMissingProfileError = (error) => error?.code === "PGRST116"

  const isAlreadyRegisteredError = (error) => {
    const message = String(error?.message || error || "").toLowerCase()
    return Number(error?.status || error?.statusCode || 0) === 422 && message.includes("already registered")
  }

  const clearLocalAuthSession = async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" })
    if (error) {
      console.warn("REGISTER LOCAL SIGN OUT WARNING:", error)
    }
  }

  const ensureProfileRow = async (userId) => {
    const { data: existingProfile, error: existingProfileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle()

    if (existingProfileError && !isMissingProfileError(existingProfileError)) {
      throw existingProfileError
    }

    if (existingProfile?.id) {
      return false
    }

    const { error: insertError } = await supabase
      .from("profiles")
      .insert([buildProfilePayload(userId)])

    if (insertError) throw insertError
    return true
  }

  const recoverExistingRegistration = async () => {
    const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
      email: form.email.trim(),
      password: form.password,
    })

    if (loginError || !loginData?.user?.id) {
      throw new Error(
        "This email is already registered. Please log in instead, or use Forgot Password if needed."
      )
    }

    try {
      const createdMissingProfile = await ensureProfileRow(loginData.user.id)
      await clearLocalAuthSession()

      if (!createdMissingProfile) {
        throw new Error(
          "This email is already registered. Please continue from the login page."
        )
      }
    } catch (error) {
      await clearLocalAuthSession()
      throw error
    }
  }

  const handleRegister = async () => {
    if (!isFormValid) {
      setTouched({
        username: true,
        fullName: true,
        email: true,
        phone: true,
        password: true,
        confirmPassword: true,
        site: true,
      })
      setFeedback({
        tone: "error",
        message:
          visibleError ||
          Object.values(fieldErrors).find(Boolean) ||
          t("register.error_incomplete", "Please complete the registration form."),
      })
      return
    }

    setLoading(true)
    setFeedback({ tone: "", message: "" })
    let createdSession = false

    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
      })

      if (error) {
        if (isAlreadyRegisteredError(error)) {
          await recoverExistingRegistration()
          navigate(`/login?role=${role}&notice=register-success`)
          return
        }

        throw error
      }
      if (!data.user) throw new Error("User creation failed")
      createdSession = Boolean(data.session)

      const userId = data.user.id

      await ensureProfileRow(userId)

      if (createdSession) {
        await clearLocalAuthSession()
      }

      navigate(`/login?role=${role}&notice=register-success`)

    } catch (err) {
      if (createdSession) {
        await clearLocalAuthSession()
      }
      setFeedback({
        tone: "error",
        message: err.message || t("register.error_failed", "Registration failed."),
      })
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4 py-8 sm:px-6">
      <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-lg sm:p-8 lg:p-10">

        <button
                        type="button"
                        onClick={handleBack}
                        className="fixed left-4 top-4 z-30 inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-600/10 dark:text-teal-100 dark:hover:bg-white/8 sm:left-6 sm:top-6"
                        aria-label="Back"
                      >
                        <DashboardIcon name="arrowLeft" className="h-4 w-4" />
                        <span>Back</span>
                      </button>

        <h1 className="text-3xl font-semibold text-teal-700">
          {t("register.title", "Create an Account")}
        </h1>

        <p className="text-gray-500 mb-6">
          {t("register.subtitle", "Quick registration to get started")}
        </p>

        <NoticeBanner
          message={feedback.message}
          tone={feedback.tone || "info"}
          onClose={() => setFeedback({ tone: "", message: "" })}
          className="mb-6"
        />

        {/* SITE — hanya untuk role yang penempatannya operasional (mis. driver).
            Vendor mendaftar sebagai supplier eksternal, jadi tidak perlu memilih site. */}
        {!isVendor ? (
          <div className="mt-4">
            <p className="text-gray-500 mb-2">
                    {t("register.site_label", "Operational Site")}
            </p>

            <Select
              value={form.site}
              onChange={(e) => handleChange("site", e.target.value)}
              className={touched.site && fieldErrors.site ? "border-rose-300 focus:border-rose-500 focus:ring-rose-100" : ""}
            >
              <option value="">{t("register.site_placeholder", "Select Site")}</option>
              <option value="ecobali">EcoBali</option>
              <option value="jakarta">Jakarta</option>
              <option value="surabaya">Surabaya</option>
            </Select>
            {touched.site && fieldErrors.site ? (
              <p className="mt-2 text-sm text-rose-600">{fieldErrors.site}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            placeholder={t("common.username", "Username")}
            value={form.username}
            onChange={(e) => handleChange("username", e.target.value)}
            onBlur={() => markTouched("username")}
            autoComplete="username"
            error={touched.username ? fieldErrors.username : ""}
          />
          <Input
            placeholder={t("common.full_name", "Full Name")}
            value={form.fullName}
            onChange={(e) => handleChange("fullName", e.target.value)}
            onBlur={() => markTouched("fullName")}
            autoComplete="name"
            error={touched.fullName ? fieldErrors.fullName : ""}
          />
          <Input
            type="email"
            placeholder={t("common.email", "Email")}
            value={form.email}
            onChange={(e) => handleChange("email", e.target.value)}
            onBlur={() => markTouched("email")}
            autoComplete="email"
            error={touched.email ? fieldErrors.email : ""}
          />
          <Input
            placeholder={t("common.phone_number", "Phone Number")}
            value={form.phone}
            onChange={(e) => handleChange("phone", e.target.value)}
            onBlur={() => markTouched("phone")}
            inputMode="numeric"
            maxLength={15}
            autoComplete="tel"
            error={touched.phone ? fieldErrors.phone : ""}
          />
          <Input
            type="password"
            placeholder={t("common.password", "Password")}
            value={form.password}
            onChange={(e) => handleChange("password", e.target.value)}
            onBlur={() => markTouched("password")}
            autoComplete="new-password"
            canTogglePassword
            toggleLabels={{
              show: t("auth.show_password", "Show password"),
              hide: t("auth.hide_password", "Hide password"),
            }}
            hint={t(
              "validation.password_hint",
              "Use at least 8 characters with uppercase, lowercase, and a number."
            )}
            error={touched.password ? fieldErrors.password : ""}
          />
          <Input
            type="password"
            placeholder={t("common.confirm_password", "Confirm Password")}
            value={form.confirmPassword}
            onChange={(e) => handleChange("confirmPassword", e.target.value)}
            onBlur={() => markTouched("confirmPassword")}
            autoComplete="new-password"
            canTogglePassword
            toggleLabels={{
              show: t("auth.show_password", "Show password"),
              hide: t("auth.hide_password", "Hide password"),
            }}
            error={touched.confirmPassword ? fieldErrors.confirmPassword : ""}
          />
        </div>

        <div className="mt-8">
          {visibleError ? (
            <p className="mb-3 text-sm text-rose-600">
              {t("validation.form_invalid", "Please fix the highlighted fields first.")}
            </p>
          ) : null}

          <Button onClick={handleRegister} loading={loading} disabled={!isFormValid}>
            {t("common.sign_up", "Sign Up")}
          </Button>
        </div>

      </div>
    </div>
  )
}

// import { useState } from "react"
// import { supabase } from "../../lib/supabase"
// import Input from "../../components/ui/Input"
// import Button from "../../components/ui/Button"
// import UploadBox from "../../components/ui/UploadBox"
// import Select from "../../components/ui/Select"
// import { useNavigate } from "react-router-dom"

// export default function RegisterLayout({ role }) {
//   const navigate = useNavigate()

//   const [form, setForm] = useState({
//     username: "",
//     fullName: "",
//     email: "",
//     phone: "",
//     password: "",
//     confirmPassword: "",

//     site: "", 

//     // DRIVER
//     plate: "",
//     vehicleType: "",
//     simFile: null,

//     // VENDOR
//     companyName: "",
//     nib: "",
//     fleetSize: "",
//     capacity: "",
//     licenseFile: null,
//     envFile: null,
//     safetyFile: null,
//   })

//   const handleChange = (field, value) => {
//     setForm({ ...form, [field]: value })
//   }

// const uploadFile = async (file, folder) => {
//   if (!file) return null

//   const filePath = `${folder}/${Date.now()}_${file.name}`

//   const { data, error } = await supabase.storage
//     .from("documents")
//     .upload(filePath, file)

//   if (error) {
//     console.error("UPLOAD ERROR:", error)
//     throw new Error(error.message)
//   }

//   return data.path
// }



//   const [loading, setLoading] = useState(false)
//   const handleRegister = async () => {
//   setLoading(true)

//   try {
//     // ✅ VALIDATION
//     if (!form.email || !form.password) {
//       throw new Error("Email dan password wajib diisi")
//     }

//     if (form.password !== form.confirmPassword) {
//       throw new Error("Password tidak sama!")
//     }

//     if (!form.site) {
//       throw new Error("Please select site")
//     }

//     // ✅ SIGN UP
//     const { data, error } = await supabase.auth.signUp({
//       email: form.email,
//       password: form.password,
//     })

//     if (error) throw error
//     if (!data.user) throw new Error("User creation failed")

//     const userId = data.user.id

//     // ✅ INSERT PROFILE
//     const { error: insertError } = await supabase
//       .from("profiles")
//       .insert([
//         {
//           id: userId,
//           username: form.username,
//           full_name: form.fullName,
//           phone: form.phone,

//           role: role, // 🔥 FIX
//           site: form.site,
//           status: "draft"
//         },
//       ])

//     if (insertError) throw insertError

//     navigate("/login")

//   } catch (err) {
//     alert(err.message)
//   } finally {
//     setLoading(false)
//   }
// }
//   // untuk testing
// //   const handleRegister = async () => {
// //   setLoading(true)

// //   try {
// //     // VALIDATION
// //     if (form.password !== form.confirmPassword) {
// //       throw new Error("Password tidak sama!")
// //     }

// //     if (!form.site) {
// //       throw new Error("Please select site")
// //     }

// //     // SIGN UP
// //     const { data, error } = await supabase.auth.signUp({
// //       email: form.email,
// //       password: form.password,
// //     })

// //     if (error) throw error
// //     if (!data.user) throw new Error("User creation failed")

// //     const userId = data.user.id

// //     console.log("USER:", data.user)

// //     // 🔥 INSERT SIMPLE (INI KUNCI)
// //     const payload = {
// //       id: userId,
// //       username: form.username,
// //       full_name: form.fullName,
// //       phone: form.phone,
// //       role: "pending",
// //       requested_role: role,
// //       site: form.site,
// //     }

// //     console.log("PAYLOAD:", payload)

// //     const { data: inserted, error: insertError } = await supabase
// //       .from("profiles")
// //       .insert([payload])
// //       .select()

// //     console.log("INSERT RESULT:", inserted)
// //     console.log("INSERT ERROR:", insertError)

// //     if (insertError) throw insertError

// //     alert("Register success 🚀")

// //   } catch (err) {
// //     console.error("ERROR:", err)
// //     alert(err.message)
// //   } finally {
// //     setLoading(false)
// //   }
// // }
// //   const handleRegister = async () => {
// //   setLoading(true)

// //   try {
// //     // ================= VALIDATION =================
// //     if (form.password !== form.confirmPassword) {
// //       throw new Error("Password tidak sama!")
// //     }

// //     if (!form.site) {
// //       throw new Error("Please select site")
// //     }

// //     if (role === "procurement" && !form.email.endsWith("@w4c.com")) {
// //       throw new Error("Use company email (@w4c.com)")
// //     }

// //     // ================= SIGN UP =================
// //     const { data, error } = await supabase.auth.signUp({
// //       email: form.email,
// //       password: form.password,
// //     })

// //     if (error) {
// //       console.error("SIGNUP ERROR:", error)
// //       throw new Error(error.message)
// //     }

// //     if (!data.user) {
// //       throw new Error("User creation failed")
// //     }

// //     const userId = data.user.id

// //     console.log("USER CREATED:", userId)

// //     // ================= UPLOAD FILE =================

// //     const [simUrl, licenseUrl, envUrl, safetyUrl] = await Promise.all([
// //   form.simFile ? uploadFile(form.simFile, "sim") : null,
// //   form.licenseFile ? uploadFile(form.licenseFile, "vendor") : null,
// //   form.envFile ? uploadFile(form.envFile, "vendor") : null,
// //   form.safetyFile ? uploadFile(form.safetyFile, "vendor") : null,
// // ])
// //     // let simUrl = null
// //     // let licenseUrl = null
// //     // let envUrl = null
// //     // let safetyUrl = null

// //     // if (form.simFile) simUrl = await uploadFile(form.simFile, "sim")
// //     // if (form.licenseFile) licenseUrl = await uploadFile(form.licenseFile, "vendor")
// //     // if (form.envFile) envUrl = await uploadFile(form.envFile, "vendor")
// //     // if (form.safetyFile) safetyUrl = await uploadFile(form.safetyFile, "vendor")

// //     // console.log("FILES UPLOADED:", {
// //     //   simUrl,
// //     //   licenseUrl,
// //     //   envUrl,
// //     //   safetyUrl,
// //     // })

// //     // ================= INSERT PROFILE =================
// //     const { data: inserted, error: insertError } = await supabase
// //       .from("profiles")
// //       .insert([
// //         {
// //           id: userId,
// //           username: form.username,
// //           full_name: form.fullName,
// //           phone: form.phone,
          

// //           role: "pending",
// //           requested_role: role,
// //           site: form.site,

// //           plate: form.plate,
// //           vehicle_type: form.vehicleType,
// //           sim_url: simUrl,

// //           company_name: form.companyName,
// //           nib: form.nib,
// //           fleet_size: form.fleetSize,
// //           capacity: form.capacity,
// //           license_url: licenseUrl,
// //           env_url: envUrl,
// //           safety_url: safetyUrl,
// //         },
// //       ])
// //       .select()

// //     if (insertError) {
// //       console.error("INSERT ERROR:", insertError)
// //       throw new Error(insertError.message)
// //     }

// //     console.log("PROFILE INSERTED:", inserted)

// //     // ================= SUCCESS =================
// //     alert("Register success 🚀")
// //     navigate("/waiting-approval")

// //   } catch (err) {
// //     console.error("REGISTER ERROR:", err)
// //     alert(err.message)
// //   } finally {
// //     setLoading(false)
// //   }
// // }




//   return (
//     <div className="min-h-screen bg-gray-100 flex items-center justify-center px-6">
//       <div className="w-full max-w-4xl bg-white rounded-2xl p-10 shadow-lg">

//         {/* BACK */}
//         <button onClick={() => navigate("/")} className="text-teal-600 mb-4">
//           ← Back
//         </button>

//         <h1 className="text-3xl font-semibold text-teal-700">
//           Create an Account
//         </h1>

//         <p className="text-gray-500 mb-6">
//           Please fill all the required details to register.
//         </p>

//         {/* 🔥 SITE (ALL ROLE) */}
//         <div className="mt-4">
//           <p className="text-gray-500 mb-2">
//             {role === "vendor" ? "Operational Coverage" : "Operational Site"}
//           </p>

//           <Select onChange={(e) => handleChange("site", e.target.value)}>
//             <option value="">Select Site</option>
//             <option value="ecobali">EcoBali</option>
//             <option value="jakarta">Jakarta</option>
//             <option value="surabaya">Surabaya</option>
//             {role === "vendor" && <option value="all">All Sites</option>}
//           </Select>
//         </div>

//         {/* COMMON */}
//         <div className="mt-6 grid grid-cols-2 gap-4">
//           <Input placeholder="Username" onChange={(e) => handleChange("username", e.target.value)} />
//           <Input placeholder="Full Name" onChange={(e) => handleChange("fullName", e.target.value)} />
//           <Input type="email" placeholder="Email" onChange={(e) => handleChange("email", e.target.value)} />
//           <Input placeholder="Phone Number" onChange={(e) => handleChange("phone", e.target.value)} />
//           <Input type="password" placeholder="Password" onChange={(e) => handleChange("password", e.target.value)} />
//           <Input type="password" placeholder="Confirm Password" onChange={(e) => handleChange("confirmPassword", e.target.value)} />
//         </div>

//         {/* DRIVER */}
//         {role === "driver" && (
//           <div className="mt-6 grid grid-cols-2 gap-4">
//             <Input placeholder="Plate Number" onChange={(e) => handleChange("plate", e.target.value)} />
//             <Input placeholder="Vehicle Type" onChange={(e) => handleChange("vehicleType", e.target.value)} />

//             {/* <div className="col-span-2">
//               <UploadBox label="Upload SIM" onChange={(f) => handleChange("simFile", f)} />
//             </div> */}
//             <div className="col-span-2">
//   <UploadBox
//     label="Upload SIM"
//     file={form.simFile}
//     onChange={(f) => handleChange("simFile", f)}
//   />
// </div>
//           </div>
//         )}

//         {/* VENDOR */}
//         {role === "vendor" && (
//           <>
//             <div className="mt-6 grid grid-cols-2 gap-4">
//               <Input placeholder="Company Name" onChange={(e) => handleChange("companyName", e.target.value)} />
//               <Input placeholder="Business Registration (NIB)" onChange={(e) => handleChange("nib", e.target.value)} />
//               <Input placeholder="Fleet Size" onChange={(e) => handleChange("fleetSize", e.target.value)} />
//               <Input placeholder="Capacity (tons)" onChange={(e) => handleChange("capacity", e.target.value)} />
//             </div>

//             <div className="mt-10">
//               <h2 className="text-xl font-semibold text-teal-700 mb-2">
//                 Compliance Documents
//               </h2>

//               <p className="text-gray-500 mb-6">
//                 Please upload required legal and environmental permits
//               </p>

//               <div className="grid grid-cols-3 gap-6">
//   <UploadBox
//     label="Business License"
//     file={form.licenseFile}
//     onChange={(f) => handleChange("licenseFile", f)}
//   />

//   <UploadBox
//     label="Environmental Permit"
//     file={form.envFile}
//     onChange={(f) => handleChange("envFile", f)}
//   />

//   <UploadBox
//     label="Safety Certification"
//     file={form.safetyFile}
//     onChange={(f) => handleChange("safetyFile", f)}
//   />
// </div>

//             </div>
//           </>
//         )}

//         <div className="mt-8">
//           <Button onClick={handleRegister} loading={loading}>Sign Up</Button>
//         </div>

//       </div>
//     </div>
//   )
// }

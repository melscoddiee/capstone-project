import { useState } from "react"
import { supabase } from "../../lib/supabase"
import Input from "../../components/ui/Input"
import Button from "../../components/ui/Button"
import Select from "../../components/ui/Select"
import NoticeBanner from "../../components/ui/NoticeBanner"
import { useNavigate } from "react-router-dom"
import { usePreferences } from "../../hooks/usePreferences"
import { APPROVAL_STATUS } from "../../utils/authFlow"

export default function RegisterLayout({ role }) {
  const navigate = useNavigate()
  const { t } = usePreferences()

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

  const handleChange = (field, value) => {
    setForm({ ...form, [field]: value })
  }

  const handleRegister = async () => {
    setLoading(true)
    setFeedback({ tone: "", message: "" })

    try {
      // ✅ VALIDATION
      if (!form.email || !form.password) {
        throw new Error("Email dan password wajib diisi")
      }

      if (form.password !== form.confirmPassword) {
        throw new Error("Password tidak sama!")
      }

      if (!form.site) {
        throw new Error("Please select site")
      }

      // ✅ SIGN UP
      const { data, error } = await supabase.auth.signUp({
        email: form.email,
        password: form.password,
      })

      if (error) throw error
      if (!data.user) throw new Error("User creation failed")

      const userId = data.user.id

      // ✅ INSERT PROFILE
      const { error: insertError } = await supabase
        .from("profiles")
        .insert([
          {
            id: userId,
            username: form.username,
            full_name: form.fullName,
            email: form.email,
            phone: form.phone,
            role: null,
            requested_role: role,
            site: form.site,
            status: APPROVAL_STATUS.DRAFT,
          },
        ])

      if (insertError) throw insertError

      navigate(`/login?role=${role}&notice=register-success`)

    } catch (err) {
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

        <button onClick={() => navigate("/")} className="text-teal-600 mb-4">
          ← {t("common.back", "Back")}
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

        {/* SITE */}
        <div className="mt-4">
          <p className="text-gray-500 mb-2">
            {t("register.site_label", "Operational Site")}
          </p>

          <Select onChange={(e) => handleChange("site", e.target.value)}>
            <option value="">{t("register.site_placeholder", "Select Site")}</option>
            <option value="ecobali">EcoBali</option>
            <option value="jakarta">Jakarta</option>
            <option value="surabaya">Surabaya</option>
          </Select>
        </div>

        {/* FORM */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input placeholder={t("common.username", "Username")} onChange={(e) => handleChange("username", e.target.value)} />
          <Input placeholder={t("common.full_name", "Full Name")} onChange={(e) => handleChange("fullName", e.target.value)} />
          <Input type="email" placeholder={t("common.email", "Email")} onChange={(e) => handleChange("email", e.target.value)} />
          <Input placeholder={t("common.phone_number", "Phone Number")} onChange={(e) => handleChange("phone", e.target.value)} />
          <Input type="password" placeholder={t("common.password", "Password")} onChange={(e) => handleChange("password", e.target.value)} />
          <Input type="password" placeholder={t("common.confirm_password", "Confirm Password")} onChange={(e) => handleChange("confirmPassword", e.target.value)} />
        </div>

        <div className="mt-8">
          <Button onClick={handleRegister} loading={loading}>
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

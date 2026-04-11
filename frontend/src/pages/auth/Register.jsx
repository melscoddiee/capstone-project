// import { useState } from "react"
// import { supabase } from "../../lib/supabase"
// import Input from "../../components/ui/Input"
// import Select from "../../components/ui/Select"
// import Button from "../../components/ui/Button"
// import UploadBox from "../../components/ui/UploadBox"
// import { useNavigate } from "react-router-dom"

// export default function Register() {
//   const navigate = useNavigate()

//   const [form, setForm] = useState({
//     role: "",
//     username: "",
//     fullName: "",
//     email: "",
//     phone: "",
//     password: "",
//     confirmPassword: "",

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

//   const uploadFile = async (file, folder) => {
//     const { data, error } = await supabase.storage
//       .from("documents")
//       .upload(`${folder}/${Date.now()}_${file.name}`, file)

//     if (error) throw error
//     return data.path
//   }

//   const handleRegister = async () => {
//     if (form.password !== form.confirmPassword) {
//       return alert("Password tidak sama!")
//     }

//     // 🔥 PROCUREMENT VALIDATION
//     if (form.role === "procurement" && !form.email.endsWith("@w4c.com")) {
//       return alert("Use company email (@w4c.com)")
//     }

//     const { data, error } = await supabase.auth.signUp({
//       email: form.email,
//       password: form.password,
//     })

//     if (error) return alert(error.message)

//     let simUrl = null
//     let licenseUrl = null
//     let envUrl = null
//     let safetyUrl = null

//     // DRIVER
//     if (form.simFile) {
//       simUrl = await uploadFile(form.simFile, "sim")
//     }

//     // VENDOR
//     if (form.licenseFile) {
//       licenseUrl = await uploadFile(form.licenseFile, "vendor")
//     }
//     if (form.envFile) {
//       envUrl = await uploadFile(form.envFile, "vendor")
//     }
//     if (form.safetyFile) {
//       safetyUrl = await uploadFile(form.safetyFile, "vendor")
//     }

//     await supabase.from("profiles").insert([
//       {
//         id: data.user.id,
//         username: form.username,
//         full_name: form.fullName,
//         phone: form.phone,

//         role: "pending",
//         requested_role: form.role,

//         // DRIVER
//         plate: form.plate,
//         vehicle_type: form.vehicleType,
//         sim_url: simUrl,

//         // VENDOR
//         company_name: form.companyName,
//         nib: form.nib,
//         fleet_size: form.fleetSize,
//         capacity: form.capacity,
//         license_url: licenseUrl,
//         env_url: envUrl,
//         safety_url: safetyUrl,
//       },
//     ])

//     alert("Registered! Waiting for admin approval 🚀")
//     navigate("/login")
//   }

//   return (
//     <div className="min-h-screen bg-gray-100 flex items-center justify-center px-6">
//       <div className="w-full max-w-4xl bg-white rounded-2xl p-10 shadow-lg">

//         {/* BACK */}
//         <button
//           onClick={() => navigate("/")}
//           className="text-teal-600 mb-4"
//         >
//           ← Back
//         </button>

//         <h1 className="text-3xl font-semibold text-teal-700">
//           Create an Account
//         </h1>

//         <p className="text-gray-500 mb-6">
//           Please fill all the required details to register.
//         </p>

//         {/* ROLE */}
//         <Select onChange={(e) => handleChange("role", e.target.value)}>
//           <option value="">Select Role</option>
//           <option value="driver">Driver</option>
//           <option value="vendor">Vendor</option>
//           <option value="procurement">Procurement Staff</option>
//         </Select>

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
//         {form.role === "driver" && (
//           <div className="mt-6 grid grid-cols-2 gap-4">
//             <Input placeholder="Plate Number" onChange={(e) => handleChange("plate", e.target.value)} />
//             <Input placeholder="Vehicle Type" onChange={(e) => handleChange("vehicleType", e.target.value)} />

//             <div className="col-span-2">
//               <UploadBox label="Upload SIM" onChange={(file) => handleChange("simFile", file)} />
//             </div>
//           </div>
//         )}

//         {/* VENDOR */}
//         {form.role === "vendor" && (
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

//               <div className="grid md:grid-cols-3 gap-6">
//                 <UploadBox label="Business License" onChange={(f) => handleChange("licenseFile", f)} />
//                 <UploadBox label="Environmental Permit" onChange={(f) => handleChange("envFile", f)} />
//                 <UploadBox label="Safety Certification" onChange={(f) => handleChange("safetyFile", f)} />
//               </div>
//             </div>
//           </>
//         )}

//         <div className="mt-8">
//           <Button onClick={handleRegister}>Sign Up</Button>
//         </div>

//       </div>
//     </div>
//   )
// }
import { createContext, useContext, useEffect, useState } from "react"
import { supabase } from "../lib/supabase"

const AuthContext = createContext()

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getUser()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      getUser()
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const getUser = async () => {
    try {
      const { data } = await supabase.auth.getUser()

      if (data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", data.user.id)
          .single()

        setUser(profile)
      } else {
        setUser(null)
      }

    } catch (err) {
      console.error("GET USER ERROR:", err)
      setUser(null)
    } finally {
      setLoading(false)
    }
  }

  // 🔥 INI YANG PENTING BANGET
  const refreshUser = async () => {
    const { data } = await supabase.auth.getUser()

    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .single()

      setUser(profile)
      return
    }

    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

// import { createContext, useContext, useEffect, useState } from "react"
// import { supabase } from "../lib/supabase"

// const AuthContext = createContext()

// export function AuthProvider({ children }) {
//   const [user, setUser] = useState(null)

//   useEffect(() => {
//     getUser()
//   }, [])

//   const getUser = async () => {
//     const { data } = await supabase.auth.getUser()

//     if (data.user) {
//       const { data: profile } = await supabase
//         .from("profiles")
//         .select("*")
//         .eq("id", data.user.id)
//         .single()

//       setUser(profile)
//     }
//   }

//   return (
//     <AuthContext.Provider value={{ user }}>
//       {children}
//     </AuthContext.Provider>
//   )
// }

// export const useAuth = () => useContext(AuthContext)

import { createContext, useContext, useEffect, useRef, useState } from "react"
import { supabase } from "../lib/supabase"

const AuthContext = createContext()

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const mountedRef = useRef(true)
  const fetchInFlightRef = useRef(null)

  const isTransientAuthLockError = (error) => {
    const message = String(error?.message || error || "")
    return message.includes("Lock was stolen by another request")
  }

  const loadProfile = async (authUser) => {
    if (!authUser) {
      return null
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", authUser.id)
      .single()

    if (error) {
      throw error
    }

    return profile
  }

  const getUser = async () => {
    if (fetchInFlightRef.current) {
      return fetchInFlightRef.current
    }

    const request = (async () => {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (error) {
          throw error
        }

        const profile = await loadProfile(data.session?.user || null)

        if (mountedRef.current) {
          setUser(profile)
        }

        return profile
      } catch (err) {
        if (isTransientAuthLockError(err)) {
          return user
        }

        console.error("GET USER ERROR:", err)
        if (mountedRef.current) {
          setUser(null)
        }
        return null
      } finally {
        if (mountedRef.current) {
          setLoading(false)
        }
        fetchInFlightRef.current = null
      }
    })()

    fetchInFlightRef.current = request
    return request
  }

  const setAuthenticatedUser = (profile) => {
    if (!mountedRef.current) {
      return
    }

    fetchInFlightRef.current = null
    setUser(profile || null)
    setLoading(false)
  }

  useEffect(() => {
    mountedRef.current = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      try {
        const profile = await loadProfile(session?.user || null)
        if (mountedRef.current) {
          setUser(profile)
        }
      } catch (err) {
        if (!isTransientAuthLockError(err)) {
          console.error("AUTH STATE CHANGE ERROR:", err)
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false)
        }
      }
    })

    getUser()

    return () => {
      mountedRef.current = false
      subscription.unsubscribe()
    }
  }, [])

  // 🔥 INI YANG PENTING BANGET
  const refreshUser = async () => {
    await getUser()
  }

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, setAuthenticatedUser }}>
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

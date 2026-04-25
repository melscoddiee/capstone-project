import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "../lib/supabase"
import { setApiAccessToken } from "../lib/api"
import { AuthContext } from "./auth-context"

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const mountedRef = useRef(true)
  const fetchInFlightRef = useRef(null)

  const isTransientAuthLockError = (error) => {
    const message = String(error?.message || error || "")
    return message.includes("Lock was stolen by another request")
  }

  const loadProfile = useCallback(async (authUser) => {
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
  }, [])

  const syncProfileFromSession = useCallback(async (session) => {
    setApiAccessToken(session?.access_token || null)

    const profile = await loadProfile(session?.user || null)

    if (mountedRef.current) {
      setUser(profile)
      setLoading(false)
    }

    return profile
  }, [loadProfile])

  const getUser = useCallback(async () => {
    if (fetchInFlightRef.current) {
      return fetchInFlightRef.current
    }

    const request = (async () => {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (error) {
          throw error
        }

        return await syncProfileFromSession(data.session || null)
      } catch (err) {
        if (isTransientAuthLockError(err)) {
          return user
        }

        console.error("GET USER ERROR:", err)
        if (mountedRef.current) {
          setApiAccessToken(null)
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
  }, [syncProfileFromSession, user])

  const setAuthenticatedUser = useCallback((profile, accessToken) => {
    if (!mountedRef.current) {
      return
    }

    fetchInFlightRef.current = null
    setApiAccessToken(accessToken || null)
    setUser(profile || null)
    setLoading(false)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase warns that async work inside this callback can deadlock the client.
      window.setTimeout(() => {
        if (!mountedRef.current) {
          return
        }

        if (event === "SIGNED_OUT") {
          fetchInFlightRef.current = null
          setApiAccessToken(null)
          setUser(null)
          setLoading(false)
          return
        }

        void syncProfileFromSession(session).catch((err) => {
          if (!isTransientAuthLockError(err)) {
            console.error("AUTH STATE CHANGE ERROR:", err)
          }
          if (mountedRef.current) {
            setLoading(false)
          }
        })
      }, 0)
    })

    getUser()

    return () => {
      mountedRef.current = false
      subscription.unsubscribe()
    }
  }, [getUser, syncProfileFromSession])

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

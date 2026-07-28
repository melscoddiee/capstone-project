import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "../lib/supabase"
import { api, setApiAccessToken } from "../lib/api"
import { AuthContext } from "./auth-context"

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authIssue, setAuthIssue] = useState(null)
  const mountedRef = useRef(true)
  const fetchInFlightRef = useRef(null)
  const userRef = useRef(null)

  const isTransientAuthLockError = (error) => {
    const message = String(error?.message || error || "")
    return message.includes("Lock was stolen by another request")
  }

  const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))

  const isRecoverableSessionError = useCallback((error) => {
    const message = String(error?.message || error || "").toLowerCase()
    const status = Number(error?.status || error?.statusCode || 0)
    const code = String(error?.code || "").toLowerCase()

    if (isTransientAuthLockError(error)) {
      return true
    }

    if (status === 402) {
      return true
    }

    if (status >= 500 && status < 600) {
      return true
    }

    return [
      "failed to fetch",
      "networkerror",
      "network request failed",
      "timed out",
      "timeout",
      "temporarily unavailable",
      "service restriction",
      "exceed_egress_quota",
      "exceeded your free plan quota",
      "over quota",
      "quota",
    ].some((token) => message.includes(token) || code.includes(token))
  }, [])

  const buildRecoverableIssueMessage = useCallback((error) => {
    const message = String(error?.message || error || "").toLowerCase()
    const status = Number(error?.status || error?.statusCode || 0)

    if (
      status === 402
      || message.includes("exceed_egress_quota")
      || message.includes("exceeded your free plan quota")
      || message.includes("service restriction")
      || message.includes("quota")
    ) {
      return "Supabase project is currently under temporary usage restriction. Your session is kept, but profile refresh is paused for now. Please try again in a few minutes."
    }

    return "Connection to the authentication service is unstable right now. Your session is still kept, but the latest profile refresh could not be completed."
  }, [])

  const fetchProfileByField = useCallback(async (field, value) => {
    if (!value) {
      return null
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq(field, value)
      .maybeSingle()

    if (error && error.code !== "PGRST116") {
      throw error
    }

    return data || null
  }, [])

  const loadProfile = useCallback(async (authUser) => {
    if (!authUser) {
      return null
    }

    let profile = await fetchProfileByField("id", authUser.id)

    if (!profile) {
      await sleep(250)
      profile = await fetchProfileByField("id", authUser.id)
    }

    if (!profile && authUser.email) {
      profile = await fetchProfileByField("email", authUser.email)
    }

    if (!profile) {
      const missingProfileError = new Error(
        "Authenticated account profile was not found. Please re-open login or contact admin to resync the account profile."
      )
      missingProfileError.code = "PROFILE_NOT_FOUND"
      throw missingProfileError
    }

    return profile
  }, [fetchProfileByField])

  const loadBackendProfile = useCallback(async () => {
    const response = await api.get("/protected")
    return response.data?.user || null
  }, [])

  const syncProfileFromSession = useCallback(async (session) => {
    setApiAccessToken(session?.access_token || null)

    let profile = null

    if (session?.access_token) {
      try {
        profile = await loadBackendProfile()
      } catch (error) {
        if (Number(error?.status || 0) === 401) {
          throw error
        }
        if (!isRecoverableSessionError(error)) {
          console.warn("BACKEND PROFILE LOOKUP FALLBACK:", error)
        }
      }
    }

    if (!profile) {
      profile = await loadProfile(session?.user || null)
    }

    if (mountedRef.current) {
      userRef.current = profile
      setUser(profile)
      setLoading(false)
      setAuthIssue(null)
    }

    return profile
  }, [isRecoverableSessionError, loadBackendProfile, loadProfile])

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
        if (isRecoverableSessionError(err)) {
          if (mountedRef.current && userRef.current) {
            setAuthIssue({
              tone: "error",
              message: buildRecoverableIssueMessage(err),
            })
          }
          return userRef.current
        }

        console.error("GET USER ERROR:", err)
        if (mountedRef.current) {
          setApiAccessToken(null)
          userRef.current = null
          setUser(null)
          setAuthIssue(null)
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
  }, [buildRecoverableIssueMessage, isRecoverableSessionError, syncProfileFromSession])

  const setAuthenticatedUser = useCallback((profile, accessToken) => {
    if (!mountedRef.current) {
      return
    }

    fetchInFlightRef.current = null
    setApiAccessToken(accessToken || null)
    userRef.current = profile || null
    setUser(profile || null)
    setLoading(false)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => {
        if (!mountedRef.current) {
          return
        }

        if (event === "SIGNED_OUT") {
          fetchInFlightRef.current = null
          setApiAccessToken(null)
          userRef.current = null
          setUser(null)
          setLoading(false)
          setAuthIssue(null)
          return
        }

        void syncProfileFromSession(session).catch((err) => {
          if (isRecoverableSessionError(err)) {
            if (mountedRef.current && userRef.current) {
              setAuthIssue({
                tone: "error",
                message: buildRecoverableIssueMessage(err),
              })
            }
            setLoading(false)
            return
          }

          if (!isTransientAuthLockError(err)) {
            console.error("AUTH STATE CHANGE ERROR:", err)
          }
          if (mountedRef.current) {
            if (Number(err?.status || 0) === 401) {
              fetchInFlightRef.current = null
              setApiAccessToken(null)
              userRef.current = null
              setUser(null)
            }
            setLoading(false)
            setAuthIssue(null)
          }
        })
      }, 0)
    })

    getUser()

    return () => {
      mountedRef.current = false
      subscription.unsubscribe()
    }
  }, [buildRecoverableIssueMessage, getUser, isRecoverableSessionError, syncProfileFromSession])

  const refreshUser = useCallback(async () => {
    await getUser()
  }, [getUser])

  const clearAuthIssue = useCallback(() => {
    setAuthIssue(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authIssue,
        clearAuthIssue,
        refreshUser,
        setAuthenticatedUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export { useAuth } from "../hooks/useAuth"

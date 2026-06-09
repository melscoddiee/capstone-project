# F4 A.2 Code Snippets

Catatan ini disiapkan untuk membantu penulisan `A.2 Authentication and RBAC Implementation`.

Prinsip pemakaian:

- Gunakan snippet ini di **body laporan utama**.
- Jangan tempel full file source code ke laporan utama.
- Semua snippet di bawah diambil dari **kode asli project** dan dipotong hanya pada bagian yang relevan untuk menjelaskan authentication dan RBAC.
- Setelah setiap snippet, tambahkan `Purpose`, `Input`, `Process`, dan `Output` di laporan.

## Code Snippet A.2.1 Login Page Logic

Source:

- `frontend/src/pages/auth/Login.jsx`

Suggested title in report:

- `Code Snippet A.2.1 Frontend Login and Profile Retrieval`

```jsx
const resolveEmail = async (value) => {
  const trimmedValue = value.trim()

  if (!trimmedValue) {
    throw new Error(t("login.error_identifier_required", "Username or email is required."))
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
    throw new Error(t("login.error_username_not_found", "Username was not found."))
  }

  return data.email
}

const handleLogin = async () => {
  if (!canSubmit) {
    setTouched({ identifier: true, password: true })
    return
  }

  setLoading(true)
  setFeedback({ tone: "", message: "" })
  setNoticeDismissed(true)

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
      throw new Error(t("login.error_failed", "Login failed. Please try again."))
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", authResult.user.id)
      .single()

    if (profileError) throw profileError

    const userRole = normalizeRole(profile.role || profile.requested_role)
    const normalizedRoleHint = roleHint === "admin" ? "admin" : normalizeRole(roleHint)

    if (normalizedRoleHint && normalizedRoleHint !== "admin" && userRole !== normalizedRoleHint) {
      throw new Error(
        t("login.error_role_mismatch", "This account is registered as {role}.", {
          role: userRole || t("login.other_role", "another role"),
        })
      )
    }

    if (normalizedRoleHint === "admin" && !["super_admin", "admin_operational"].includes(userRole || "")) {
      throw new Error(t("login.error_not_admin", "This account is not an admin account."))
    }

    setAuthenticatedUser(profile, authResult.session?.access_token)
    navigate(getPendingRoute(profile))
  } catch (err) {
    setFeedback({
      tone: "error",
      message: err.message || t("login.error_failed", "Login failed. Please try again."),
    })
    console.error(err)
  } finally {
    setLoading(false)
  }
}
```

Code Explanation:

- Purpose:
  This code handles the frontend login process, including identifier resolution, Supabase authentication, profile retrieval, and post-login route redirection.
- Input:
  Username or email, password, current role hint from the login page, and authentication data returned by Supabase.
- Process:
  The system first resolves the submitted identifier into an email address when needed. It then authenticates the user through `supabase.auth.signInWithPassword`, retrieves the corresponding profile from the `profiles` table, validates role compatibility, stores the authenticated session, and determines the next route using `getPendingRoute(profile)`.
- Output:
  A successfully authenticated user is redirected either to the correct role workspace or to an onboarding or waiting-approval page.

Why this snippet is enough:

- Menunjukkan login via Supabase Auth.
- Menunjukkan username-to-email resolution.
- Menunjukkan profile lookup dari `profiles`.
- Menunjukkan role validation dan redirect setelah login.

## Code Snippet A.2.2 Auth Session Provider

Source:

- `frontend/src/context/AuthContext.jsx`

Suggested title in report:

- `Code Snippet A.2.2 Auth Session Synchronization`

```jsx
const syncProfileFromSession = useCallback(async (session) => {
  setApiAccessToken(session?.access_token || null)

  const profile = await loadProfile(session?.user || null)

  if (mountedRef.current) {
    userRef.current = profile
    setUser(profile)
    setLoading(false)
    setAuthIssue(null)
  }

  return profile
}, [loadProfile])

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
```

Code Explanation:

- Purpose:
  This code synchronizes the authentication session with the frontend application state.
- Input:
  Supabase session object, access token, and the corresponding application profile.
- Process:
  The system saves the access token for API communication, loads the related profile, and updates the authentication context state so that protected routes can recognize the logged-in user correctly.
- Output:
  The frontend maintains a valid authenticated session together with the loaded profile record.

Why this snippet is enough:

- Menunjukkan bagaimana access token disimpan untuk API call.
- Menunjukkan bagaimana profile dimasukkan ke auth context.
- Menunjukkan hubungan antara session auth dan application profile.

## Code Snippet A.2.2A Supabase Frontend Client

Source:

- `frontend/src/lib/supabase.js`

Suggested title in report:

- `Code Snippet A.2.2A Supabase Frontend Client Initialization`

```jsx
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL?.trim(),
  import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
)
```

Code Explanation:

- Purpose:
  This code initializes the frontend connection to Supabase Authentication and related Supabase services.
- Input:
  Environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Process:
  The frontend creates a reusable Supabase client instance using the configured project URL and anonymous public key. This client is then imported by authentication, profile, and other frontend service modules.
- Output:
  A ready-to-use Supabase client object is available for frontend authentication and data access operations.

Why this snippet is enough:

- Menunjukkan titik awal koneksi frontend ke Supabase.
- Menunjukkan bahwa frontend auth memakai configured client, bukan hardcoded connection.
- Menjadi dasar untuk login, session, dan profile retrieval di snippet berikutnya.

## Code Snippet A.2.3 Protected Route Guard

Source:

- `frontend/src/routes/ProtectedRoute.jsx`

Suggested title in report:

- `Code Snippet A.2.3 Frontend Protected Route Enforcement`

```jsx
if (loading) {
  return <PageLoader message={t("loader.checking_access", "Checking access...")} />
}

if (!user) {
  return <Navigate to="/login" />
}

const assignedRole = getAssignedRole(user)

if (
  requireApproved &&
  !["super_admin", "admin_operational"].includes(assignedRole || "") &&
  user.status !== APPROVAL_STATUS.APPROVED
) {
  return <Navigate to={getPendingRoute(user)} />
}

const acceptedRoles = allowedRoles || (allowedRole ? [allowedRole] : [])

if (acceptedRoles.length > 0 && !acceptedRoles.includes(assignedRole)) {
  return <Navigate to={getApprovedRoute(user)} />
}

return children
```

Code Explanation:

- Purpose: This code enforces frontend route protection based on authentication state, approval state, and assigned role.
- Input: Current user profile, loading state, approval requirement, and allowed role configuration for the target route.
- Process: The component first checks whether the session is still loading, then verifies whether the user is logged in, whether approval is required, and whether the assigned role matches the accepted role list for the route.
- Output: Authorized users can access the requested page, while unauthorized or unapproved users are redirected to login, waiting approval, onboarding, or their approved workspace.

Why this snippet is enough:

- Menunjukkan loading guard.
- Menunjukkan unauthenticated redirect ke login.
- Menunjukkan approval-state gate.
- Menunjukkan role mismatch redirect ke approved route.

## Code Snippet A.2.4 Role and Redirect Utilities

Source:

- `frontend/src/utils/authFlow.js`

Suggested title in report:

- `Code Snippet A.2.4 Role-Based Route Resolution`

```jsx
export function getApprovedRoute(profile) {
  if (!profile) return "/login"

  const role = getAssignedRole(profile)

  if (role === "super_admin") return "/admin"
  if (role === "admin_operational") return "/admin/dashboard"
  if (role === "driver") return "/driver/dashboard"
  if (role === "vendor") return "/vendor/dashboard"
  if (role === "procurement_staff") return "/procurement/dashboard"

  return "/login"
}

export function getPendingRoute(profile) {
  if (!profile) return "/login"

  const assignedRole = getAssignedRole(profile)

  if (assignedRole === "super_admin" || assignedRole === "admin_operational") {
    return getApprovedRoute(profile)
  }

  if (getEffectiveRole(profile) === "vendor" && profile.status !== APPROVAL_STATUS.APPROVED) {
    return "/waiting-approval"
  }

  if (profile.status === APPROVAL_STATUS.DRAFT) return "/onboarding"
  if (profile.status === APPROVAL_STATUS.SUBMITTED) return "/waiting-approval"
  if (profile.status === APPROVAL_STATUS.APPROVED) return getApprovedRoute(profile)

  return "/waiting-approval"
}
```

Code Explanation:

- Purpose: This code determines the correct redirect route based on the user role and approval state.
- Input: User profile containing assigned role, requested role, and approval status.
- Process: The system maps each approved role to its workspace route and then checks whether the user is still in draft, submitted, or approved state before deciding the final route.
- Output: A route string is returned so the system can redirect the user consistently after login or during protected navigation.

Why this snippet is enough:

- Menunjukkan mapping role ke route final.
- Menunjukkan pending access logic.
- Menunjukkan bahwa approval-state control menjadi bagian dari redirect logic.

## Code Snippet A.2.5 Backend Token Validation and Profile Loading

Source:

- `backend/app/api/auth.py`

Suggested title in report:

- `Code Snippet A.2.5 Backend Token Validation and Profile Loading`

```python
def _get_auth_user(token: str):
    local_claims = _verify_token_locally(token)
    if local_claims:
        user_id = local_claims.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        _cache_auth_user(token, local_claims, user_id)
        return {"id": user_id, "claims": local_claims}

    claims_response = _execute_with_retry(
        lambda: supabase_admin.auth.get_claims(token),
        attempts=4,
        base_delay_seconds=0.45,
    )

    claims = _extract_claims(claims_response)
    user_id = claims.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    _cache_auth_user(token, claims, user_id)
    return {"id": user_id, "claims": claims}

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = credentials.credentials
    auth_user = _get_auth_user(token)
    user_id = auth_user.get("id")

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    profile = _execute_with_retry(
        lambda: (
            supabase_admin.table("profiles")
            .select("*")
            .eq("id", user_id)
            .single()
            .execute()
        )
    )

    if not profile.data:
        raise HTTPException(status_code=401, detail="User profile not found")

    _cache_profile(user_id, profile.data)
    return profile.data
```

Code Explanation:

- Purpose: This code validates bearer tokens and retrieves the authenticated user profile for protected backend requests.
- Input: Bearer token from the authorization header.
- Process: The backend first attempts local JWT validation. If local validation does not provide the required user context, the system retrieves authentication claims from Supabase. After the user identity is resolved, the backend queries the `profiles` table and loads the corresponding application profile.
- Output: A validated user profile is returned and used as the authorization context for protected backend modules.

Why this snippet is enough:

- Menunjukkan token dibaca dari bearer header.
- Menunjukkan local validation dan Supabase claim lookup.
- Menunjukkan profile retrieval dari `profiles`.
- Menunjukkan bahwa backend authorization berbasis application profile.

## Code Snippet A.2.6 Backend Role Guard Examples

Source:

- `backend/app/api/route.py`
- `backend/app/api/driver.py`
- `backend/app/api/procurement.py`
- `backend/app/api/vendors.py`

Suggested title in report:

- `Code Snippet A.2.6 Backend Role-Based Access Protection`

```python
# backend/app/api/route.py
def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.get("/optimization/status")
def optimization_status(user=Depends(operations_only)):
    return {"data": get_optimization_status()}
```

```python
# backend/app/api/driver.py
def driver_only(user=Depends(get_current_user)):
    if user.get("role") != "driver":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.get("/me/dashboard")
def get_dashboard(service_date: str | None = None, user=Depends(driver_only)):
    return {"data": get_driver_dashboard(user["id"], service_date=service_date)}
```

```python
# backend/app/api/procurement.py
def procurement_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "procurement_staff", "super_admin"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.get("/vendors")
def get_vendor_accounts(user=Depends(procurement_only)):
    return {"data": list_procurement_vendors()}
```

```python
# backend/app/api/vendors.py
def vendor_only(user=Depends(get_current_user)):
    if not has_effective_role(user, "vendor"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user

@router.get("/me", response_model=VendorProfileResponse)
def get_my_vendor_profile_route(
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return get_vendor_profile_by_user_id(db, current_user["id"])
```

Code Explanation:

- Purpose:
  This code demonstrates backend role-based access control across multiple protected modules.
- Input:
  Authenticated user profile returned by `get_current_user`.
- Process:
  Each backend module defines its own guard function to check whether the authenticated user belongs to the allowed role group. After the role is validated, the protected endpoint is allowed to continue processing the request.
- Output:
  Authorized users can access their corresponding backend module, while unauthorized users receive a `403 Forbidden` response.

Why this snippet is enough:

- Menunjukkan bahwa setiap modul punya guard role sendiri.
- Menunjukkan RBAC backend lintas admin, driver, procurement, dan vendor.
- Menunjukkan penggunaan `get_current_user` sebagai auth dependency utama.

## Recommendation for A.2 Body

Kalau mau tetap padat, gunakan hanya **4 atau 5** snippet berikut di body utama:

1. `Code Snippet A.2.1 Login Page Logic`
2. `Code Snippet A.2.2A Supabase Frontend Client`
3. `Code Snippet A.2.3 Protected Route Guard`
4. `Code Snippet A.2.4 Role and Redirect Utilities`
5. `Code Snippet A.2.5 Backend Token Validation and Profile Loading`
6. `Code Snippet A.2.6 Backend Role Guard Examples`

`AuthContext.jsx` bisa tetap ditaruh di evidence table saja kalau halaman laporan mulai terlalu panjang.

## Suggested Note for the Report

You may add this sentence in the report:

> Due to report-length limitations, only representative code snippets are presented in this section. These snippets were selected to demonstrate the main authentication and authorization logic, while the complete source code remains available in the project repository and supporting appendix.

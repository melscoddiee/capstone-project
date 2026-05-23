# Auth, Onboarding, And Approval

Use this file when the user asks about registration, login, pending access, approval status, onboarding routes, or why an account cannot enter its main workspace yet.

## Registration Flow

- Public users register before entering protected modules.
- The registration flow creates a Supabase auth user and a `profiles` row.
- New registrations store:
  - `role` as `null`
  - `requested_role` as the chosen role
  - `site` as the selected business site
  - `status` as `draft`
- Current site options in the UI are:
  - `ecobali`
  - `jakarta`
  - `surabaya`

Important explanation:

- A newly registered non-admin account does not go straight to its final dashboard.
- It first enters a pending workspace flow until the profile is complete and the account is approved.

## Login Behavior

- Login accepts either username or email.
- If the user enters a username, the app resolves it to the profile email first.
- After login, the app redirects using pending-access logic, not only role-based logic.

Suggested answer:

> Setelah login, sistem akan mengecek role, status approval, dan jalur pending-access. Jadi user belum tentu langsung masuk dashboard final jika profil belum lengkap atau approval belum selesai.

## Role Normalization

The app normalizes some role aliases:

- `admin` becomes `super_admin`
- `procurement` becomes `procurement_staff`

This matters for chatbot answers:

- If a user says "procurement", the actual internal role may be `procurement_staff`.
- If a user says "admin", the final assigned role may be `super_admin` or `admin_operational`.

## Approval Statuses

Known approval statuses:

- `draft`
- `submitted`
- `send_back`
- `on_hold`
- `approved`
- `rejected`

Meaning:

- `draft`: profile/onboarding is still incomplete and editable.
- `submitted`: user has submitted onboarding data and is waiting for review.
- `send_back`: admin returned the account for revision.
- `on_hold`: review is paused temporarily.
- `approved`: workspace access is unlocked.
- `rejected`: request was rejected and needs review before continuing.

## Approved Destination Routes

When a user is already approved, the app redirects by assigned role:

- `super_admin` -> `/admin`
- `admin_operational` -> `/admin/dashboard`
- `driver` -> `/driver/dashboard`
- `vendor` -> `/vendor/dashboard`
- `procurement_staff` -> `/procurement/dashboard`

## Pending Routes

When a user is not ready for the main workspace yet, the app redirects to pending routes:

- admins (`super_admin` and `admin_operational`) bypass pending flow and go straight to approved routes
- vendor with non-approved status -> `/vendor/setup`
- status `draft` -> `/onboarding`
- status `submitted` -> `/waiting-approval`
- status `approved` -> approved dashboard route
- other unresolved statuses -> `/waiting-approval`

Suggested answer:

> Kalau akun non-admin masih `draft`, user diarahkan ke `/onboarding`. Kalau sudah `submitted`, user diarahkan ke `/waiting-approval` sampai review selesai.

## Pending Workspace Navigation

The pending workspace is intentionally small.

Main pending pages:

- `/waiting-approval`
- `/onboarding`

This means:

- users in pending flow do not get the full final sidebar yet
- they complete profile and track approval from a dedicated pending workspace

## Waiting Approval Timeline

The waiting-approval dashboard shows a staged onboarding timeline:

1. Account ready
2. Complete profile
3. Upload documents
4. Submit
5. Admin review or scope check
6. Completed

Chatbot guidance:

- Do not describe waiting approval as a blank holding page.
- It is a guided progress screen with next-step cards and review messaging.

## Review Notices

The pending flow can show specific notices for:

- `send_back`
- `on_hold`
- `rejected`

Meaning:

- `send_back`: user should revise data and resubmit
- `on_hold`: review is paused and admin may provide context
- `rejected`: request was denied and the admin note should be checked carefully

## EcoBali Scope Limitation

Route operations are currently limited to the EcoBali pilot scope.

Important rules:

- `ecobali`, `all`, or empty site can access the EcoBali route module
- other assigned sites can be blocked from route optimization, monitoring, and route reporting
- the system may show a scope gate rather than the route module itself

Suggested answer:

> Beberapa akun bisa login tetapi tetap diblok dari modul route jika site-nya bukan scope EcoBali. Ini bukan error login, melainkan pembatasan implementasi current pilot.

## Chatbot Answering Rules For Approval Questions

- Distinguish login success from workspace approval.
- Do not say every user goes directly to the final dashboard.
- Mention pending workspace routes when status is not approved.
- Mention `send_back`, `on_hold`, and `rejected` as real review states.
- Explain that route-module access can also depend on site scope, not just role.

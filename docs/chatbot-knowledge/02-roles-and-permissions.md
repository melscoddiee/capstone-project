# Roles And Permissions

The app uses protected routes and role checks. Users must be authenticated, and non-admin users may need approval before entering role pages.

## Admin

Admin is the main operations role.

Admin can access:

- `/admin/dashboard`
- `/admin/pickup`
- `/admin/route`
- `/admin/route/:routeId`
- `/admin/monitoring`
- `/admin/history`
- `/admin/report-issue`
- `/admin/driver`
- `/admin/vehicle`
- `/admin/pickup-nodes`
- `/admin/pickup-schedules`
- `/admin/depots`
- `/admin/account/admin`
- `/admin/account/driver`
- `/admin/account/vendor`
- `/admin/account/procurement`
- `/admin/account/:role/:id`
- `/admin/vendor`
- `/admin/vendor/account/vendor`
- `/admin/vendor/account/procurement`
- `/admin/vendor/account/:role/:id`

Admin capabilities:

- Manage accounts.
- Approve users.
- Manage depots, vehicles, drivers, pickup nodes, pickup schedules.
- Generate and validate pickup jobs.
- Send pickup jobs to optimization.
- Create optimization runs.
- Generate clusters.
- Run route optimization.
- Adjust clusters.
- View route detail.
- Assign driver.
- Monitor routes.
- Review route history.
- Review issue summary.

Indonesian: Admin mengatur data operasional, rute, driver assignment, monitoring, histori, dan issue.

## Driver

Driver is the field execution role.

Driver can access:

- `/driver/dashboard`
- `/driver/route`
- `/driver/history`
- `/driver/notifications`
- `/driver/profile`
- `/onboarding` for profile completion when needed.

Driver capabilities:

- View assigned active route for selected service date.
- Search service date.
- Start Route.
- Navigate to next stop with Google Maps.
- Confirm Pickup for the current next stop.
- Send Cannot Take Route before execution when unable to take the assignment.
- Send Emergency Stop when route is already in progress and the driver cannot continue.
- View route history grouped by service date.
- View notifications based on route/dashboard data.
- View profile details and logout.

Driver limitations:

- Driver cannot create routes.
- Driver cannot assign routes.
- Driver cannot manage resources.
- Driver does not use live GPS in the current map demo.

Indonesian: Driver hanya menjalankan rute yang ditugaskan. Progres peta bergerak setelah Confirm Pickup, bukan tracking GPS live.

## Vendor

Status: **In development**.

Vendor can access:

- `/vendor/dashboard`

What exists:

- Vendor dashboard page.
- Account snapshot using available user fields.
- Static-style metrics and next steps.
- Menu labels for Vendor Profile, Document Upload, Evaluation Results, Analytics, Notifications.

Incomplete / not production-ready:

- Real document upload workflow.
- Real vendor profile editing.
- Real analytics.
- Real notifications.
- Real evaluation result API.

Indonesian: Modul vendor masih pengembangan. Jangan jelaskan upload dokumen atau evaluation results sebagai fitur selesai.

## Procurement Staff

Status: **In development**.

Procurement can access:

- `/procurement/dashboard`
- `/procurement/vendors`
- `/procurement/evaluation-criteria`
- `/procurement/evaluations`
- `/procurement/recommendations`
- `/procurement/history`
- `/procurement/profile`

Backend access:

- Procurement/admin can list vendor accounts via procurement API.
- Procurement/admin can access route operations endpoints under `/route` and pickup endpoints under `/pickup`.

What exists:

- Procurement dashboard.
- Vendor registry UI.
- Evaluation criteria UI.
- Vendor evaluation UI.
- Vendor recommendations UI.
- Vendor performance history UI.
- Procurement profile page.

Important caveat:

- Many procurement pages use `procurementMockData`, so they are prototype/mock-data based.
- AHP, Random Forest, and XGBoost content is represented in the UI, but production scoring/model execution is not complete in the current codebase.

Indonesian: Modul procurement masih In development dan banyak memakai data mock/prototype. Jangan klaim vendor scoring sudah production-ready.

## Approval And Access Notes

- Public users can access landing, login, reset password, and registration pages.
- Protected pages require a logged-in user.
- Non-admin users may be redirected to waiting approval if not approved.
- Users accessing the wrong role page are redirected to their approved route.

# Route Monitoring, History, And Issues

Keywords: route monitoring, route history, issue summary, service date, active route, old route, rejected route, interrupted route, emergency stop, cannot take route.

## Admin Route Monitoring

Admin/procurement operations can monitor routes by service date.

Monitoring data includes:

- Selected service date.
- Available service dates.
- Summary:
  - total routes
  - in progress routes
  - pending driver confirmation routes
  - completed routes
  - active issues
- Route list:
  - route code
  - service date
  - run code
  - cluster
  - area
  - vehicle
  - driver
  - route status
  - distance
  - estimated duration
  - total stops
  - completed stops
  - remaining stops
  - progress ratio
  - next stop
  - navigation URL
  - latest location if available
  - issue count and latest issue details

Admin monitoring UI listens to Supabase realtime changes for `driver_locations` and `routes`.

Important distinction:

- Admin monitoring may display latest driver location if data exists.
- Driver UI demo does not send periodic GPS updates.

## Route History

Route history exists for admin/procurement and driver contexts.

Admin/procurement history:

- Uses route history API.
- Shows optimization runs and route execution history by service date.

Driver history:

- Included in driver dashboard response.
- Grouped by `service_date`.
- Includes route status, completed stops, total stops, distance, issue count, started at, finished at.

## Active Route vs Old Route History

Driver Route page:

- Shows only the current active route for the selected service date.
- Does not show old routes as active even if older route status is still pending/in_progress.

Driver History page:

- Shows completed routes.
- Shows interrupted routes.
- Shows rejected routes.
- Shows cancelled routes.
- Shows older in-progress routes.

Indonesian: Kalau rute lama tidak muncul di Route, itu normal. Cek History dan pilih service date yang benar.

## Issue Summary

Admin/procurement can view route issues by service date.

Issue summary includes:

- Total issues.
- High severity issues.
- Emergency stops.
- Route rejections.
- Issue list with route/vehicle/driver context where available.

Issue table is backed by the `issues` database table.

## Route Rejection

Route rejection happens when driver cannot take route before execution.

Driver action label:

- Cannot Take Route.

Backend behavior:

- Marks confirmation as rejected.
- Updates route/confirmation state.
- Creates issue type related to route rejection.
- Route appears with warning/report badge in history/issue summary.

## Emergency Stop / Route Interruption

Emergency stop happens when driver is already in progress and cannot continue.

Driver action label:

- Emergency Stop.

Backend behavior:

- Interrupts route.
- Updates route execution status.
- Creates issue type related to driver emergency stop.
- Route appears in issue summary and history with warning/report badge.

## Service Date In Monitoring And History

Service date is the operational date for route data.

Use service date to answer:

- "Rute tanggal X mana?"
- "Kenapa route hari ini kosong?"
- "Mau lihat history lama."
- "Monitoring untuk tanggal tertentu."

If user is confused:

- Ask them to check selected service date.
- Explain that old routes are history, not active route.

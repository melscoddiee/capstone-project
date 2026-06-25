# Driver Workflows

This file explains current driver-facing features.

Keywords: driver route, driver dashboard, selected service date, confirm pickup, emergency stop, cannot take route, route history, route monitoring, manual progress.

## Driver Pages

Driver pages:

- Dashboard.
- Route.
- History.
- Notifications.
- Profile.

The driver UI is mobile-friendly. On mobile, the driver layout uses bottom navigation instead of a desktop sidebar.

Route mapping:

- `/driver/dashboard` opens Driver Dashboard.
- `/driver/route` opens the route execution panel.
- `/driver/history` opens route history.
- `/driver/notifications` opens generated driver notifications.
- `/driver/profile` opens driver profile.

Implementation note: these routes use the same driver dashboard component with different active panels. The chatbot should still answer by page intent: dashboard, route, history, notifications, or profile.

Desktop layout:

- Uses a role sidebar.
- Shows broader route cards, map, summary, and timeline together where screen space allows.

Mobile layout:

- Uses a sticky header and bottom navigation.
- Bottom nav order is History, Route, Dashboard, Notifications, Profile.
- Content is task-first: route execution actions and next stop are easier to reach.

Do not imply desktop and mobile have different backend workflows. They share the same driver route data; the layout and visible priority differ.

## Selected Service Date

The driver workspace uses a selected service date to load active route and history context.

Current behavior:

- Driver can search service date instead of scrolling through a long list.
- The Route page only shows the current active route for the selected/today service date.
- Older routes appear in History.

Indonesian: Kalau driver mencari rute lama, gunakan History dan pilih service date yang sesuai.

## Dashboard

Driver Dashboard shows:

- Time-based greeting.
- Route status.
- Route progress percentage.
- Next stop summary.
- Assigned vehicle, cluster, and distance summary if an active route exists.
- Quick action to open route detail.
- Emergency/cannot-take-route action depending on status.

Empty state:

- If no route is assigned, the dashboard tells the driver no route is assigned yet.

Common interpretation:

- If the user is on Dashboard and asks "kenapa kosong", answer around assigned route, selected service date, approved/active driver, and route status.
- If the route is old, guide the user to History.
- If route is assigned but not started, guide the user to Start Route or open Route page.

## Route Page

Route page priority order:

1. Current/next stop.
2. Map with route geometry and manual progress segment.
3. Navigate, Confirm Pickup, and Emergency/Reject actions.
4. Progress summary.
5. Stop timeline/list.

Route page shows:

- Route code.
- Route status.
- Assigned vehicle.
- Cluster.
- Total distance.
- Total stops.
- Completed stops.
- Remaining stops.
- Progress bar.
- Stop order and status.

Common Route page states:

- No assigned route: route is not assigned for the selected/today service date.
- Pending/confirmed route: driver can start route or use cannot take route before execution.
- In progress route: driver can confirm pickup, navigate to next stop, or use emergency stop if needed.
- Completed route: route should be reviewed in History, not as an active route.

When the user asks "kenapa tombol Confirm Pickup tidak ada", check whether there is a next pending stop and whether route is already completed/cancelled/rejected.

## Start Route

The Start Route action starts the assigned route.

Backend behavior:

- Sets route status to `in_progress`.
- Creates/updates driver confirmation.
- Creates/updates route execution with `started_at`.

Driver guidance:

- Use Start Route before executing if the route is not already in progress.
- If Confirm Pickup is used while route is still pending/confirmed, backend can start the route automatically before completing the stop.

## Navigate

Navigate opens Google Maps to the next stop coordinate.

It uses a Google Maps destination URL based on latitude and longitude.

## Confirm Pickup

Confirm Pickup is the main event for manual route progress.

When driver confirms pickup:

1. Frontend calls complete stop API.
2. Backend marks the current route stop as completed.
3. Backend writes stop execution data.
4. Backend checks if all stops are completed.
5. Route status becomes `completed` if there are no pending stops; otherwise it remains `in_progress`.
6. Frontend refreshes dashboard route data.
7. Map moves the visual driver position to the completed stop.
8. Map highlights the segment from the completed stop to the next pending stop.

Important: This is manual/event-based progress.

Indonesian: Posisi driver di map berubah setelah Confirm Pickup, bukan karena GPS live.

## Cannot Take Route

Cannot Take Route is for a route that is assigned but not already in progress/completed.

Use cases:

- Driver suddenly cannot take the route.
- Driver has urgent schedule conflict.
- Vehicle/availability issue before route execution.

Backend behavior:

- Rejects the route assignment.
- Writes driver confirmation as rejected.
- Creates an issue such as driver rejected route.
- Route can be reviewed/reassigned by operations.

## Emergency Stop

Emergency Stop is for an in-progress route.

Use cases:

- Accident.
- Vehicle problem.
- Medical emergency.
- Other urgent issue that prevents continuing.

Backend behavior:

- Interrupts route execution.
- Marks route as interrupted.
- Creates an issue such as driver emergency stop.
- Remaining route can be reviewed by operations.

## Manual/Event-Based Driver Map Progress

Current driver demo does not use periodic GPS.

Behavior:

- Before pickup is completed: marker starts at depot/start point or first route geometry point.
- After Confirm Pickup: marker moves to the completed stop.
- Highlighted route segment points toward next pending stop.
- No `navigator.geolocation` is used for the driver map demo.
- No periodic `pushDriverLocation` interval is used by the driver UI.

Backend note:

- The location endpoint exists: `POST /driver/me/routes/{route_id}/location`.
- It can store `latitude`, `longitude`, `heading`, `speed_kph`, and `source`.
- Current driver UI demo does not call this endpoint periodically.

## History

Driver History shows routes grouped by service date.

History includes:

- Completed routes.
- Interrupted routes.
- Rejected routes.
- Cancelled routes.
- Older in-progress routes.
- Route code.
- Service date.
- Status.
- Completed stops / total stops.
- Distance.
- Issue count.
- Started at.
- Finished at.
- Warning/report badge if there is an issue or abnormal route status.

## Notifications

Driver Notifications are generated from dashboard data:

- Active route message.
- Next stop message.
- History summary message if completed routes exist.

Driver notifications are not described as a separate push notification engine. They are generated from the route/dashboard data currently visible to the driver workspace.

## Profile

Driver Profile shows:

- Initials avatar placeholder.
- Driver name.
- Driver code.
- Email and phone if available.
- Assigned vehicle when active route exists.
- Depot/site if available.
- Operational status.
- Logout button.

Not implemented:

- Photo upload is not implemented yet. There is only placeholder space for future profile photo upload.

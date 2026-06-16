# F4 A.5 Section Draft

Catatan ini disiapkan untuk membantu penulisan `A.5 Driver Route Execution Implementation`.

Fokus utama A.5:

- driver dashboard and assigned-route review,
- route start confirmation,
- stop completion with proof photo and issue note,
- route rejection and route interruption,
- driver location update,
- dan linkage to route monitoring and execution history.

## Suggested Section Title

`A.5 Driver Route Execution Implementation`

## Suggested Figure

`Figure A.5 Driver Route Execution Flow`

## Draft Section Content

The Driver Route Execution Module is implemented as the field-execution layer that follows route generation and dispatch preparation. After an operational administrator assigns an optimized route to a driver, the driver accesses the assigned task through the driver workspace, reviews the route summary, and starts execution from the dashboard interface. This module transforms route output into an executable operational workflow by connecting route assignment, stop confirmation, issue reporting, and route-progress updates into one structured digital process.

The implementation is designed to capture actual execution events rather than only planned route data. Drivers can start a route, reject an assignment before execution begins, interrupt an ongoing route when an emergency occurs, complete each stop with actual bag count, issue notes, and proof photos, and send updated location records during execution. These actions update the route status, stop status, route-execution records, issue logs, and monitoring outputs used by the admin side. Therefore, the Driver Route Execution Module functions not only as a driver-facing workspace, but also as the execution-tracking layer that links optimized routes to real operational progress in the field.

## Driver Route Execution Flow

1. `Driver opens the driver dashboard`  
   After authentication and approval, the driver enters the driver workspace and lands on the dashboard page. This page displays the currently assigned route, route status, stop progress, and route history context for the selected service date.

2. `Driver reviews the assigned route`  
   Before starting the route, the driver reviews the assignment summary, including route code, number of stops, service date, first stop, and route metrics shown in the dashboard task sheet.

3. `Driver starts the assigned route`  
   When the driver accepts the assignment, the system marks the route as started, records confirmation, and changes the route execution state into active progress.

4. `Driver navigates and follows the stop sequence`  
   During execution, the driver uses the route map and stop timeline to follow the optimized stop order and identify the next destination.

5. `Driver completes each stop with execution evidence`  
   At every pickup point, the driver submits stop completion data such as actual bag count, pickup condition, issue note, and proof photo. The system then updates the stop status and route progress.

6. `Driver reports rejection or interruption when needed`  
   If the driver cannot take the assignment before starting or cannot continue during execution, the driver submits a route rejection or emergency interruption request together with a reason and supporting photo evidence.

7. `The system updates monitoring and execution history`  
   Each confirmed action updates the route execution records, issue tracking records, and driver dashboard payload so that the admin monitoring module can observe real route progress.

## Implementation Evidence

| Evidence | File / Component | Purpose |
|---|---|---|
| Driver dashboard page | `frontend/src/pages/driver/DriverDasboard.jsx` | Displays assigned route, route status, route timeline, route actions, and stop-completion workflow |
| Route execution map | `frontend/src/components/maps/RouteExecutionMap.jsx` | Displays route geometry, active stop sequence, and current execution context on the map |
| Driver API router | `backend/app/api/driver.py` | Exposes protected endpoints for driver dashboard, route start, route rejection, route interruption, stop completion, and location update |
| Driver route execution service | `backend/app/services/route_service.py` | Implements route start, stop completion, route rejection, route interruption, and execution-state updates |
| Driver profile service | `backend/app/services/driver_service.py` | Supports driver profile update logic used in the driver workspace |
| Driver API client | `frontend/src/lib/driverApi.js` | Connects driver frontend actions to backend execution endpoints |
| Evidence upload helper | `frontend/src/lib/storage.js` | Uploads stop-completion or issue-report photo evidence before backend submission |

## Suggested Screenshot Placement

Gunakan `3-4` screenshot di `A.5`.

Recommended screenshots:

1. `Driver dashboard with assigned route`
   Caption suggestion:
   `Figure A.5.1 Driver dashboard showing assigned route summary and route execution readiness`

2. `Driver route timeline and map`
   Caption suggestion:
   `Figure A.5.2 Driver route execution page showing route map and stop sequence`

3. `Stop completion form or proof-photo state`
   Caption suggestion:
   `Figure A.5.3 Stop completion interface used to submit pickup quantity, issue note, and proof photo`

4. `Issue or interruption submission state`
   Caption suggestion:
   `Figure A.5.4 Driver issue-report interface used to reject or interrupt a route with evidence`

## Bridge to A.6

Kalimat transisi yang aman:

> While the Driver Route Execution Module handles field-level route fulfillment, the system also includes a vendor-facing module for qualification and document verification. This vendor-facing implementation is described in Section A.6.

## Scope Reminder

Hal yang sebaiknya tidak terlalu dalam di A.5:

- admin-side route optimization logic,
- resource master-data preparation,
- vendor qualification or procurement review,
- database schema explanation in detail.

Semua itu dibahas di section lain.

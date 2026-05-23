# In-App Help Chatbot Compact Knowledge Base

This is the compact combined summary for the in-app help chatbot. For n8n RAG ingestion, prefer the structured files in `docs/chatbot-knowledge/*.md`.

Use Indonesian when the user asks in Indonesian. Do not invent features. Mark unfinished features as **In development**.

## System Summary

The app is a role-based waste pickup operations platform. It supports admin operations, pickup job preparation, route optimization, driver route execution, route monitoring, route history, and issue review.

Architecture:

- Frontend: React/Vite with protected routes and role pages.
- Backend: FastAPI APIs for admin, resources, pickup, route optimization, monitoring/history/issues, and driver route execution.
- Database: Supabase/Postgres with tables for depots, vehicles, drivers, pickup nodes, pickup schedules, pickup jobs, optimization runs, clusters, routes, route stops, route executions, stop executions, issues, and driver locations.
- OSRM: optional road-network routing for travel matrices and route geometry.
- n8n chatbot: frontend widget posts to `VITE_CHATBOT_WEBHOOK_URL`.
- Recommended low-cost chatbot stack: n8n self-hosted, Ollama, and Supabase pgvector.

Chatbot limitation:

- The chatbot answers from knowledge base/RAG context.
- It cannot access live database data unless a future backend/n8n database tool is added.
- A future production-ready response should ideally include `reply`, `sources`, and `confidence`.

## Roles

### Admin

Admin can manage:

- Accounts and approval.
- Depots, vehicles, drivers, pickup nodes, pickup schedules.
- Pickup jobs.
- Route optimization.
- Route detail and assign driver.
- Route monitoring.
- Route history.
- Issue summary.

### Driver

Driver can access:

- Dashboard.
- Route.
- History.
- Notifications.
- Profile.

Driver can start route, navigate to next stop, confirm pickup, reject route before execution with Cannot Take Route, send Emergency Stop during in-progress route, review history by service date, search service date, and logout.

Important: Driver map progress is manual/event-based after Confirm Pickup, not live GPS.

### Vendor

Status: **In development**.

Current vendor page is a dashboard with static-style account snapshot and metric cards. Real document upload, vendor profile editing, analytics, notifications, and evaluation results are not complete workflows.

### Procurement Staff

Status: **In development**.

Procurement pages exist for dashboard, vendor registry, evaluation criteria, evaluations, recommendations, history, and profile. Several pages use `procurementMockData`; AHP, Random Forest, and XGBoost views are prototype/mock-data based, not production-ready scoring.

## Admin Workflow

Pickup data flow:

1. Generate pickup jobs for a service date.
2. Validate pickup batch.
3. Send pickup jobs to optimization.
4. Create/load optimization run.
5. Generate clusters.
6. Run route optimization.
7. Open route detail.
8. Assign driver.
9. Monitor execution.

Resource checks before optimization:

- Depot exists and has valid coordinates.
- Vehicles exist and are usable.
- Pickup nodes have valid coordinates.
- Pickup schedules are active.
- Drivers are active/approved when assignment is needed.

## Driver Workflow

Driver Route page priority:

1. Current/next stop.
2. Map with OSRM/manual route segment.
3. Navigate, Confirm Pickup, Emergency Stop/Cannot Take Route.
4. Progress summary.
5. Stop timeline.

Confirm Pickup behavior:

- Completes the current stop.
- Refreshes route data.
- Moves visual driver marker to the completed stop.
- Highlights segment to the next pending stop.
- Completes route when no pending stops remain.

Backend location endpoint:

- `POST /driver/me/routes/{route_id}/location` exists.
- Current driver UI demo does not call it periodically and does not use browser GPS.

## OSRM And Fallback

OSRM is used when configured:

- OSRM Table API builds distance/duration matrices for optimization.
- OSRM Route API builds route geometry points for maps.

Route geometry source:

- `osrm`: road-network geometry from OSRM.
- `mock_straight_line`: fallback geometry.

Fallback occurs when OSRM is disabled, missing, unreachable, times out, returns invalid data, or coordinates are invalid. Fallback uses haversine/straight-line calculations.

OSRM needs prepared local map data to calculate road routes.

## Monitoring, History, Issues

Admin monitoring by service date shows route status, driver, vehicle, progress, next stop, issue count, and latest location if available.

Driver History is grouped by service date and includes completed, interrupted, rejected, cancelled, and older in-progress routes.

Issue Summary includes emergency stops, route rejections, high severity issues, and issue details.

Active route vs history:

- Driver Route shows only active route for selected service date.
- Old routes appear in History.

## Troubleshooting Summary

Driver does not see route:

- Check assignment, service date, driver approval/status, and whether route is old/history.

OSRM route is straight line:

- Check OSRM config/server/map data/coordinates. The app may be using `mock_straight_line` fallback.

Confirm Pickup fails:

- Check active route, next pending stop, route assignment, stale data, and API/network errors.

Emergency Stop disabled:

- Emergency Stop is for in-progress routes. Cannot Take Route is for pre-execution routes.

Route optimization empty:

- Check pickup jobs, validation, send to optimization, depot, vehicle, pickup nodes, coordinates, and cluster generation.

Chatbot cannot answer live data:

- Current chatbot is knowledge/RAG based, not connected to live DB tools.

n8n webhook failed:

- Check `VITE_CHATBOT_WEBHOOK_URL`, n8n running status, webhook path, workflow activation, CORS/network, and frontend restart after env changes.

## FAQ Short Answers

Apa itu service date?

- Tanggal operasional untuk pickup jobs, route, monitoring, dan history.

Apakah driver map pakai GPS?

- Tidak untuk demo saat ini. Progress map bergerak setelah Confirm Pickup.

Apa itu Confirm Pickup?

- Action driver untuk menandai stop selesai dan memajukan visual route progress.

Apa beda Cannot Take Route dan Emergency Stop?

- Cannot Take Route sebelum route berjalan. Emergency Stop saat route sudah in progress.

Apa itu OSRM?

- Routing engine untuk menghitung jarak, durasi, dan geometry berdasarkan jaringan jalan.

Vendor/procurement sudah selesai?

- Belum. Keduanya masih **In development** untuk beberapa workflow penting.

Response style for chatbot:

- Be concise.
- Use user language.
- Mention role limitations.
- Do not claim unfinished features.
- Point users to service date, assignment, and status checks for route problems.
- Prefer answers grounded in the structured docs under `docs/chatbot-knowledge`.

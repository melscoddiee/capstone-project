# System Overview

## What The App Does

This application supports waste pickup operations for Waste4Change-style workflows. It helps operational teams prepare pickup jobs, optimize pickup routes, assign drivers, monitor route execution, and review route history/issues.

Indonesian: Aplikasi ini membantu tim operasional mengelola data pickup, membuat rute, assign driver, memantau progres rute, dan melihat histori atau kendala rute.

## Current Core Features

- Authentication and role-based pages.
- Admin dashboard and operations workspace.
- Account approval and account management.
- Pickup job management by service date.
- Depot, vehicle, driver, pickup node, and pickup schedule management.
- Route optimization with clustering and generated routes.
- Route detail page with route geometry and driver assignment.
- Driver workspace with dashboard, route, history, notifications, profile, and logout.
- Manual/event-based driver route progress after Confirm Pickup.
- Route monitoring, route history, and issue summary.
- Vendor dashboard: **In development**.
- Procurement staff screens: **In development**, with mock/prototype data in several pages.
- Floating in-app chatbot UI connected to an n8n webhook through `VITE_CHATBOT_WEBHOOK_URL`.

## High-Level Architecture

### Frontend

The frontend is a Vite/React app. It uses React Router for pages and protected role routes.

Important frontend areas:

- `frontend/src/routes/AppRoutes.jsx`: defines public routes, protected admin/driver/vendor/procurement routes, and mounts the floating chatbot.
- `frontend/src/pages/admin/*`: admin workflows.
- `frontend/src/pages/driver/DriverDasboard.jsx`: driver workspace pages/tabs.
- `frontend/src/components/maps/*`: map visualization for routes and clusters.
- `frontend/src/components/chatbot/FloatingChatbot.jsx`: floating chatbot UI.
- `frontend/src/lib/*Api.js`: API client functions.

### Backend

The backend is a FastAPI service. It exposes role-protected APIs for auth, admin, pickup jobs, resources, route optimization, route monitoring/history/issues, and driver route execution.

Important backend API modules:

- `backend/app/api/admin.py`: admin account management.
- `backend/app/api/resources.py`: depots, vehicles, drivers, pickup nodes, pickup schedules.
- `backend/app/api/pickup.py`: pickup job batch generation, validation, reset, and queue to optimization.
- `backend/app/api/route.py`: optimization run, cluster generation, route optimization, route detail, assign driver, monitoring, history, issues.
- `backend/app/api/driver.py`: driver dashboard, start route, reject route, interrupt route, complete stop, location endpoint.

### Supabase / Database

The app uses Supabase/Postgres through service clients. Database migrations define operational tables such as:

- `depots`
- `vehicles`
- `drivers`
- `pickup_nodes`
- `pickup_node_schedules`
- `pickup_jobs`
- `optimization_runs`
- `optimization_run_jobs`
- `clusters`
- `cluster_jobs`
- `routes`
- `route_stops`
- `driver_confirmations`
- `route_executions`
- `stop_executions`
- `issues`
- `driver_locations`

Supabase realtime is enabled for `driver_locations`, and the admin monitoring UI can listen for changes.

### OSRM

OSRM is used when configured to provide road-network-aware travel matrices and route geometry. If OSRM is disabled or unavailable, the app falls back to haversine/straight-line calculations.

Keywords: OSRM, route geometry, route optimization, `osrm`, `mock_straight_line`, haversine, fallback.

### n8n Chatbot

The in-app chatbot is a frontend widget that sends messages to an n8n webhook.

Local development can run n8n through the repository Docker Compose setup on port `5678`.

Expected webhook env:

```text
VITE_CHATBOT_WEBHOOK_URL=http://localhost:5678/webhook/chatbot-help
```

Expected request body from frontend:

```json
{
  "message": "user question",
  "role": "admin | driver | vendor | procurement",
  "pathname": "/current/path",
  "language": "id | en"
}
```

Expected n8n response:

```json
{
  "reply": "answer text"
}
```

The frontend also supports plain text, `{ "text": "..." }`, and `{ "output": "..." }`.

Recommended future response shape:

```json
{
  "reply": "answer text",
  "sources": [
    {
      "file": "03-admin-workflows.md",
      "section": "Route Detail And Assign Driver"
    }
  ],
  "confidence": "high"
}
```

Recommended local architecture:

- n8n self-hosted by Docker Compose.
- Ollama for local model and embeddings.
- Supabase pgvector for persistent retrieval.

## Current Chatbot Limitation

The chatbot is knowledge-based help. It can answer from these markdown docs after ingestion into a vector store.

Important limitation:

- The chatbot cannot access live database data unless a future backend API tool, Supabase tool, SQL tool, or n8n database connector is added.
- It cannot know the current route count, current assigned driver, or actual latest issue unless that data is included in the prompt/tool context.

Indonesian: Chatbot saat ini membantu berdasarkan knowledge base, bukan query database live. Kalau user bertanya data real-time, jawab bahwa chatbot belum punya akses live database.

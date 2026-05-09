# Chatbot Knowledge Index

Use these files as the source corpus for an n8n RAG chatbot. The content documents only features currently present in the codebase. If a module is incomplete, it is marked **In development**.

## Files

### 01-system-overview.md

Contains: product purpose, high-level architecture, frontend/backend/Supabase/OSRM/n8n overview, and chatbot limitations.

Suggested keywords: system overview, architecture, frontend, backend, Supabase, OSRM, n8n chatbot, RAG, vector store, live database, knowledge base.

### 02-roles-and-permissions.md

Contains: user roles, permissions, route access, protected pages, and incomplete vendor/procurement notes.

Suggested keywords: admin, driver, vendor, procurement staff, role, permission, approval, protected route, access, login.

### 03-admin-workflows.md

Contains: admin workflows for pickup data, resources, route optimization, route detail, assign driver, account management.

Suggested keywords: admin workflow, pickup jobs, generate batch, validate batch, resource management, depots, vehicles, drivers, pickup nodes, pickup schedules, route detail, assign driver.

### 04-driver-workflows.md

Contains: driver dashboard, route, history, notifications, profile, start route, navigate, confirm pickup, cannot take route, emergency stop, service date.

Suggested keywords: driver route, driver dashboard, confirm pickup, navigate, emergency stop, cannot take route, service date, driver history, notifications, profile, logout.

### 05-route-optimization-osrm.md

Contains: route optimization, OSRM explanation, OSRM Table API, OSRM Route API, route geometry source, fallback behavior.

Suggested keywords: OSRM, route optimization, route geometry, route_geometry_source, osrm, mock_straight_line, haversine, clusters, route path, local map data.

### 06-route-monitoring-history-issues.md

Contains: route monitoring, route history, issue summary, route rejection, emergency stop, active route vs old route behavior.

Suggested keywords: route monitoring, route history, issue summary, active route, old route, rejected route, interrupted route, emergency stop, service date.

### 07-vendor-procurement-status.md

Contains: vendor portal status and procurement module status, with mock/prototype caveats.

Suggested keywords: vendor, procurement, vendor dashboard, vendor registry, AHP, Random Forest, XGBoost, recommendations, mock data, In development.

### 08-troubleshooting.md

Contains: practical troubleshooting entries for route visibility, OSRM fallback, confirm pickup, emergency actions, webhook issues, model quota issues.

Suggested keywords: troubleshooting, driver no route, straight line route, confirm pickup failed, emergency stop disabled, service date confusion, webhook failed, model quota.

### 09-faq.md

Contains: Indonesian FAQ with concise answers for admin, driver, OSRM, route optimization, monitoring, history, vendor/procurement, and chatbot limits.

Suggested keywords: FAQ, pertanyaan, admin, driver, OSRM, route optimization, monitoring, history, chatbot, vendor, procurement.

### 10-n8n-rag-setup-guide.md

Contains: n8n RAG setup guide, ingest workflow, chat workflow, chunking settings, vector store options, webhook body and response shape.

Suggested keywords: n8n, RAG, vector store, embeddings, Simple Vector Store, Supabase pgvector, Qdrant, Pinecone, webhook, chunk size, overlap.

## Global Answering Rules

- Answer in Indonesian if the user asks in Indonesian.
- Do not invent unfinished features.
- Mention **In development** for incomplete vendor and procurement features.
- Explain that driver map progress is manual/event-based after Confirm Pickup, not live GPS.
- Explain that the backend location endpoint exists, but the current driver UI demo does not send periodic GPS updates.
- Explain OSRM fallback to straight-line/haversine when OSRM is unavailable.
- Explain that the chatbot cannot access live database data unless a future backend or n8n database tool is added.

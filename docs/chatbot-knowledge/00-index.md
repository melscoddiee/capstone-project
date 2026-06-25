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

### 11-chatbot-production-readiness.md

Contains: recommended production-ready chatbot architecture, response shape, metadata strategy, fallback rules, security guidance, logging, ingestion habits, and versioning rules.

Suggested keywords: production ready chatbot, sources, confidence, metadata retrieval, logging, observability, webhook security, workflow versioning, low cost architecture.

### 12-auth-onboarding-approval.md

Contains: registration behavior, username-or-email login, approval statuses, pending routes, waiting approval flow, approved dashboard routing, vendor setup route, and EcoBali scope notes.

Suggested keywords: onboarding, waiting approval, pending workspace, draft, submitted, send back, on hold, approved, rejected, vendor setup, login username, requested role, approved route.

### 13-driver-onboarding-and-review.md

Contains: required driver profile fields, required driver documents, upload limits, supported file formats, vehicle/fuel options, editability rules, admin review actions, and driver scope blocking.

Suggested keywords: driver onboarding, complete profile, driver documents, KTP, SIM, STNK, profile photo, vehicle photo, upload size, pending profile, send back, rejected, hold, driver approval.

### 14-vendor-procurement-workflows.md

Contains: real vendor/procurement workflows grounded in the current codebase, including vendor register/login, company profile, document requirements, review readiness, evaluation summary visibility, procurement vendor registry, evaluation support, and recommendation limitations.

Suggested keywords: vendor workflow, vendor documents, vendor approval, vendor evaluation, vendor summary, procurement workflow, vendor registry, recommended vendor, under review, decision support.

### 15-page-context-routing.md

Contains: mapping of frontend pathname context to likely chatbot workflow intent, including admin route detail, pickup data, route optimization, monitoring, history, driver workspace, vendor workspace, and procurement workspace.

Suggested keywords: page context, pathname, route detail, admin route, admin pickup, monitoring, history, driver page, vendor page, procurement page, chatbot routing.

### 16-waiting-state-guidance.md

Contains: detailed explanations for waiting jobs, waiting approval, pending onboarding, why review can take time, what users should check before escalating, and how to distinguish blocked states from incomplete requirements.

Suggested keywords: waiting jobs, waiting approval, kenapa menunggu, pending onboarding, submitted, review timeline, blocked, send back, on hold, rejected, next step.

### 17-auth-vendor-procurement-guidance.md

Contains: practical page guidance for login, registration, vendor documents, vendor review readiness, procurement vendor detail review, recommendation caveats, and safe explanations for prototype versus live production behavior.

Suggested keywords: login, register, vendor documents, procurement review, recommendation, approval readiness, onboarding, decision support, prototype, in development.

### 18-customer-workflows.md

Contains: customer dashboard, customer service registration, payment preparation, pickup readiness timeline, customer profile behavior, and mobile versus desktop customer flow.

Suggested keywords: customer portal, service registration, customer payment, pickup status, customer profile, customer dashboard, next pickup, pending payment, schedule visible, mobile customer.

### 19-expected-answers.md

Contains: expected answer benchmark for admin, driver, customer, vendor, procurement, and chatbot capability questions. Use it to evaluate whether RAG answers are complete, grounded, and non-hallucinated after re-ingest.

Suggested keywords: expected answer, chatbot evaluation, RAG benchmark, answer quality, hallucination guard, eval scorecard, must include, must not say.

### 20-vendor-selection-procurement-staff.md

Contains: procurement staff daily workflow, vendor review queue, vendor detail approval readiness, vendor KPI evaluation, vendor selection, recommendation, ranking, shortlist decision support, and page snapshot guidance.

Suggested keywords: vendor selection, procurement staff, qualified candidates, preferred vendors, selection score, onboarding risk, recommendation, shortlist, decision support, vendor review, ready for evaluation.

## Global Answering Rules

- Answer in Indonesian if the user asks in Indonesian.
- Do not invent unfinished features.
- Mention **In development** for incomplete vendor and procurement features.
- Explain that driver map progress is manual/event-based after Confirm Pickup, not live GPS.
- Explain that the backend location endpoint exists, but the current driver UI demo does not send periodic GPS updates.
- Explain OSRM fallback to straight-line/haversine when OSRM is unavailable.
- Explain that the chatbot cannot access live database data unless a future backend or n8n database tool is added.
- Explain that new non-admin accounts can enter pending workspace routes before they reach final dashboards.
- Mention driver onboarding requirements concretely when users ask why approval is delayed.
- Distinguish approval status problems from site-scope restrictions.
- Prefer answers grounded in role, pathname, workflow docs, troubleshooting docs, and metadata-aware retrieval.
- For vendor and procurement questions, distinguish clearly between what is already implemented, what is only visible as UI/prototype, and what is still **In development**.
- For customer questions, distinguish service registration/payment/subscription readiness from operational pickup job generation.
- Use expected answers as an evaluation benchmark, not as a substitute for checking the more detailed workflow docs.
- For vendor selection, explain ranking and recommendation as decision-support workflows; never present them as automatic vendor selection.

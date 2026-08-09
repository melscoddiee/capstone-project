# Smart W4C Integrated Logistic System

An integrated web-based logistics information system for managing service registration, pickup operations, route optimization, driver monitoring, vendor evaluation, and user assistance through a contextual chatbot.

This repository is distributed as a **source-code package**. Credentials, operational data, datasets, notebooks, evaluation outputs, trained models, personal documents, virtual environments, and build artifacts are intentionally excluded from Git.

## Key Features

- Authentication and role-based access for customers, drivers, vendors, procurement staff, operational administrators, and super administrators.
- Customer service registration, pickup-point management, scheduling, status tracking, and completion evidence.
- Route optimization and monitoring with travel-matrix and OSRM geometry support.
- Vehicle, driver, depot, container, and operational-resource management.
- Driving-licence verification, document OCR, competency-test scheduling, and driver-to-vehicle eligibility validation.
- Vendor registration, qualification, evaluation, recommendation, and performance monitoring.
- An n8n-based chatbot with retrieval-augmented generation over the application knowledge base.
- Optional Mayar payment integration configured through environment variables.
- Responsive interfaces, Indonesian and English localization, and a configurable low-egress mode.

## Technology Stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS, Axios, Leaflet, Tesseract.js |
| Backend | FastAPI, SQLAlchemy, Pydantic, Python 3.11+ |
| Database and authentication | PostgreSQL and Supabase |
| Routing | OSRM with mock/Haversine fallback |
| Chatbot | n8n, Groq, Ollama, and a Markdown knowledge base |
| Machine learning | scikit-learn, XGBoost, pandas, and joblib |
| Deployment | Docker, Docker Compose, and Nginx |

## Architecture Overview

```mermaid
flowchart LR
    U[Users] --> F[React frontend]
    F --> API[FastAPI backend]
    F --> BOT[n8n chatbot]
    API --> DB[(Supabase/PostgreSQL)]
    API --> OSRM[OSRM routing engine]
    API --> PAY[Mayar payment API]
    W[Optimization worker] --> DB
    BOT --> KB[Chatbot knowledge base]
    BOT --> LLM[Groq and Ollama]
```

## Repository Structure

```text
logistic-system/
├── backend/
│   ├── app/                 # APIs, schemas, services, workers, and ML code
│   ├── db/migrations/       # Sequential database migrations
│   ├── scripts/             # Administration and artifact-generation scripts
│   └── tests/               # Unit and business-rule tests
├── frontend/
│   ├── public/              # Static assets
│   └── src/                 # Components, pages, hooks, API clients, and styles
├── docs/chatbot-knowledge/  # Chatbot retrieval sources
├── n8n/workflows/           # Importable chatbot workflows
├── docker-compose.yml       # Development stack
└── docker-compose.prod.yml  # Production stack
```

## Prerequisites

To run the complete stack, prepare:

- Docker Desktop and Docker Compose; or Node.js 20+, Python 3.11+, and `uv` for a manual installation.
- A Supabase project with PostgreSQL, Auth, and Storage.
- Environment credentials based on `.env.example`.
- A prepared OSRM dataset when OSRM routing is enabled.
- A Groq API key and Ollama when the RAG chatbot is enabled.

## Quick Start with Docker

### 1. Obtain the source code

```bash
git clone https://github.com/melscoddiee/capstone-project.git
cd capstone-project
```

The source can also be downloaded as [GitHub main.zip](https://github.com/melscoddiee/capstone-project/archive/refs/heads/main.zip).

### 2. Configure the backend environment

```bash
cp .env.example .env.docker
```

Replace every placeholder in `.env.docker`, particularly:

```dotenv
DATABASE_URL=postgresql://...
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_JWT_SECRET=...
SUPABASE_JWT_ISSUER=https://your-project-ref.supabase.co/auth/v1
SUPABASE_JWT_AUDIENCE=authenticated
```

Never commit `.env.docker` or real credentials to the repository.

### 3. Configure the frontend environment

Create `frontend/.env.local`:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_API_BASE_URL=/api
VITE_CHATBOT_WEBHOOK_URL=/n8n/webhook/chatbot-help
VITE_CUSTOMER_SUPPORT_URL=https://wa.me/6280000000000
VITE_SUPABASE_VENDOR_DOCUMENT_BUCKET=documents
```

Only variables prefixed with `VITE_` should be exposed to the frontend. Never place the Supabase service-role key in a frontend environment file.

### 4. Apply database migrations

Run the SQL files in `backend/db/migrations/` sequentially, starting with the lowest number, using the Supabase SQL Editor or the migration runner used by the deployment environment.

The latest migrations include driving-licence verification and driver competency management:

```text
035_add_driver_competency_verification.sql
036_clarify_sim_manual_verification.sql
037_add_competency_contact_phone.sql
```

### 5. Start the core application

For local operation without an OSRM dataset, use the following settings in `.env.docker`:

```dotenv
ROUTE_GEOMETRY_MODE=mock
ROUTE_TRAVEL_MATRIX_MODE=haversine
```

Then start the services:

```bash
docker compose up --build frontend backend optimization-worker
```

The primary services are available at:

- Frontend: <http://localhost:5173>
- Backend API: <http://localhost:8000>
- API documentation: <http://localhost:8000/docs>
- Liveness endpoint: <http://localhost:8000/health/live>
- Readiness endpoint: <http://localhost:8000/health/ready>

Stop the services with:

```bash
docker compose down
```

## Manual Setup

### Backend

Ensure the database and Supabase environment variables are available in the shell, then run:

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` requests to the backend and `/n8n` requests to the chatbot service according to `frontend/vite.config.js`.

## OSRM Routing

Map extracts and prepared OSRM files are not stored in the repository. To enable OSRM:

1. Place the map extract at `osrm-data/bali-latest.osm.pbf`.
2. Run preprocessing:

```bash
docker compose --profile routing-setup run --rm osrm-extract
docker compose --profile routing-setup run --rm osrm-contract
```

3. Update the environment:

```dotenv
ROUTE_GEOMETRY_MODE=osrm
ROUTE_TRAVEL_MATRIX_MODE=osrm
OSRM_BASE_URL=http://osrm:5000
```

4. Start OSRM with the application stack:

```bash
docker compose up --build frontend backend optimization-worker osrm
```

## Chatbot

The repository-safe knowledge base is stored in:

```text
docs/chatbot-knowledge/
```

The n8n workflow definitions are stored in:

```text
n8n/workflows/
```

To run the chatbot:

1. Configure `GROQ_API_KEY`, `OLLAMA_BASE_URL`, and the chatbot model in `.env.docker`.
2. Start n8n:

```bash
docker compose up -d n8n
```

3. Open <http://localhost:5678>, then import the required ingest and chat workflows.
4. Run ingestion again whenever the knowledge base changes.

Additional guidance is available in `docs/chatbot-knowledge/10-n8n-rag-setup-guide.md`.

## Machine-Learning Models

The repository contains training and inference code, but it does not contain datasets or trained-model binaries. Vendor features that require a model must use locally generated artifacts in:

```text
backend/app/ml/model/
backend/app/ml/selection_model/
```

Example training commands with your own datasets:

```bash
cd backend
uv run python -m app.ml.train_model \
  --feature-table /path/to/vendor_feature_table.csv \
  --outcomes /path/to/vendor_outcomes.csv

uv run python -m app.ml.train_selection_model \
  --dataset /path/to/vendor_selection_assessment.csv
```

All datasets and generated model artifacts are ignored by Git.

## Testing and Quality Checks

Run the backend tests after configuring the required environment:

```bash
cd backend
uv run python -m unittest discover -s tests -p "test_*.py"
```

When the backend is running through Docker:

```bash
docker compose exec backend python -m unittest discover -s tests -p "test_*.py"
```

Run the frontend lint and production build:

```bash
cd frontend
npm run lint
npm run build
```

## Production Deployment

Create the production environment file from the template:

```bash
cp .env.production.example .env.production
```

Replace all placeholders with secure production values, prepare the OSRM dataset, and run:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

In the production configuration, the frontend is published on `127.0.0.1:8080`, while the backend is available only through the frontend's internal reverse proxy.

## Source-Only Policy

| Included | Excluded |
| --- | --- |
| Frontend and backend source code | `.venv` and `node_modules` |
| SQL migrations | Credentials and real `.env` files |
| Docker configuration | Datasets and operational data |
| Automated tests | Jupyter notebooks |
| Chatbot knowledge base | Evaluation outputs and personal reports |
| n8n workflow definitions | Trained-model binaries and build artifacts |

See `.gitignore` for the complete policy. Ignored files can remain available locally without being included in GitHub or GitLab source archives.

## Security Notes

- Use the Supabase anon key in the frontend and keep the service-role key on the backend only.
- Never commit database URLs, JWT secrets, API keys, demo passwords, or webhook secrets.
- Disable `APP_AUTO_INIT_TABLES` in production and apply schema changes through migrations.
- Run production deployments behind an HTTPS reverse proxy.
- Rotate credentials immediately if they are uploaded or shared accidentally.

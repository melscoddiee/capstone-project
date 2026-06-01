# C. Component Cost Analysis

This section identifies and analyzes the infrastructure, software, deployment, and operational components required to support the implementation of the Digitalization of Logistics System using Machine Learning at PT WasteforChange Alam Indonesia. Based on the current codebase, the implemented system adopts a hybrid web architecture consisting of a React frontend, a FastAPI backend, Supabase PostgreSQL and authentication services, Docker-based service orchestration, route optimization with optional OSRM integration, machine-learning inference modules, and a self-hosted `n8n` workflow layer for chatbot support.

Unlike a simple web application, this project includes additional operational services such as an optimization worker, route-processing logic, vendor-document storage, and machine-learning model artifacts that are loaded directly by the backend. Therefore, the component-cost estimation should reflect not only frontend and backend hosting, but also the database platform, supporting orchestration environment, and deployment-related operational expenses.

## C.1 Estimated Component Cost Table

| No. | Item | Unit | Price per Unit | Billing Basis | Estimated Total |
| --- | --- | --- | --- | --- | --- |
| 1 | Frontend Hosting (`Vercel` deployment) | 1 service | Rp 0 | Monthly | Rp 0 |
| 2 | Backend Hosting VPS for `FastAPI`, optimization worker, `OSRM`, and `n8n` co-hosting | 1 server | Rp 300,000 | Monthly | Rp 300,000 |
| 3 | Supabase PostgreSQL, Authentication, and Storage Service | 1 service | Rp 400,000 | Monthly | Rp 400,000 |
| 4 | Docker Container Runtime Environment | 1 environment | Rp 0 | Monthly | Rp 0 |
| 5 | `OSRM` Routing Service for route optimization | 1 service | Rp 0 direct license | Included in VPS compute | Rp 0 |
| 6 | `n8n` workflow orchestration service for chatbot integration | 1 service | Rp 0 direct license | Included in VPS compute | Rp 0 |
| 7 | `FastAPI` backend framework | 1 framework | Rp 0 | Open-source license | Rp 0 |
| 8 | `React.js` frontend framework | 1 framework | Rp 0 | Open-source license | Rp 0 |
| 9 | `Tailwind CSS` styling framework | 1 framework | Rp 0 | Open-source license | Rp 0 |
| 10 | Machine-learning and data-processing libraries (`scikit-learn`, `pandas`, `NumPy`, `joblib`, `xgboost`) | 1 package group | Rp 0 | Open-source license | Rp 0 |
| 11 | GitHub repository and version control | 1 repository | Rp 0 | Free / student plan | Rp 0 |
| 12 | Internet access and development testing | 3 developers | Rp 100,000 / person | Monthly | Rp 300,000 |
| 13 | Domain and deployment configuration (optional) | 1 domain | Rp 150,000 | Yearly | Rp 150,000 |

## C.2 Cost Summary

- Estimated recurring monthly cost: `Rp 1,000,000 / month`
- Optional annual domain cost: `Rp 150,000 / year`
- Estimated first-year cost with domain: `Rp 12,150,000 / year`

Note:
The previous total of `Rp 1,150,000` is not fully precise because it combines monthly operational expenses with an annual domain fee in a single subtotal. For academic reporting, it is safer to separate recurring monthly cost from annual optional cost.

## C.3 Explanation of Cost Components

### 1. Frontend Hosting

The frontend application is implemented using `React.js` and `Vite`, and it can be deployed through free-tier hosting such as `Vercel`. This is appropriate because the frontend mainly serves static assets and consumes backend APIs, making it feasible to use a low-cost hosting model during development and early deployment.

### 2. Backend Hosting VPS

The backend service is implemented using `FastAPI` and is containerized using Docker. Based on the current deployment structure, the backend runtime also supports an optimization worker and can co-host supporting services such as `n8n` and `OSRM` in a small-scale environment. Therefore, the VPS cost represents the main compute component required for API execution, background processing, and route-optimization tasks.

### 3. Supabase Database, Authentication, and Storage Service

Supabase is used as the main PostgreSQL provider and also supports authentication and file-storage use cases. In the current codebase, this service is relevant not only for structured operational data, but also for authentication sessions, vendor document storage, and route-monitoring related data access. Because of these multiple responsibilities, Supabase becomes one of the primary recurring cloud-service costs.

### 4. Docker Runtime Environment

Docker is used to orchestrate the system services during development and deployment. Since Docker is open source, no direct licensing fee is required. However, its resource usage is already represented indirectly through the VPS hosting cost.

### 5. OSRM Routing Service

The Open Source Routing Machine (`OSRM`) is used to support road-network-aware route optimization. In this project, `OSRM` is self-hosted rather than subscribed as a paid API service. As a result, the software license cost remains zero, while the required CPU, memory, and storage consumption are considered part of the VPS infrastructure cost.

### 6. n8n Workflow Orchestration

The project also includes an `n8n` workflow layer for chatbot integration. Since `n8n` is self-hosted in the current architecture, no additional software licensing fee is required. Similar to `OSRM`, its infrastructure usage is assumed to be absorbed into the main backend VPS for small-scale implementation.

### 7. Frontend and Backend Frameworks

The implemented application uses `React.js`, `FastAPI`, and `Tailwind CSS` as the main development frameworks. These technologies are open source and do not require subscription or licensing payments, making them suitable for cost-efficient academic and pilot-scale system implementation.

### 8. Machine-Learning Libraries

Machine-learning and analytical processing in the current codebase use open-source Python libraries such as `scikit-learn`, `pandas`, `NumPy`, `joblib`, and `xgboost`. Since the implemented model is loaded from local artifact files and executed directly within the backend environment, no separate paid machine-learning platform or GPU-based model-serving subscription is required at this stage.

### 9. GitHub Repository

GitHub is used for source-code management, collaboration, and version control. Because the project can be maintained under a free or student plan, no direct repository-management cost is required.

### 10. Development and Testing Cost

This cost represents internet access, repeated local testing, deployment trials, and coordination support needed by the development team. Even when the software stack itself is mostly open source, operational development activity still produces recurring implementation expenses that should be recognized in the cost analysis.

### 11. Domain and Deployment Configuration

An optional custom domain may be used to improve production readiness and public accessibility. Although it is not technically required during local development, it is reasonable to include it as an optional annual deployment cost in the implementation analysis.

## C.4 Best-Practice Interpretation for Thesis Writing

To make this section stronger during assessment or thesis defense, the following interpretation is recommended:

1. Open-source components should be described as having `zero licensing cost`, not `zero operational impact`.
2. Self-hosted services such as `OSRM` and `n8n` should be explained as software with no direct subscription fee, but with infrastructure cost absorbed by the VPS.
3. The machine-learning component in this codebase does not require a separate paid AI API because the model artifacts are executed locally in the backend.
4. The cost analysis should distinguish between `monthly recurring cost` and `annual optional cost` to avoid misleading totals.
5. For a thesis or capstone-scale deployment, a single VPS may still be acceptable; however, for a real production rollout, backend APIs, workers, and routing services may eventually need separate compute resources.

## C.5 Suggested Closing Paragraph

Overall, the estimated implementation cost of the system remains relatively efficient because the project relies heavily on open-source frameworks and self-hosted supporting services. The main recurring expenses are concentrated in backend compute infrastructure, Supabase cloud services, and development-testing operations, while route optimization, machine-learning inference, container orchestration, and workflow automation are implemented without additional software licensing fees. This cost structure is appropriate for a capstone-scale digital logistics system because it balances practical deployment capability with controlled implementation expenditure.

## Basis of Estimation From the Current Codebase

The estimation above is aligned with the implemented architecture visible in the current repository, especially:

- `docker-compose.yml` for frontend, backend, `n8n`, optimization worker, and `OSRM` orchestration.
- `backend/pyproject.toml` and `backend/requirements.txt` for backend and machine-learning dependencies.
- `frontend/package.json` for the frontend stack.
- `.env.example` for Supabase, `OSRM`, and deployment-related environment variables.
- `docs/chatbot-knowledge/01-system-overview.md` and `docs/chatbot-knowledge/05-route-optimization-osrm.md` for the documented system architecture and routing behavior.

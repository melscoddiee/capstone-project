# F4 Content Guide

Panduan ini dibuat untuk membantu penyusunan `Form4-Implementation - Group 10.docx` agar:

- isi lebih padat tetapi tetap jelas,
- selaras dengan Form 1-3,
- selaras dengan implementasi aktual di codebase,
- dan tidak overclaim pada bagian yang masih prototype atau mock.

Catatan pendukung di project ini:

- [F4_SNIPPET_NOTES.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_SNIPPET_NOTES.md)
- [F4_A2_CODE_SNIPPETS.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A2_CODE_SNIPPETS.md)
- [F4_A3_SECTION_DRAFT.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A3_SECTION_DRAFT.md)
- [F4_A3_CODE_SNIPPETS.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A3_CODE_SNIPPETS.md)
- [F4_A4_SECTION_DRAFT.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A4_SECTION_DRAFT.md)
- [F4_A4_CODE_SNIPPETS.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A4_CODE_SNIPPETS.md)
- [F4_A5_SECTION_DRAFT.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A5_SECTION_DRAFT.md)
- [F4_A5_CODE_SNIPPETS.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A5_CODE_SNIPPETS.md)
- [F4_A6_SECTION_DRAFT.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A6_SECTION_DRAFT.md)
- [F4_A6_CODE_SNIPPETS.md](/Users/mels/Documents/Uni/My%20Project/logistic-system/F4_A6_CODE_SNIPPETS.md)

## 1. Strategi Utama F4

F4 bukan lagi tempat menjelaskan teori panjang. Fokus dosen biasanya ada di tiga hal:

1. apakah desain di Form 3 benar-benar diimplementasikan,
2. apakah ada bukti sistem berjalan,
3. apakah laporan menunjukkan traceability dari design -> code -> UI -> testing.

Karena itu, isi F4 sebaiknya dibangun dengan pola:

`design reference -> implementation explanation -> code evidence -> UI evidence -> test evidence`

## 2. Posisi Aman Berdasarkan Codebase Aktual

Sebelum menulis, penting untuk membedakan mana yang sudah kuat, mana yang masih parsial.

### 2.1 Modul yang aman untuk ditonjolkan sebagai implemented

- Authentication and role-based access control.
- Account approval and waiting-approval flow.
- Admin operational module.
- Pickup job management and optimization run flow.
- Route clustering and route sequencing pipeline.
- Driver assignment, route start, stop completion, reject/interrupt route.
- Route monitoring, route history, and issue summary.
- Vendor profile and vendor document submission.
- Vendor document review, approve, and reject.
- Vendor evaluation criteria, evaluation submission, and ranking endpoints.
- Database migrations for operational route module.
- Docker-based local deployment.

### 2.2 Modul yang sebaiknya ditulis sebagai partial / prototype / prepared pipeline

- Some procurement analytics/history pages still rely on mock data.
- Some vendor dashboard areas are present as portal screens but not all are production-complete.
- ML-backed vendor prediction exists in code/pipeline, but several procurement UI areas are still mixed with prototype data.
- Driver location tracking exists, but current project notes still describe live GPS as limited/demo mode depending on runtime configuration.

### 2.3 Kalimat aman untuk menulis bagian yang belum full production

Gunakan pola kalimat seperti ini:

> The module has been implemented as a functional prototype and integrated into the system architecture. Core data flow and interfaces are available, while several analytics and extended decision-support views are still being refined using seeded or mock operational data during the capstone stage.

Kalimat ini jujur, tetapi tetap akademik dan kuat.

## 3. Catatan Konsistensi Dengan Form 2 dan Form 3

Ada satu hal penting: Form 2 masih menyebut stack lama seperti `Django`, sedangkan implementasi aktual project ini menggunakan:

- `React.js`
- `Tailwind CSS`
- `FastAPI`
- `Supabase / PostgreSQL`
- `Docker Compose`
- `OSRM` with fallback logic

Untuk F4, lebih aman mengikuti implementasi aktual yang benar-benar ada di codebase. Jika perlu, tambahkan satu kalimat ini:

> During implementation, the final technical stack was refined to FastAPI, React.js, and Supabase/PostgreSQL to better support modular API delivery, route processing, and deployment flexibility while preserving the system design proposed in Form 3.

Dengan begitu, perubahan stack terlihat sebagai refinement implementation, bukan inkonsistensi.

## 4. Struktur Isi F4 yang Disarankan

## A. Designs Implementation

Bagian A harus menjadi inti teknis laporan. Jangan hanya screenshot. Harus menjawab:

- fungsi apa yang dibuat,
- class/procedure/file apa yang merealisasikan desain,
- data apa yang masuk dan keluar,
- bagaimana modul saling terhubung.

Struktur subsection yang disarankan:

### A.1 System Architecture Implementation

Isi:

- Jelaskan implementasi arsitektur 3 layer:
  - Presentation Layer: React + Tailwind.
  - Application Layer: FastAPI REST API.
  - Data and Analysis Layer: Supabase/PostgreSQL, route engine, vendor evaluation logic.
- Jelaskan bahwa setiap role memakai protected route dan backend role guard.
- Jelaskan integrasi Docker untuk local development dan worker.

File bukti:

- `frontend/src/routes/AppRoutes.jsx`
- `backend/app/main.py`
- `docker-compose.yml`
- `.env.example`

Contoh narasi:

> The final implementation adopts a three-layer web architecture consisting of a React-based presentation layer, a FastAPI application layer, and a PostgreSQL/Supabase data layer. The presentation layer handles role-specific user interaction, the backend layer exposes secured REST endpoints and business rules, and the data layer stores operational records and analytical outputs such as optimization runs, routes, route stops, and vendor evaluation results.

### A.2 Authentication and RBAC Implementation

Fokus:

- Login, token validation, protected access, approval gate, role redirect.
- Public routes vs protected routes.
- Waiting approval flow for non-admin roles.

File bukti:

- `backend/app/api/auth.py`
- `backend/app/services/auth_service.py`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/pages/auth/Login.jsx`
- `frontend/src/pages/auth/WaitingApproval.jsx`

Potongan code yang layak masuk:

- token validation / bearer auth,
- role-based protected route,
- waiting approval redirect logic.

Contoh narasi:

> Authentication is implemented using bearer-token validation and protected route control. Users access the system through role-based pages, and non-approved accounts are redirected to the waiting approval workspace. This ensures that only authorized and approved users can access operational, driver, vendor, or procurement modules.

### A.3 Admin Operational Module Implementation

Fokus:

- Dashboard admin.
- Resource master data: drivers, vehicles, depots, pickup nodes, pickup schedules.
- Pickup job generation/validation flow.

File bukti:

- `frontend/src/pages/admin/Dashboard.jsx`
- `frontend/src/pages/admin/DriverManagement.jsx`
- `frontend/src/pages/admin/VehicleManagement.jsx`
- `frontend/src/pages/admin/DepotManagement.jsx`
- `frontend/src/pages/admin/PickupNodes.jsx`
- `frontend/src/pages/admin/PickupSchedules.jsx`
- `backend/app/api/resources.py`
- `backend/app/api/pickup.py`

Contoh narasi:

> The admin operational module centralizes master-data and daily planning activities. Operational administrators can manage driver, vehicle, depot, pickup node, and pickup schedule data before generating pickup jobs for a selected service date. This module provides the operational input required by the optimization engine.

### A.4 Route Optimization Module Implementation

Ini salah satu bagian dengan nilai tertinggi.

Fokus:

- optimization run creation,
- clustering generation,
- route optimization execution,
- database persistence,
- route detail and driver assignment,
- OSRM / haversine fallback logic.

File bukti utama:

- `backend/app/api/route.py`
- `backend/app/services/optimization_service.py`
- `backend/app/services/optimization/algorithms.py`
- `backend/app/services/route_runtime.py`
- `frontend/src/pages/admin/RouteOptimization.jsx`
- `frontend/src/pages/admin/RouteDetail.jsx`
- `frontend/src/pages/admin/RouteMonitoring.jsx`
- `backend/db/migrations/003_create_route_foundation.sql`

Hal yang bisa diklaim dengan aman:

- run optimization dibuat dan disimpan ke `optimization_runs`,
- pickup jobs dihubungkan ke run melalui `optimization_run_jobs`,
- cluster disimpan ke `clusters`,
- route dan route_stop disimpan ke tabel route,
- travel matrix menggunakan `OSRM` jika tersedia dan fallback ke `haversine` jika tidak,
- route detail mendukung assignment driver dan monitoring.

Kalimat penting:

> The route optimization module is implemented as a staged processing pipeline. The system first creates an optimization run, loads eligible pickup jobs and active vehicles, generates clusters, and then optimizes stop order for each cluster. The result is persisted into route-related tables and displayed to the admin for review, assignment, and monitoring.

### A.5 Driver Route Execution Implementation

Fokus:

- driver dashboard,
- start route,
- reject route,
- interrupt route,
- complete stop,
- optional proof photo and issue note,
- location update endpoint.

File bukti:

- `backend/app/api/driver.py`
- `backend/app/services/route_service.py`
- `frontend/src/pages/driver/DriverDasboard.jsx`
- `frontend/src/components/maps/RouteExecutionMap.jsx`

Contoh narasi:

> The driver module supports field execution after route dispatch. Drivers can open their assigned route, start the route, report inability to take the assignment, interrupt an ongoing route, complete each stop with execution details, and submit location updates. This transforms manual WhatsApp-based route execution into a structured digital process.

### A.6 Vendor Profile and Document Implementation

Fokus:

- vendor profile,
- company capability,
- upload document metadata,
- approve/reject document,
- review history.

File bukti:

- `backend/app/api/vendors.py`
- `backend/app/services/vendor_service.py`
- `frontend/src/pages/vendor/VendorProfile.jsx`
- `frontend/src/pages/vendor/VendorDocuments.jsx`
- `frontend/src/pages/admin/account/VendorAccountDetail.jsx`

Kalimat aman:

> The vendor qualification module supports structured vendor onboarding through profile submission and document verification. Vendors can submit required legal and operational documents, while procurement or administrator reviewers can verify, approve, or reject each uploaded document before qualification proceeds to the next stage.

### A.7 Vendor Evaluation Implementation

Bagian ini harus kuat tetapi jujur.

Fokus:

- criteria storage,
- AHP-oriented weighted assessment,
- monthly evaluation submission,
- ranking output,
- ML support / fallback explanation.

File bukti:

- `backend/app/services/vendor_evaluation_service.py`
- `backend/app/api/procurement.py`
- `backend/app/api/vendors.py`
- `frontend/src/pages/procurement-staff/VendorEvaluation.jsx`
- `frontend/src/pages/procurement-staff/VendorRanking.jsx`

Cara menulis yang aman:

- jangan menulis seolah semua procurement analytics full production,
- boleh menulis bahwa evaluation flow, criteria, and ranking are implemented,
- jelaskan bahwa some supporting procurement views still use prototype or seeded data.

Contoh narasi:

> The vendor evaluation module implements structured monthly assessment using weighted criteria and stored performance records. The backend prepares criteria versions, item-level scoring, and evaluation summaries. Machine-learning prediction support is available as an analytical extension, while several procurement-facing analytics views are still presented as capstone-stage prototype interfaces.

### A.8 Database Implementation

Bagian ini wajib kuat karena mudah menaikkan kesan “serius”.

Fokus:

- tunjukkan tabel route foundation,
- jelaskan relasi inti,
- tampilkan bahwa ada migrasi SQL, bukan hanya mock JSON.

File bukti:

- `backend/db/migrations/003_create_route_foundation.sql`
- migration tambahan:
  - `005_add_optimization_worker_queue.sql`
  - `006_add_route_geometry_and_driver_tracking.sql`
  - `008_harden_driver_profile_and_realtime.sql`
  - `010_add_structured_driver_profile_fields.sql`

Tabel yang layak disebut di laporan:

- `depots`
- `vehicles`
- `drivers`
- `pickup_nodes`
- `pickup_jobs`
- `optimization_runs`
- `clusters`
- `routes`
- `route_stops`
- `driver_confirmations`
- `route_executions`
- `stop_executions`
- `issues`
- `driver_locations`

Contoh narasi:

> The database implementation uses relational tables to preserve traceability across planning, optimization, dispatch, execution, and issue reporting. Each optimization run is stored as a separate transaction context so that pickup jobs, clusters, routes, route stops, confirmations, and execution records remain auditable.

### A.9 Integration Among Modules

Ini bagian yang sering terlupakan padahal nilainya tinggi.

Fokus:

- Frontend admin memanggil backend route API.
- Backend menyimpan ke database.
- Driver mengambil route yang sudah di-assign.
- Vendor document submission terhubung ke storage URL + metadata record.
- Procurement evaluation membaca vendor + criteria + performance records.

Contoh narasi:

> Integration across modules is implemented through REST-based communication between the frontend and FastAPI backend. Admin route planning, driver execution, vendor qualification, and procurement evaluation all operate on shared persisted records, allowing a single system to support both operational logistics and vendor decision-support workflows.

## B. Product Display

Bagian B sebaiknya menjadi galeri bukti sistem.

Urutkan screenshot berdasarkan role dan flow, bukan asal tempel.

### B.1 Public / Authentication Screens

Wajib:

- landing page,
- login,
- forgot password,
- register driver,
- register vendor,
- register procurement,
- waiting approval,
- invalid credential / validation state.

### B.2 Admin Operational Screens

Wajib:

- admin dashboard,
- pickup data,
- route optimization page,
- optimization result / clusters,
- route detail,
- assign driver,
- route monitoring,
- route history,
- issue summary,
- driver management,
- vehicle management,
- pickup nodes,
- pickup schedules,
- depots,
- account management.

### B.3 Driver Screens

Wajib:

- driver dashboard,
- active route,
- start route,
- complete stop,
- reject route,
- interrupt route,
- notifications,
- profile completion.

### B.4 Vendor Screens

Wajib:

- vendor dashboard,
- vendor profile,
- vendor documents,
- uploaded document preview,
- rejected document message,
- evaluation result if available.

### B.5 Procurement Screens

Wajib:

- procurement dashboard,
- vendor management,
- evaluation criteria,
- vendor evaluation form,
- vendor ranking,
- procurement profile.

Catatan penting:

Pada caption screenshot procurement, hindari klaim semua data live. Gunakan istilah:

> prototype interface,
> seeded evaluation data,
> capstone-stage evaluation workspace

jika tampilan memang masih belum seluruhnya live.

### Format caption yang bagus

Gunakan format tetap seperti ini:

> Figure B.4 Route Optimization Workspace  
> This page is used by the operational admin to generate optimization runs, review clustering output, and continue the route-planning workflow before driver assignment.

Tambahkan error/alternative state juga, misalnya:

- invalid login,
- route cannot run because of missing capacity,
- no assigned route,
- invalid file type,
- rejected document,
- forbidden access / wrong role page.

## C. Component Cost Analysis

Karena project ini software-only, jangan memaksa ada hardware mahal kalau memang tidak ada.

Tabel yang disarankan:

| No | Component | Qty | Est. Cost | Purpose |
|---|---|---:|---:|---|
| 1 | Frontend Hosting (Vercel) | 1 | Rp 0 | Deploy React frontend |
| 2 | Backend Hosting (Render / equivalent) | 1 | Rp 0-Rp 150.000/month | Deploy FastAPI backend |
| 3 | Supabase Project | 1 | Rp 0 | PostgreSQL database and auth |
| 4 | Supabase Storage | 1 | Rp 0 | Vendor document file storage |
| 5 | Cloud Storage / image hosting contingency | 1 | Rp 0-Rp 100.000/month | Driver proof photo storage if needed |
| 6 | Domain Name | 1 year | around Rp 180.000 | Public deployment access |
| 7 | VPS contingency | 3 months | around Rp 450.000 | Backup if free-tier limits are exceeded |

Catatan yang disarankan:

> For capstone demonstration, most system components can run on free-tier cloud services. Paid hosting is listed as an operational contingency if usage grows beyond academic demonstration scope.

## D. Functional Testing

Bagian D harus dibuat per fitur, bukan satu tabel besar.

Format kolom yang disarankan:

| No | Scenario | Input / Condition | Expected Output | Actual Output | Result | Evidence |

### D.1 Authentication and Registration Testing

Minimal skenario:

- valid login,
- wrong password,
- unauthorized route access,
- non-approved user redirected to waiting approval,
- vendor/driver/procurement registration form validation.

### D.2 Route Optimization Testing

Minimal skenario:

- create optimization run with valid service date,
- generate clusters successfully,
- optimize route after clustering,
- capacity overflow without `force_run`,
- route detail displayed,
- assign driver to route.

### D.3 Driver Route Execution Testing

Minimal skenario:

- driver sees assigned route,
- driver starts route,
- driver completes stop,
- driver adds issue note,
- driver rejects assignment,
- driver interrupts route,
- driver sends location update.

### D.4 Vendor Qualification Testing

Minimal skenario:

- vendor profile submitted,
- vendor uploads valid document,
- invalid file type rejected,
- document approved by reviewer,
- document rejected by reviewer,
- vendor review status updated.

### D.5 Vendor Evaluation Testing

Minimal skenario:

- evaluation criteria loaded,
- procurement submits monthly evaluation,
- ranking page displays vendor order,
- vendor sees public evaluation result,
- insufficient/partial evaluation state handled safely.

### D.6 RBAC and Access Control Testing

Minimal skenario:

- admin can access route module,
- driver cannot access admin route module,
- procurement can access evaluation module,
- vendor only accesses vendor workspace,
- wrong role page redirects to correct route.

### Catatan testing yang sangat penting

Karena sebagian procurement UI masih mock/prototype, testing harus dibedakan:

- `implemented backend/API testing`
- `prototype interface testing`

Ini justru membuat laporan terlihat jujur dan matang.

## E. Manual Guide

## E.1 System Build Documentation from Source

Bagian ini sebaiknya mengikuti project aktual.

Contoh isi:

1. Clone repository.
2. Prepare environment variables based on `.env.example`.
3. Run Docker Compose.
4. Access frontend and backend service.
5. Optional: run optimization worker.
6. Optional: configure OSRM dataset for road-network routing.

Contoh narasi:

> The project is designed to run in a containerized local development environment using Docker Compose. The frontend, backend, n8n service, optimization worker, and optional OSRM routing engine can be started as separate services to reproduce the capstone system environment.

Command yang bisa dipakai di guide:

```bash
docker compose up --build
```

Service yang bisa disebut:

- frontend on port `5173`
- backend on port `8000`
- n8n on port `5678`
- optimization worker
- optional OSRM service

### E.2 End-User System Installation

Karena ini web app, end-user installation dibuat sederhana.

Tabel yang disarankan:

| Requirement | Description |
|---|---|
| Device | Laptop/PC for admin and procurement, smartphone or laptop for driver, laptop/PC for vendor |
| Browser | Chrome, Edge, Firefox, Safari |
| Network | Stable internet connection |
| Account | Registered and approved account |
| Access | System URL provided by administrator |

### E.3 User Guide Per User Role

Format terbaik:

| Role | Feature | Steps |
|---|---|---|
| Operational Admin | Run Route Optimization | Login -> open Route Optimization -> choose service date -> create run -> generate clusters -> optimize -> review route -> assign driver |
| Operational Admin | Monitor Route | Login -> open Monitoring -> select date -> inspect route status and issues |
| Driver | Execute Route | Login -> open assigned route -> start route -> complete stop -> submit note/photo if needed |
| Driver | Reject Assignment | Open assigned route -> click reject -> select issue type -> submit reason |
| Vendor | Upload Document | Login -> open Documents -> choose document type -> upload file -> save record |
| Procurement Staff | Evaluate Vendor | Login -> open Vendor Evaluation -> choose vendor and period -> fill criteria score -> submit evaluation -> open ranking |

## 5. Rekomendasi Screenshot dan Bukti Paling Bernilai

Kalau waktu terbatas, prioritaskan bukti berikut:

1. Login + waiting approval.
2. Route optimization page.
3. Cluster/result page.
4. Route detail + assign driver.
5. Route monitoring.
6. Driver active route + complete stop.
7. Vendor document upload + rejected/approved status.
8. Vendor evaluation form + ranking.
9. Database table screenshot / ERD final.
10. Postman/API response screenshot.

## 6. Rekomendasi Code Snippet Paling Bernilai

Jangan masukkan source code terlalu panjang. Pilih 10-15 snippet penting.

### Prioritas snippet

1. Bearer token / auth validation.
2. Protected route / approval gate.
3. Create optimization run.
4. Cluster generation.
5. GA / route sequencing logic.
6. OSRM fallback logic.
7. Assign driver to route.
8. Driver complete stop endpoint.
9. Vendor document validation/upload metadata.
10. Vendor evaluation score/ranking logic.
11. Database migration for route tables.

### Rule penting

- lebih baik 12 snippet pendek dengan penjelasan daripada 3 snippet sangat panjang,
- setiap snippet harus diikuti:
  - purpose,
  - input,
  - process,
  - output.

## 7. Hal yang Sebaiknya Jangan Ditulis

Hindari klaim berikut kecuali kalian benar-benar punya bukti jalan:

- “all procurement analytics are production-ready”
- “real-time live GPS tracking is fully operational”
- “all vendor pages use live database only”
- “all ML scoring is fully deployed in production for every procurement view”

Lebih aman gunakan:

- implemented,
- integrated,
- functional prototype,
- capstone-stage prototype,
- seeded data for demonstration,
- prepared ML pipeline,
- runtime fallback mechanism.

## 8. Draft Kalimat Penutup Yang Kuat untuk F4

> In summary, the implementation phase successfully transformed the proposed capstone design into an integrated web-based logistics platform with route planning, driver execution, vendor qualification, and vendor evaluation workflows. The system demonstrates traceability between design, database structure, application logic, user interface, and functional testing. Several advanced analytical and procurement-facing views remain at prototype refinement stage, but the implemented core modules already provide a working foundation for digital operational management and future production hardening.

## 9. Saran Mentor

Kalau target kalian nilai tinggi, fokuskan F4 ke tiga kekuatan ini:

1. `Traceability`
   Tunjukkan hubungan dari Form 3 design -> file implementasi -> screenshot -> testing.

2. `Honesty with maturity`
   Jangan overclaim. Dosen biasanya lebih menghargai laporan yang jujur tapi kuat secara teknis.

3. `Evidence density`
   Sedikit teori, banyak bukti yang relevan:
   screenshot, tabel testing, migration, endpoint, snippet code, dan flow per role.

Kalau lanjut dikerjakan, langkah paling efektif adalah:

1. kumpulkan screenshot dulu,
2. tulis bagian Product Display,
3. isi Design Implementation berdasarkan screenshot dan file nyata,
4. susun tabel testing,
5. baru rapikan cost analysis dan manual guide.

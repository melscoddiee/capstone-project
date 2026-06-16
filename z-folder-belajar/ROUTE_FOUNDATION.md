# Route Foundation

Dokumen ini menjelaskan fondasi backend untuk modul route optimization V1.

Tujuan dokumen ini:
- memberi gambaran tabel inti route foundation
- menjelaskan endpoint awal yang sudah tersedia
- jadi acuan frontend route sebelum engine optimization final masuk

## 1. Current Scope

Route foundation saat ini fokus pada:
- struktur data inti
- migration SQL
- API contract awal untuk frontend
- stub response stabil untuk unblock development UI

Belum final untuk:
- integrasi DB runtime penuh
- generate `pickup_jobs` otomatis dari schedule
- K-Means real
- Genetic Algorithm real
- monitoring execution real-time

## 2. Core Tables

Migration utama ada di:

- [003_create_route_foundation.sql](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/db/migrations/003_create_route_foundation.sql)

Tabel inti:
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
- `optimization_audit_logs`

## 3. Status Convention

### Pickup job optimization status
- `waiting`
- `processing`
- `clustered`
- `optimized`
- `assigned`
- `dispatched`
- `completed`
- `failed`

### Route status
- `optimized`
- `pending_driver_confirmation`
- `confirmed`
- `in_progress`
- `completed`
- `cancelled`

### Cluster status
- `draft`
- `adjusted`
- `optimized`

## 4. Available Backend Endpoints

### Pickup
- `GET /pickup/jobs`
- `GET /pickup/jobs/{job_code}`
- `POST /pickup/jobs/send-to-optimization`

### Route Optimization
- `GET /route/optimization/status`
- `POST /route/optimization/run`
- `GET /route/optimization/runs/{run_id}`
- `POST /route/clusters/{cluster_id}/adjust`

### Route Detail
- `GET /route/routes/{route_id}`

## 5. Response Shape

### List response
```json
{
  "data": [],
  "meta": {
    "total": 0,
    "page": 1,
    "page_size": 20
  }
}
```

### Detail response
```json
{
  "data": {}
}
```

## 6. Current Stub Data

Sementara response backend masih memakai stub data di:
- [pickup_service.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/services/pickup_service.py)
- [optimization_service.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/services/optimization_service.py)

Ini sengaja dibuat supaya frontend route bisa mulai lebih cepat sambil DB integration dan optimization engine dibangun bertahap.

## 7. Files Added In Route Foundation

### API
- [pickup.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/api/pickup.py)
- [route.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/api/route.py)

### Schemas
- [pickup.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/schemas/pickup.py)
- [route.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/schemas/route.py)

### Services
- [pickup_service.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/services/pickup_service.py)
- [optimization_service.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/services/optimization_service.py)

### App registration
- [main.py](/Users/mels/Documents/Uni/My%20Project/logistic-system/backend/app/main.py)

## 8. Frontend Notes

Frontend route teammate sebaiknya mulai dari:
- pickup jobs table
- optimization status card
- optimization run detail
- cluster table
- route detail page

Jangan mengasumsikan engine optimization sudah final.
Gunakan response backend yang ada sebagai kontrak awal.

## 9. Next Backend Steps

Urutan backend setelah foundation ini:
1. seed/import master data route
2. integrasi `pickup_jobs` ke database
3. connect route endpoints ke database nyata
4. implement generate cluster real
5. implement adjust cluster real
6. implement route optimization engine real
7. implement driver dispatch and monitoring real

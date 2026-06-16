# F4 A.3 Section Draft

Catatan ini disiapkan untuk membantu penulisan `A.3 Admin Operational Module Implementation`.

Fokus utama A.3:

- jelaskan workspace admin operasional sebagai pusat kontrol harian,
- jelaskan pengelolaan master data operasional,
- jelaskan persiapan pickup jobs sebelum optimization,
- dan batasi pembahasan algoritma routing detail ke `A.4`.

## What A.3 Should Explain

Bagian `A.3` bukan tempat utama untuk membahas clustering, sequencing, atau algoritma optimasi rute. Fokusnya adalah:

1. admin masuk ke workspace operasional,
2. admin melihat operational overview,
3. admin mengelola master data seperti driver, vehicle, depot, pickup node, dan pickup schedule,
4. admin menghasilkan dan memvalidasi pickup batch,
5. admin mengirim pickup jobs yang siap ke optimization queue.

Kalau disederhanakan:

- `A.3 = operational preparation and control`
- `A.4 = route-processing and optimization`

## Suggested Section Title

`A.3 Admin Operational Module Implementation`

## Suggested Figure

`Figure A.3 Admin Operational Workspace and Pickup Preparation Flow`

## Draft Section Content

The Admin Operational Module is implemented as the main control workspace used to prepare, review, and maintain the operational data required for daily logistics planning. In the final system, this module connects administrative preparation activities with the downstream route optimization pipeline. Before route clustering and route sequencing can be executed, operational administrators must ensure that resource records, service-area references, and pickup-job batches are available and valid. Therefore, this module functions as the operational preparation layer of the logistics system.

In the current implementation, the module includes an operational dashboard, master-data management pages, and pickup-job preparation pages. Through these interfaces, administrators can review operational status, manage driver and vehicle availability, maintain depot and pickup-node references, configure pickup schedules, and prepare pickup jobs for a selected service date. As a result, the module is not limited to static administration, but also supports daily readiness checking before optimization and field execution are started.

## Admin Operational Flow

1. `Admin enters the operational workspace`  
   After authentication and role validation are completed, the user accesses the protected admin operational pages.

2. `Operational overview is loaded on the dashboard`  
   The dashboard aggregates pickup-job status, optimization status, and route-monitoring information to provide a daily operational summary.

3. `Master resource data is maintained`  
   The admin manages depots, vehicles, drivers, pickup nodes, and pickup schedules as the reference data used by the logistics workflow.

4. `Pickup jobs are generated for a selected service date`  
   The system creates pickup-job records based on active pickup schedules, node metadata, and service-date rules.

5. `Pickup jobs are reviewed and validated`  
   The admin checks the generated jobs, verifies their request status, and filters the records that are ready for planning.

6. `Eligible jobs are sent to the optimization queue`  
   Once the batch is ready, selected pickup jobs are forwarded to the route optimization process for clustering and routing.

## Implementation Evidence

| Evidence | File / Component | Purpose |
|---|---|---|
| Admin dashboard page | `frontend/src/pages/admin/Dashboard.jsx` | Displays operational overview by combining pickup, optimization, and monitoring data |
| Pickup preparation page | `frontend/src/pages/admin/PickupData.jsx` | Supports pickup-job generation, regeneration, selection, and queueing to optimization |
| Vehicle management page | `frontend/src/pages/admin/VehicleManagement.jsx` | Represents master-data management for operational fleet records |
| Resource API router | `backend/app/api/resources.py` | Exposes protected CRUD endpoints for depots, vehicles, drivers, pickup nodes, and pickup schedules |
| Pickup API router | `backend/app/api/pickup.py` | Exposes protected endpoints for listing, generating, validating, regenerating, resetting, and queueing pickup jobs |
| Resource service layer | `backend/app/services/resource_service.py` | Implements operational master-data retrieval, transformation, and update logic |
| Pickup generation service | `backend/app/services/pickup_generation_service.py` | Builds scheduled pickup jobs from service-date and pickup-node metadata |
| Pickup service layer | `backend/app/services/pickup_service.py` | Provides pickup-job listing, validation, reset, and optimization queueing logic |

## Suggested Screenshot Placement

Gunakan hanya `2-3` screenshot di `A.3`, sisanya pindahkan ke `Product Display`.

Recommended screenshots:

1. `Admin dashboard`
   Caption suggestion:
   `Figure A.3.1 Admin operational dashboard showing pickup, optimization, and monitoring overview`

2. `Pickup data page`
   Caption suggestion:
   `Figure A.3.2 Pickup preparation page used to generate, review, and send pickup jobs to optimization`

3. `One resource management page`
   Pilih salah satu:
   - vehicle management,
   - driver management,
   - depot management,
   - pickup nodes, atau
   - pickup schedules.

   Caption suggestion:
   `Figure A.3.3 Example of operational master-data management interface`

## Bridge to A.4

Kalimat transisi yang aman:

> The operational records prepared in this module become the main input for the route optimization stage. After pickup jobs are generated, validated, and queued, the next processing stage is handled by the Route Optimization Module described in Section A.4.

## Scope Reminder

Hal yang sebaiknya tidak dibahas terlalu dalam di A.3:

- clustering algorithm,
- travel-matrix calculation,
- stop sequencing,
- route assignment logic after optimization.

Semua itu lebih tepat masuk `A.4`.

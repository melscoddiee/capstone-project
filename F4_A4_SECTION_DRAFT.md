# F4 A.4 Section Draft

Catatan ini disiapkan untuk membantu penulisan `A.4 Route Optimization Module Implementation`.

Fokus utama A.4:

- optimization run creation,
- cluster generation,
- route optimization execution,
- route persistence and route detail review,
- driver assignment preparation,
- route monitoring linkage,
- dan travel-matrix / route-geometry fallback behavior.

## Suggested Section Title

`A.4 Route Optimization Module Implementation`

## Suggested Figure

`Figure A.4 Route Optimization and Dispatch Preparation Flow`

## Draft Section Content

The Route Optimization Module is implemented as the core processing pipeline that transforms prepared pickup jobs into clustered and optimized delivery routes. In the final system, this module begins after the operational preparation stage has been completed by the Admin Operational Module. Once eligible pickup jobs have been validated and submitted to the optimization queue, the route module creates an optimization run, groups the jobs into operational clusters, computes the stop order for each cluster, and stores the resulting routes for further review and dispatch preparation.

This implementation is designed as a staged route-processing workflow rather than a single-step calculation. First, the system creates a route-planning run and binds the selected pickup jobs to that run. Next, active vehicles are loaded and used as the basis for capacity-aware cluster generation. After clustering is completed, the optimization engine determines the ordered stop sequence for each route and calculates distance, duration, and estimated fuel usage. The final routes are then persisted into route-related tables and displayed through route result, route detail, and route monitoring interfaces. Therefore, the Route Optimization Module functions not only as a computational engine, but also as a review and dispatch-preparation layer before driver execution begins.

## Route Optimization Flow

1. `Admin opens the Route Optimization page`  
   After pickup jobs have been prepared in the previous module, the admin navigates to the Route Optimization page to start route processing.

2. `Admin creates the optimization run`  
   The admin selects the target service date and starts a new optimization run using the available waiting pickup jobs.

3. `The system generates operational clusters`  
   The optimization backend groups the selected pickup jobs into capacity-aware clusters based on active vehicles and operational distribution.

4. `The system runs route optimization for each cluster`  
   After clustering is completed, the backend computes the stop order, travel distance, estimated duration, and route geometry for each generated route.

5. `Admin reviews the route results`  
   The generated routes are displayed in the Route Optimization page so the admin can review cluster output, route status, and route summary metrics.

6. `Admin opens Route Detail and prepares dispatch`  
   From the route results, the admin can open Route Detail, inspect the finalized stop order, and assign the route to an available driver.

7. `Admin monitors route readiness and route progress`  
   After route generation and assignment, the admin uses the Route Monitoring page to observe route status changes, assigned drivers, and live operational progress.

## Implementation Evidence

| Evidence | File / Component | Purpose |
|---|---|---|
| Route optimization page | `frontend/src/pages/admin/RouteOptimization.jsx` | Supports optimization-run creation, cluster generation, route optimization execution, and route result review |
| Route detail page | `frontend/src/pages/admin/RouteDetail.jsx` | Displays route stop order, route metrics, and driver assignment interface |
| Route monitoring page | `frontend/src/pages/admin/RouteMonitoring.jsx` | Displays route status, assignment state, and monitoring information after route generation |
| Route API router | `backend/app/api/route.py` | Exposes protected endpoints for optimization status, run creation, cluster generation, route optimization, route detail, and driver assignment |
| Optimization service layer | `backend/app/services/optimization_service.py` | Implements run creation, cluster generation, route optimization, route detail loading, and cluster adjustment logic |
| Optimization algorithms | `backend/app/services/optimization/algorithms.py` | Implements capacity-aware clustering and genetic-algorithm route ordering |
| Route runtime service | `backend/app/services/route_runtime.py` | Builds travel matrices and route geometry using OSRM when available and fallback logic when unavailable |
| Route service layer | `backend/app/services/route_service.py` | Supports route assignment, driver recommendations, monitoring, and route execution linkage |
| Route foundation migration | `backend/db/migrations/003_create_route_foundation.sql` | Defines the persistent route-related schema used by the optimization pipeline |

## Suggested Screenshot Placement

Gunakan `3-4` screenshot di `A.4`.

Recommended screenshots:

1. `Route Optimization page`
   Caption suggestion:
   `Figure A.4.1 Route Optimization page used to create optimization runs and review generated route results`

2. `Route Optimization page during cluster or optimization stage`
   Caption suggestion:
   `Figure A.4.2 Cluster generation or route optimization process for the selected service date`

3. `Route Detail page`
   Caption suggestion:
   `Figure A.4.3 Route Detail page showing finalized stop order and dispatch preparation`

4. `Route Monitoring page`
   Caption suggestion:
   `Figure A.4.4 Route Monitoring page showing route status and post-optimization operational tracking`

## Bridge to A.5

Kalimat transisi yang aman:

> After the optimized routes have been reviewed and assigned, the next stage is route execution in the field. This execution stage is implemented through the Driver Module described in Section A.5.

## Scope Reminder

Hal yang sebaiknya tidak terlalu dalam di A.4:

- onboarding or account approval,
- pickup master-data maintenance,
- detailed driver execution evidence,
- vendor or procurement logic.

Semua itu dibahas di section lain.

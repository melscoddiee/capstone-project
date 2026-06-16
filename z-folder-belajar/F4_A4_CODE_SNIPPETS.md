# F4 A.4 Code Snippets

Catatan ini disiapkan untuk membantu penulisan `A.4 Route Optimization Module Implementation`.

Prinsip pemakaian:

- Gunakan snippet ini di **body laporan utama**.
- Jangan tempel full file source code ke laporan utama.
- Semua snippet di bawah diambil dari **kode asli project** dan dipotong hanya pada bagian yang relevan untuk menjelaskan route optimization module.
- Setelah setiap snippet, tambahkan `Purpose`, `Input`, `Process`, dan `Output` di laporan.
- Urutan snippet di bawah mengikuti urutan `Implementation Evidence` pada F4 agar lebih mudah dicocokkan saat penulisan laporan.

## Code Snippet A.4.1 Route Optimization Page Actions

Source:

- `frontend/src/pages/admin/RouteOptimization.jsx`

Suggested title in report:

- `Code Snippet A.4.1 Route Optimization Page Actions`

```jsx
async function handleCreateRunAndGenerateClusters() {
  if (!selectedServiceDate) {
    setError(
      t(
        "route_opt.error_select_service_date_generate",
        "Select a service date before starting cluster generation."
      )
    )
    return
  }

  const run = await createOptimizationRun({
    service_date: selectedServiceDate,
    trigger_type: "manual",
    job_codes: waitingJobs.map((job) => job.job_code),
    force_run: false,
  })

  await generateClustersForRun(run.run_id)
  await loadRun(run.run_id)
}

async function handleRunOptimization() {
  if (!currentRun?.run_id) return
  await optimizeRun(currentRun.run_id)
  await loadRun(currentRun.run_id)
}
```

Code Explanation:

- Purpose:
  This code represents the main actions performed on the Route Optimization page.
- Input:
  Selected service date, waiting pickup jobs, and the currently active optimization run.
- Process:
  The frontend creates an optimization run from the selected pickup jobs, triggers cluster generation, starts route optimization, and reloads the current run state after each action.
- Output:
  The admin can use the Route Optimization page to move pickup jobs from waiting state into clustered and optimized route results.

Why this snippet is enough:

- Menunjukkan fungsi utama `RouteOptimization.jsx`.
- Menunjukkan urutan action page: create run, generate cluster, optimize.
- Cocok langsung dengan evidence `Route optimization page`.

## Code Snippet A.4.2 Route Detail Page Actions

Source:

- `frontend/src/pages/admin/RouteDetail.jsx`

Suggested title in report:

- `Code Snippet A.4.2 Route Detail Page Actions`

```jsx
async function handleAssignDriver() {
  if (!selectedDriverId || !routeDetail?.route_id) return

  setAssigning(true)
  setError("")

  try {
    await assignRouteDriver(routeDetail.route_id, selectedDriverId)
    const [refreshed, refreshedRecommendations] = await Promise.all([
      getRouteDetail(routeDetail.route_id),
      getRouteDriverRecommendations(routeDetail.route_id),
    ])
    setRouteDetail(refreshed)
    setDriverRecommendations(refreshedRecommendations?.recommended || [])
  } catch (err) {
    setError(err.message || t("route_detail.error_assign", "Failed to assign driver"))
  } finally {
    setAssigning(false)
  }
}
```

Code Explanation:

- Purpose:
  This code implements the main dispatch-preparation action on the Route Detail page.
- Input:
  Selected driver identifier and route identifier loaded from the optimized route detail.
- Process:
  The frontend sends the driver-assignment request, reloads the route detail, and refreshes the driver recommendation list after assignment succeeds.
- Output:
  The Route Detail page reflects the finalized route together with the current driver assignment state.

Why this snippet is enough:

- Menunjukkan bahwa `RouteDetail.jsx` bukan hanya viewer, tetapi juga dispatch page.
- Menunjukkan hubungan route detail dengan driver assignment.
- Cocok langsung dengan evidence `Route detail page`.

## Code Snippet A.4.3 Route Monitoring Page Data Loading

Source:

- `frontend/src/pages/admin/RouteMonitoring.jsx`

Suggested title in report:

- `Code Snippet A.4.3 Route Monitoring Page Data Loading`

```jsx
const loadMonitoring = useCallback(async ({ silent = false } = {}) => {
  if (silent) {
    setRefreshing(true)
  } else {
    setLoading(true)
  }
  setError("")

  try {
    const result = await getRouteMonitoring(selectedServiceDate || undefined)
    setPayload(result)
  } catch (err) {
    setError(
      err.message ||
        t("monitoring.load_error", "Failed to load route monitoring data.")
    )
  } finally {
    setLoading(false)
    setRefreshing(false)
  }
}, [selectedServiceDate, t])

useEffect(() => {
  void loadMonitoring()
}, [loadMonitoring])
```

Code Explanation:

- Purpose:
  This code loads the route monitoring data displayed after route generation and assignment.
- Input:
  Selected service date and route-monitoring data requested from the monitoring API.
- Process:
  The page requests route monitoring payloads for the selected date, stores the result in page state, and reloads the monitoring table when the date context changes.
- Output:
  The Route Monitoring page displays route status, assignment state, and route execution summaries for operational review.

Why this snippet is enough:

- Menunjukkan fungsi inti `RouteMonitoring.jsx`.
- Menunjukkan bahwa monitoring page membaca data pasca-route generation.
- Cocok langsung dengan evidence `Route monitoring page`.

## Code Snippet A.4.4 Protected Route API Router

Source:

- `backend/app/api/route.py`

Suggested title in report:

- `Code Snippet A.4.4 Protected Route API Router`

```python
def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.post("/optimization/run")
def run_optimization(
    payload: OptimizationRunRequest,
    user=Depends(operations_only),
):
    return {
        "data": create_optimization_run(
            service_date=payload.service_date,
            trigger_type=payload.trigger_type,
            job_codes=payload.job_codes,
            force_run=payload.force_run,
        )
    }

@router.post("/optimization/runs/{run_id}/clusters/generate")
def generate_clusters(run_id: str, user=Depends(operations_only)):
    return {"data": generate_clusters_for_run(run_id)}

@router.post("/optimization/runs/{run_id}/optimize")
def execute_optimization(run_id: str, user=Depends(operations_only)):
    return {"data": optimize_run(run_id)}

@router.get("/routes/{route_id}")
def get_route(route_id: str, user=Depends(operations_only)):
    return {"data": get_route_detail(route_id)}
```

Code Explanation:

- Purpose:
  This code exposes the protected backend endpoints used by the route optimization workflow.
- Input:
  Authenticated operational-admin requests together with service-date parameters, job codes, run identifiers, and route identifiers.
- Process:
  The backend validates the role, creates optimization runs, triggers cluster generation, starts optimization processing, and loads route detail when requested.
- Output:
  Structured route-planning responses are returned to the admin route pages.

Why this snippet is enough:

- Menunjukkan bahwa route module punya protected API sendiri.
- Menunjukkan create-run, generate-cluster, optimize, dan route-detail flow.
- Cocok langsung dengan evidence `Route API router`.

## Code Snippet A.4.5 Optimization Service Layer

Source:

- `backend/app/services/optimization_service.py`

Suggested title in report:

- `Code Snippet A.4.5 Optimization Service Layer`

```python
def create_optimization_run(service_date: str, trigger_type: str, job_codes: list[str], force_run: bool):
    started_at = _now()
    run_code = f"RUN-{service_date}-{trigger_type.upper()}-{started_at.strftime('%H%M%S')}"
    jobs = _fetch_jobs_for_run(service_date, job_codes)
    vehicles = _fetch_active_vehicles()
    depot = _fetch_primary_depot()

    run_record = (
        supabase_admin.table("optimization_runs")
        .insert(
            {
                "run_code": run_code,
                "trigger_type": trigger_type,
                "run_status": "queued",
                "service_date": service_date,
                "total_jobs": len(jobs),
                "total_clusters": 0,
                "total_routes": 0,
                "started_at": started_at.isoformat(),
            }
        )
        .execute()
        .data[0]
    )

    _insert_rows_in_chunks(
        "optimization_run_jobs",
        [
            {
                "optimization_run_id": run_record["id"],
                "pickup_job_id": job["id"],
            }
            for job in jobs
        ],
    )

    return {
        "run_id": run_code,
        "db_run_id": run_record["id"],
        "run_code": run_code,
        "status": "queued",
        "service_date": service_date,
        "total_jobs": len(jobs),
        "depot": depot,
        "vehicles": vehicles,
    }
```

Code Explanation:

- Purpose:
  This code creates the parent optimization run used by the route-processing pipeline.
- Input:
  Service date, trigger type, selected pickup jobs, and the current operational depot and vehicle context.
- Process:
  The backend creates a run record, binds the selected pickup jobs to that run, and prepares the run context used in the next cluster and route-processing stages.
- Output:
  A queued optimization run is created and persisted as the main parent record for further route optimization.

Why this snippet is enough:

- Menunjukkan peran nyata `optimization_service.py`.
- Menunjukkan persistence ke `optimization_runs` dan `optimization_run_jobs`.
- Cocok langsung dengan evidence `Optimization service layer`.

## Code Snippet A.4.6 Optimization Algorithms

Source:

- `backend/app/services/optimization/algorithms.py`

Suggested title in report:

- `Code Snippet A.4.6 Capacity-Aware Clustering Logic`

```python
def run_kmeans_clustering(jobs: list[dict], vehicles: list[dict], run_id: str):
    if not jobs:
        return []

    sorted_vehicles = sorted(vehicles, key=lambda item: (_vehicle_capacity(item), item.get("vehicle_code") or ""), reverse=True)
    cluster_count = min(len(sorted_vehicles), len(jobs))
    coordinate_jobs = [job for job in jobs if job.get("has_coordinates")]

    if coordinate_jobs:
        initial_groups, centroids = _run_raw_kmeans(coordinate_jobs, cluster_count)
    else:
        initial_groups = [[] for _ in range(cluster_count)]
        centroids = [(0.0, 0.0)] * cluster_count

    cluster_shells = []
    for index in range(cluster_count):
        cluster_shells.append(
            {
                "cluster_id": f"{run_id}-CL-{index + 1:03d}",
                "cluster_code": f"CL-{index + 1:03d}",
                "jobs": list(initial_groups[index]) if index < len(initial_groups) else [],
                "centroid": centroids[index] if index < len(centroids) else (0.0, 0.0),
                "vehicle": None,
                "area_label": "Unassigned Area",
            }
        )

    _rebalance_clusters_for_capacity(cluster_shells)
    _rebalance_clusters_for_size_and_capacity(cluster_shells)
    _merge_small_clusters(cluster_shells)
```

Code Explanation:

- Purpose:
  This code implements the clustering stage used before route ordering is executed.
- Input:
  Pickup jobs with coordinate data, active vehicles, and the optimization run identifier.
- Process:
  The algorithm determines the cluster count from available vehicles, builds initial coordinate-based clusters, then rebalances the cluster shells for capacity and size constraints before final route creation.
- Output:
  Capacity-aware operational clusters are produced as the input for the routing stage.

Why this snippet is enough:

- Menunjukkan fungsi utama `optimization/algorithms.py`.
- Menunjukkan bahwa cluster tidak dibuat sembarang, tetapi mempertimbangkan vehicle capacity.
- Cocok langsung dengan evidence `Optimization algorithms`.

## Code Snippet A.4.7 Route Runtime Service

Source:

- `backend/app/services/route_runtime.py`

Suggested title in report:

- `Code Snippet A.4.7 Travel Matrix and Geometry Runtime Logic`

```python
def build_travel_matrices(depot: dict, jobs: list[dict]):
    fallback = _build_haversine_travel_matrices(depot, jobs)

    if ROUTE_TRAVEL_MATRIX_MODE != "osrm" or not OSRM_BASE_URL:
        return fallback

    coordinate_pairs = [
        f"{point['longitude']},{point['latitude']}"
        for point in [
            {"latitude": depot["latitude"], "longitude": depot["longitude"]},
            *[
                {"latitude": job["latitude"], "longitude": job["longitude"]}
                for job in jobs
            ],
        ]
        if _valid_coordinate(point.get("latitude"), point.get("longitude"))
    ]

    if len(coordinate_pairs) < 2:
        return fallback

    try:
        with httpx.Client(timeout=OSRM_TIMEOUT_SECONDS) as client:
            response = client.get(
                f"{OSRM_BASE_URL}/table/v1/{OSRM_PROFILE}/{';'.join(coordinate_pairs)}?annotations=distance,duration"
            )
            response.raise_for_status()
            payload = response.json()
    except Exception:
        return fallback

    raw_distances = payload.get("distances") or []
    raw_durations = payload.get("durations") or []
    if not raw_distances or not raw_durations:
        return fallback

    return {
        "source": "osrm_table",
        "objective": "duration_min",
        "distance_matrix": [[round(_safe_float(value) / 1000, 4) for value in row] for row in raw_distances],
        "duration_matrix": [[round(_safe_float(value) / 60, 4) for value in row] for row in raw_durations],
        "objective_matrix": [[round(_safe_float(value) / 60, 4) for value in row] for row in raw_durations],
        "supports_road_network": True,
    }
```

Code Explanation:

- Purpose:
  This code builds the travel-cost matrix used by the route-optimization runtime.
- Input:
  Depot coordinates, pickup-job coordinates, runtime configuration, and optional OSRM service availability.
- Process:
  The runtime first prepares a haversine fallback matrix, then attempts to request an OSRM road-network matrix. If OSRM is unavailable or invalid, the system safely falls back to the haversine-based matrix.
- Output:
  A distance-duration matrix is returned for the optimization engine together with the information source used to build it.

Why this snippet is enough:

- Menunjukkan peran utama `route_runtime.py`.
- Menunjukkan OSRM usage dan fallback behavior.
- Cocok langsung dengan evidence `Route runtime service`.

## Code Snippet A.4.8 Route Service Layer

Source:

- `backend/app/services/route_service.py`

Suggested title in report:

- `Code Snippet A.4.8 Route Assignment and Monitoring Support`

```python
def assign_route_to_driver(route_id: str, driver_id: str):
    route = _get_route_record(route_id)
    driver = _get_driver_record_by_id(driver_id)

    _ensure_driver_has_no_other_active_route(driver["id"], route["id"])

    assigned_at = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": driver["id"],
                "route_status": "pending_driver_confirmation",
                "updated_at": assigned_at,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "pending")
    _upsert_route_execution(route["id"], "pending")

    return {
        "route_id": route["id"],
        "route_code": route.get("route_code"),
        "driver_id": driver["id"],
        "driver_code": driver.get("driver_code"),
        "message": "Route assigned to driver",
    }

def get_route_driver_recommendations(route_id: str):
    route = _get_route_record(route_id)
    run = _fetch_single(
        "optimization_runs",
        [("eq", "id", route["optimization_run_id"])],
        select_query="id,service_date",
    )
    service_date = str(run.get("service_date")) if run and run.get("service_date") else None
```

Code Explanation:

- Purpose:
  This code connects optimized route results to dispatch and downstream execution support.
- Input:
  Route identifier, selected driver identifier, and optimization-run context used to calculate assignment recommendations.
- Process:
  The service validates assignment rules, stores the assigned driver in the route record, updates route execution status, and prepares driver recommendation data using the optimization-run context.
- Output:
  The route becomes ready for driver confirmation and can be monitored as part of the dispatch workflow.

Why this snippet is enough:

- Menunjukkan peran `route_service.py` setelah optimization result sudah jadi.
- Menunjukkan assignment + monitoring linkage.
- Cocok langsung dengan evidence `Route service layer`.

## Code Snippet A.4.9 Route Foundation Migration

Source:

- `backend/db/migrations/003_create_route_foundation.sql`

Suggested title in report:

- `Code Snippet A.4.9 Route Foundation Schema`

```sql
create table if not exists optimization_runs (
    id uuid primary key default gen_random_uuid(),
    run_code text not null unique,
    trigger_type text not null,
    run_status text not null default 'queued',
    service_date date not null,
    total_jobs integer not null default 0,
    total_clusters integer not null default 0,
    total_routes integer not null default 0,
    started_at timestamptz,
    finished_at timestamptz
);

create table if not exists optimization_run_jobs (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    pickup_job_id uuid not null references pickup_jobs(id) on delete cascade
);

create table if not exists clusters (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    cluster_code text not null unique,
    vehicle_id uuid references vehicles(id) on delete set null
);

create table if not exists routes (
    id uuid primary key default gen_random_uuid(),
    optimization_run_id uuid not null references optimization_runs(id) on delete cascade,
    cluster_id uuid references clusters(id) on delete set null,
    route_code text not null unique,
    driver_id uuid references drivers(id) on delete set null,
    route_status text not null default 'optimized'
);

create table if not exists route_stops (
    id uuid primary key default gen_random_uuid(),
    route_id uuid not null references routes(id) on delete cascade,
    pickup_job_id uuid not null references pickup_jobs(id) on delete cascade,
    stop_order integer not null,
    stop_status text not null default 'pending'
);
```

Code Explanation:

- Purpose:
  This migration defines the persistent schema used by the route optimization pipeline.
- Input:
  Route-processing requirements derived from optimization runs, clusters, routes, and route-stop execution structure.
- Process:
  The migration creates the main relational tables that store optimization runs, run-job associations, clusters, routes, and ordered route stops.
- Output:
  The database gains the route-related structure needed to persist route optimization and dispatch results across the system.

Why this snippet is enough:

- Menunjukkan persistence layer untuk A.4.
- Menunjukkan hubungan antar tabel inti route module.
- Cocok langsung dengan evidence `Route foundation migration`.

## Recommendation for A.4 Body

Kalau mau tetap padat, gunakan hanya `5-6` snippet berikut di body utama:

1. `Code Snippet A.4.1 Route Optimization Page Actions`
2. `Code Snippet A.4.2 Route Detail Page Actions`
3. `Code Snippet A.4.4 Protected Route API Router`
4. `Code Snippet A.4.5 Optimization Service Layer`
5. `Code Snippet A.4.7 Route Runtime Service`
6. `Code Snippet A.4.8 Route Service Layer`

`RouteMonitoring.jsx`, `optimization/algorithms.py`, dan migration SQL bisa dipakai sebagai snippet tambahan kalau kamu ingin memperkuat monitoring, clustering logic, atau persistence evidence.

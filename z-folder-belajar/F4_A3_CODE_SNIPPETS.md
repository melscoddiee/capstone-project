# F4 A.3 Code Snippets

Catatan ini disiapkan untuk membantu penulisan `A.3 Admin Operational Module Implementation`.

Prinsip pemakaian:

- Gunakan snippet ini di **body laporan utama**.
- Jangan tempel full file source code ke laporan utama.
- Semua snippet di bawah diambil dari **kode asli project** dan dipotong hanya pada bagian yang relevan untuk menjelaskan admin operational module.
- Setelah setiap snippet, tambahkan `Purpose`, `Input`, `Process`, dan `Output` di laporan.
- Tidak semua file di `Implementation Evidence` harus muncul sebagai snippet. Evidence table boleh lebih luas, sedangkan snippet dipilih hanya untuk bagian yang paling representatif.

## Code Snippet A.3.1 Admin Operational Route Mapping

Source:

- `frontend/src/routes/AppRoutes.jsx`

Suggested title in report:

- `Code Snippet A.3.1 Admin Operational Route Mapping`

```jsx
<Route
  path="/admin/dashboard"
  element={
    <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
      <RouteModuleScopeGate user={user}>
        <AdminDashboard />
      </RouteModuleScopeGate>
    </ProtectedRoute>
  }
/>
<Route
  path="/admin/pickup"
  element={
    <ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}>
      <RouteModuleScopeGate user={user}>
        <PickupData />
      </RouteModuleScopeGate>
    </ProtectedRoute>
  }
/>
<Route path="/admin/driver" element={<ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}><DriverManagement /></ProtectedRoute>} />
<Route path="/admin/vehicle" element={<ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}><VehicleManagement /></ProtectedRoute>} />
<Route path="/admin/pickup-nodes" element={<ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}><PickupNodes /></ProtectedRoute>} />
<Route path="/admin/pickup-schedules" element={<ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}><PickupSchedules /></ProtectedRoute>} />
<Route path="/admin/depots" element={<ProtectedRoute user={user} loading={loading} allowedRoles={operationsRoles}><DepotManagement /></ProtectedRoute>} />
```

Code Explanation:

- Purpose:
  This code maps the protected admin operational pages used in the operational workspace.
- Input:
  Authenticated user state, loading state, and allowed operational-role configuration.
- Process:
  The frontend registers the dashboard, pickup, and resource-management pages under protected admin routes so only operational administrators can access them.
- Output:
  The admin operational workspace is exposed through dedicated pages for dashboard, pickup preparation, and resource master-data management.

Why this snippet is enough:

- Menunjukkan bahwa halaman-halaman A.3 memang terhubung sebagai satu workspace admin operational.
- Cocok dengan evidence `AppRoutes.jsx`.
- Membantu pembaca melihat batas A.3 sebelum masuk ke route optimization.

## Code Snippet A.3.2 Admin Dashboard Operational Overview

Source:

- `frontend/src/pages/admin/Dashboard.jsx`

Suggested title in report:

- `Code Snippet A.3.2 Admin Dashboard Data Loading`

```jsx
const loadDashboard = useCallback(async ({ silent = false } = {}) => {
  if (silent) {
    setRefreshing(true)
  } else {
    setLoading(true)
  }
  setError("")

  try {
    const [pickupResult, statusResult, monitoringResult] = await Promise.all([
      getPickupJobs(),
      getOptimizationStatus(),
      getRouteMonitoring(),
    ])

    setPickupRows(pickupResult || [])
    setOptimizationStatus(statusResult)
    setMonitoringPayload(monitoringResult)
  } catch (err) {
    setError(
      err.message ||
        t("dashboard.load_error", "Failed to load operational dashboard.")
    )
  } finally {
    setLoading(false)
    setRefreshing(false)
  }
}, [t])
```

Code Explanation:

- Purpose:
  This code loads the main operational data required by the admin dashboard.
- Input:
  Pickup-job data, optimization status data, and route-monitoring data requested from the frontend API layer.
- Process:
  The dashboard sends parallel requests to the pickup, optimization, and monitoring endpoints, then stores the returned results in the local page state so they can be rendered as operational summaries.
- Output:
  The admin dashboard displays an aggregated overview of current pickup readiness, optimization progress, and route execution status.

Why this snippet is enough:

- Menunjukkan bahwa dashboard admin bukan halaman statis.
- Menunjukkan integrasi pickup, optimization, dan monitoring dalam satu workspace.
- Menunjukkan peran dashboard sebagai operational overview page.

## Code Snippet A.3.3 Resource Management Backend Endpoints

Source:

- `backend/app/api/resources.py`

Suggested title in report:

- `Code Snippet A.3.3 Protected Resource Management Endpoints`

```python
def admin_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.get("/depots")
def get_depots(user=Depends(admin_only)):
    return {"data": list_depots()}

@router.get("/vehicles")
def get_vehicles(user=Depends(admin_only)):
    return {"data": list_vehicles()}

@router.post("/vehicles")
def post_vehicle(payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": create_vehicle(payload)}

@router.put("/vehicles/{row_id}")
def put_vehicle(row_id: str, payload: dict = Body(...), user=Depends(admin_only)):
    return {"data": update_vehicle(row_id, payload)}

@router.put("/vehicles/{row_id}/toggle-active")
def put_vehicle_toggle(row_id: str, user=Depends(admin_only)):
    return {"data": toggle_vehicle_active(row_id)}

@router.get("/drivers")
def get_drivers(user=Depends(admin_only)):
    return {"data": list_drivers()}

@router.get("/pickup-nodes")
def get_pickup_nodes(user=Depends(admin_only)):
    return {"data": list_pickup_nodes()}

@router.get("/pickup-schedules")
def get_pickup_schedules(user=Depends(admin_only)):
    return {"data": list_pickup_schedules()}
```

Code Explanation:

- Purpose:
  This code exposes protected backend endpoints for operational master-data management.
- Input:
  Authenticated admin request together with optional create or update payloads.
- Process:
  The backend first validates that the requesting user belongs to the operational admin role group. After the access check succeeds, the endpoint lists, creates, updates, or toggles the active status of operational resource records.
- Output:
  Structured master-data records are returned or updated for use in the admin operational workspace.

Why this snippet is enough:

- Menunjukkan bahwa resource management dilindungi oleh role guard.
- Menunjukkan adanya CRUD-style operations untuk data operasional.
- Menunjukkan bahwa kendaraan, driver, node, dan schedule dikelola dari satu backend module.

## Code Snippet A.3.3A Resource Service Layer Example

Source:

- `backend/app/services/resource_service.py`

Suggested title in report:

- `Code Snippet A.3.3A Resource Service Layer Example`

```python
def list_vehicles():
    vehicles = _fetch_all_rows("vehicles", order_by="vehicle_code")
    depots = _fetch_all_rows("depots", "id,depot_code,name")
    depot_map = {item["id"]: item for item in depots}

    serialized = []
    for item in vehicles:
        depot = depot_map.get(item.get("depot_id"))
        serialized.append(
            {
                **item,
                "depot_name": depot["name"] if depot else "-",
                "depot_code_ref": depot["depot_code"] if depot else "-",
            }
        )

    return serialized

def list_drivers():
    drivers = sync_driver_master_records()
    vehicles = _fetch_all_rows("vehicles", "id,vehicle_code")
    vehicle_map = {item["id"]: item["vehicle_code"] for item in vehicles}

    return [
        {
            **item,
            "default_vehicle_code": vehicle_map.get(item.get("default_vehicle_id"), "-"),
        }
        for item in drivers
    ]

def list_pickup_schedules():
    schedules = _fetch_all_rows("pickup_node_schedules", order_by="pickup_day")
    nodes = _fetch_all_rows("pickup_nodes", "id,node_code,node_name,service_area")
    node_map = {str(item["id"]): item for item in nodes}
```

Code Explanation:

- Purpose:
  This code implements the resource service layer that prepares operational master-data before it is returned to the admin pages.
- Input:
  Raw rows from vehicles, depots, drivers, pickup nodes, and pickup schedules tables.
- Process:
  The service layer fetches raw records from multiple tables, synchronizes approved driver master records when needed, enriches vehicle rows with depot references, enriches driver rows with assigned vehicle codes, and links pickup schedules to pickup-node metadata.
- Output:
  The admin pages receive structured operational records that are more readable and ready to display without repeating relational lookup logic in the frontend.

Why this snippet is enough:

- Menunjukkan peran nyata `resource_service.py`, bukan hanya sebagai file helper.
- Menunjukkan enrichment logic untuk vehicles, drivers, dan pickup schedules.
- Cocok langsung dengan evidence `Resource service layer`.

## Code Snippet A.3.4 Resource Management Interface Example

Source:

- `frontend/src/pages/admin/VehicleManagement.jsx`

Suggested title in report:

- `Code Snippet A.3.4 Vehicle Management Interface Configuration`

```jsx
export default function VehicleManagementPage() {
  const { t, language } = usePreferences()
  const locale = language === "id" ? "id-ID" : "en-US"

  const loadContext = useCallback(async () => ({
    depotOptions: await getDepotOptions(),
  }), [])

  return (
    <ResourceDataPage
      title={t("resource.vehicle_title", "Vehicle Management")}
      description={t(
        "resource.vehicle_desc",
        "Vehicle master data including capacity, vehicle status, and home depot used as the main reference for route optimization."
      )}
      fetcher={getVehicles}
      loadContext={loadContext}
      createAction={createVehicle}
      updateAction={updateVehicle}
      toggleActiveAction={toggleVehicleActive}
      createLabel={t("resource.vehicle_add", "Add Vehicle")}
    />
  )
}
```

Code Explanation:

- Purpose:
  This code implements one example of the admin master-data interface, namely vehicle management.
- Input:
  Vehicle records and depot option data loaded through the frontend resource API layer.
- Process:
  The page configures a reusable `ResourceDataPage` component, binds the vehicle fetch, create, update, and toggle actions, and supplies the supporting depot selection context.
- Output:
  The admin can manage fleet records through a structured operational interface without directly editing database records.

Why this snippet is enough:

- Menunjukkan representasi UI untuk master-data operasional.
- Menunjukkan hubungan antara frontend resource page dan backend resource API.
- Menjadi contoh yang bisa mewakili halaman resource lain seperti depot, node, dan schedule.

Resource pages covered by the same pattern:

- `frontend/src/pages/admin/DriverManagement.jsx`
- `frontend/src/pages/admin/DepotManagement.jsx`
- `frontend/src/pages/admin/PickupNodes.jsx`
- `frontend/src/pages/admin/PickupSchedules.jsx`

Catatan:

- Keempat page di atas mengikuti pola resource-management yang sama dengan `VehicleManagement.jsx`.
- Karena struktur implementasinya serupa, cukup satu page dijadikan snippet utama di body laporan, sedangkan page lain tetap dicantumkan di `Implementation Evidence`.
- Jika dosen meminta bukti yang lebih eksplisit, kamu bisa menyebutkan bahwa `VehicleManagement.jsx` is used as the representative frontend snippet for the operational master-data pages.

Explicit page purposes:

- `frontend/src/pages/admin/DriverManagement.jsx`
  Supports driver master-data review and operational readiness.
- `frontend/src/pages/admin/DepotManagement.jsx`
  Supports depot reference management for operational planning.
- `frontend/src/pages/admin/PickupNodes.jsx`
  Supports service-point and node reference management.
- `frontend/src/pages/admin/PickupSchedules.jsx`
  Supports schedule maintenance used for pickup-job generation.

## Code Snippet A.3.5 Pickup Batch Management Endpoints

Source:

- `backend/app/api/pickup.py`

Suggested title in report:

- `Code Snippet A.3.5 Pickup Batch Preparation Endpoints`

```python
def operations_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "admin_operational"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.post("/jobs/send-to-optimization")
def send_pickup_jobs_to_optimization(
    payload: SendToOptimizationRequest,
    user=Depends(operations_only),
):
    return {"data": queue_pickup_jobs(payload.job_codes)}

@router.post("/jobs/validate-batch")
def validate_batch(
    payload: ValidateBatchRequest,
    user=Depends(operations_only),
):
    return {"data": validate_pickup_batch(payload.service_date)}

@router.post("/jobs/generate-batch")
def generate_batch(
    payload: GenerateBatchRequest,
    user=Depends(operations_only),
):
    return {"data": generate_pickup_jobs_for_date(payload.service_date, write=True)}

@router.post("/jobs/regenerate-batch")
def regenerate_batch(
    payload: RegenerateBatchRequest,
    user=Depends(operations_only),
):
    return {"data": regenerate_pickup_jobs_for_date(payload.service_date)}
```

Code Explanation:

- Purpose:
  This code implements the backend workflow used to prepare pickup batches before route optimization.
- Input:
  Service-date requests and selected pickup job codes submitted by the admin.
- Process:
  The backend allows the admin to generate a scheduled pickup batch, validate the generated records, rebuild the batch when necessary, and send selected jobs to the optimization queue.
- Output:
  Pickup-job batches become available and ready for downstream optimization processing.

Why this snippet is enough:

- Menunjukkan bahwa pickup preparation adalah workflow backend tersendiri.
- Menunjukkan generate, validate, regenerate, dan queue actions.
- Menjadi inti pembeda antara A.3 dan A.4.

## Code Snippet A.3.5A Pickup Service Layer Example

Source:

- `backend/app/services/pickup_service.py`

Suggested title in report:

- `Code Snippet A.3.5A Pickup Service Layer Example`

```python
def list_pickup_jobs():
    jobs = _fetch_all_rows("pickup_jobs", order_by="service_date")
    node_map = _build_node_map()

    serialized = []
    for job in jobs:
        node = node_map.get(str(job.get("pickup_node_id")))
        serialized.append(_serialize_pickup_job(job, node))

    serialized.sort(
        key=lambda item: (
            item["service_date"] or "",
            item["created_at"] or "",
            item["job_code"],
        ),
        reverse=True,
    )
    return serialized

def queue_pickup_jobs(job_codes: list[str]):
    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code")
        .in_("job_code", job_codes)
    )
    existing_response = _execute_with_retry(existing_query, "loading pickup jobs for queueing")
    existing_jobs = existing_response.data or []

    update_query = (
        supabase_admin.table("pickup_jobs")
        .update(
            {
                "optimization_status": "waiting",
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        .in_("job_code", job_codes)
    )
    _execute_with_retry(update_query, "queueing pickup jobs")

    return {
        "message": "Pickup jobs queued for optimization",
        "queued_job_codes": job_codes,
        "total_queued": len(job_codes),
    }

def validate_pickup_batch(service_date: str):
    existing_query = (
        supabase_admin.table("pickup_jobs")
        .select("id,job_code,request_status")
        .eq("service_date", service_date)
    )
    existing_jobs = _execute_with_retry(existing_query, "loading pickup batch for validation").data or []
```

Code Explanation:

- Purpose:
  This code implements the pickup service layer used by the Pickup Data page and pickup API endpoints.
- Input:
  Pickup-job rows, service-date filters, pickup job codes, and request-status data loaded from the pickup tables.
- Process:
  The service layer serializes pickup-job rows for frontend display, validates the selected batch by service date, and updates selected pickup jobs into the waiting optimization state before they are sent to the route pipeline.
- Output:
  The admin workspace receives structured pickup-job data together with validated and queued batch states for further processing.

Why this snippet is enough:

- Menunjukkan peran nyata `pickup_service.py`, bukan hanya endpoint helper.
- Menunjukkan bahwa pickup board, validation, dan queueing dikelola di service layer.
- Cocok langsung dengan evidence `Pickup service layer`.

## Code Snippet A.3.6 Pickup Data Page Actions

Source:

- `frontend/src/pages/admin/PickupData.jsx`

Suggested title in report:

- `Code Snippet A.3.6 Pickup Data Page Actions`

```jsx
const filteredRows = useMemo(() => {
  return rows.filter((row) => {
    const matchesServiceDate = !serviceDateFilter || row.service_date === serviceDateFilter
    const matchesStatus = !optimizationStatusFilter || row.optimization_status === optimizationStatusFilter
    return matchesServiceDate && matchesStatus
  })
}, [rows, serviceDateFilter, optimizationStatusFilter])

async function handleSendToOptimization() {
  if (selectedJobCodes.length === 0) {
    setError(
      t(
        "pickup.select_one_waiting",
        "Select at least one pickup job with waiting optimization status."
      )
    )
    setSuccess("")
    return
  }

  setSubmitting(true)
  setError("")
  setSuccess("")

  try {
    const result = await sendPickupJobsToOptimization(selectedJobCodes)
    setSuccess(t("pickup.send_success", "{count} pickup jobs were sent to the optimization queue.", { count: result.total_queued }))
    setSelectedJobCodes([])
    setSuggestedSelection(null)
    await loadPickupJobs()
  } catch (err) {
    setError(err.message || t("pickup.error_send", "Failed to send pickup jobs to optimization"))
  } finally {
    setSubmitting(false)
  }
}

async function handleGenerateBatch() {
  if (!serviceDateInput) {
    setError(t("pickup.pick_service_date", "Pick a service date first."))
    setSuccess("")
    return
  }

  setBatchActionLoading("generate")
  setError("")
  setSuccess("")

  try {
    const result = await generatePickupBatch(serviceDateInput)
    const generatedJobCodes = result.generated_job_codes || []
    await loadPickupJobs(
      generatedJobCodes.length
        ? {
            serviceDate: result.service_date,
            jobCodes: generatedJobCodes,
          }
        : null
    )
  } catch (err) {
    setError(err.message || t("pickup.error_generate", "Failed to generate pickup batch"))
  } finally {
    setBatchActionLoading("")
  }
}
```

Code Explanation:

- Purpose:
  This code implements the main interaction flow of the Pickup Data page in the admin operational workspace.
- Input:
  Pickup-job rows, service-date filters, optimization-status filters, selected pickup job codes, and the service date chosen by the admin.
- Process:
  The page filters pickup-job records for review, validates the current selection, triggers pickup-batch generation, and sends eligible jobs to the optimization queue before reloading the pickup board.
- Output:
  The Pickup Data page allows the admin to review, filter, generate, and forward operational pickup jobs for route planning.

Why this snippet is enough:

- Menunjukkan bahwa `PickupData.jsx` bukan hanya display data, tetapi juga page utama untuk filtering, generation, selection, dan submission.
- Menunjukkan keterhubungan frontend dengan pickup batch API.
- Menunjukkan transisi dari review state ke optimization queue.

## Code Snippet A.3.7 Pickup Job Generation Service

Source:

- `backend/app/services/pickup_generation_service.py`

Suggested title in report:

- `Code Snippet A.3.7 Scheduled Pickup Job Generation Logic`

```python
def generate_pickup_jobs_for_date(service_date_value: str | date, write: bool = True):
    service_date = parse_service_date(service_date_value)
    metadata_by_node_id = load_metadata_by_node_id()
    candidates, skipped, existing_jobs = build_due_candidates(service_date, metadata_by_node_id)

    sequence = next_sequence(existing_jobs)
    now_iso = datetime.now(timezone.utc).isoformat()
    payload = []

    for candidate in candidates:
        payload.append(
            {
                "job_code": build_job_code(service_date, sequence),
                "pickup_node_id": candidate["pickup_node_id"],
                "service_date": service_date.isoformat(),
                "source_type": "scheduled",
                "request_status": "validated",
                "optimization_status": "waiting",
                "priority": "normal",
                "estimated_bag_count": candidate["estimated_bag_count"],
                "notes": candidate["notes"],
                "created_at": now_iso,
                "updated_at": now_iso,
            }
        )
        sequence += 1

    inserted = []
    if write and payload:
        inserted = _insert_rows_in_chunks("pickup_jobs", payload)

    return {
        "service_date": service_date.isoformat(),
        "weekday": service_date.strftime("%A"),
        "metadata_rows": len(metadata_by_node_id),
        "existing_jobs": len(existing_jobs),
        "new_due_jobs": len(payload),
        "generated_job_codes": [row["job_code"] for row in payload],
        "inserted_count": len(inserted),
        "skipped": dict(skipped),
    }
```

Code Explanation:

- Purpose:
  This code generates scheduled pickup-job records for a selected service date.
- Input:
  Target service date together with pickup-node metadata and existing pickup-job records.
- Process:
  The service parses the service date, identifies due pickup candidates, creates a structured payload for each candidate, assigns job codes, and inserts the generated rows into the `pickup_jobs` table when write mode is enabled.
- Output:
  A new batch of scheduled pickup jobs is created and summarized for operational review.

Why this snippet is enough:

- Menunjukkan bagaimana pickup jobs dibentuk dari data operasional.
- Menunjukkan status awal request dan optimization untuk batch baru.
- Menunjukkan bahwa A.3 memang memasok input ke modul optimization.

## Recommendation for A.3 Body

Kalau mau tetap padat, gunakan hanya `4-5` snippet berikut di body utama:

1. `Code Snippet A.3.1 Admin Operational Route Mapping`
2. `Code Snippet A.3.2 Admin Dashboard Operational Overview`
3. `Code Snippet A.3.3 Resource Management Backend Endpoints`
4. `Code Snippet A.3.5 Pickup Batch Management Endpoints`
5. `Code Snippet A.3.6 Pickup Preparation Actions in the Admin UI`

`VehicleManagement.jsx` dan `pickup_generation_service.py` bisa dipakai sebagai snippet tambahan kalau kamu ingin memperkuat bukti UI resource page atau pembentukan pickup batch dari backend.

## Reminder About Missing Pages in Snippet List

Kalau kamu merasa file berikut "belum ada" di snippet:

- `frontend/src/pages/admin/DriverManagement.jsx`
- `frontend/src/pages/admin/DepotManagement.jsx`
- `frontend/src/pages/admin/PickupNodes.jsx`
- `frontend/src/pages/admin/PickupSchedules.jsx`

itu bukan berarti file-file tersebut tidak dipakai.

Penjelasannya:

- file-file tersebut sudah masuk di `Implementation Evidence`,
- route-nya sudah terlihat di `Code Snippet A.3.1 Admin Operational Route Mapping`,
- dan pola implementasi UI-nya sudah diwakili oleh `Code Snippet A.3.4 Resource Management Interface Example`.

Jadi untuk body laporan utama:

- cukup pakai `VehicleManagement.jsx` sebagai representative snippet,
- lalu tetap tulis keempat page lain di evidence table,
- dan tunjukkan salah satu atau dua di screenshot kalau ingin memperkuat bukti visual.

Jika kamu perlu versi copy-paste cepat untuk evidence table:

| Evidence | File / Component | Purpose |
|---|---|---|
| Driver management page | `frontend/src/pages/admin/DriverManagement.jsx` | Supports driver master-data review and operational readiness |
| Depot management page | `frontend/src/pages/admin/DepotManagement.jsx` | Supports depot reference management for operational planning |
| Pickup nodes page | `frontend/src/pages/admin/PickupNodes.jsx` | Supports service-point and node reference management |
| Pickup schedules page | `frontend/src/pages/admin/PickupSchedules.jsx` | Supports schedule maintenance used for pickup-job generation |

## Suggested Note for the Report

You may add this sentence in the report:

> Due to report-length limitations, only representative code snippets are presented in this section. These snippets were selected to demonstrate the main operational preparation logic, while the complete source code remains available in the project repository and supporting appendix.

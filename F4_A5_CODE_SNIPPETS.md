# F4 A.5 Code Snippets

Catatan ini disiapkan untuk membantu penulisan `A.5 Driver Route Execution Implementation`.

Prinsip pemakaian:

- Gunakan snippet ini di **body laporan utama**.
- Jangan tempel full file source code ke laporan utama.
- Semua snippet di bawah diambil dari **kode asli project** dan dipotong hanya pada bagian yang relevan untuk menjelaskan driver route execution module.
- Setelah setiap snippet, tambahkan `Purpose`, `Input`, `Process`, dan `Output` di laporan.

## Code Snippet A.5.1 Protected Driver Execution Endpoints

Source:

- `backend/app/api/driver.py`

Suggested title in report:

- `Code Snippet A.5.1 Protected Driver Execution Endpoints`

```python
def driver_only(user=Depends(get_current_user)):
    if user.get("role") != "driver":
        raise HTTPException(status_code=403, detail="Forbidden")
    return user

@router.get("/me/dashboard")
def get_dashboard(service_date: str | None = None, user=Depends(driver_only)):
    return {"data": get_driver_dashboard(user["id"], service_date=service_date)}

@router.post("/me/routes/{route_id}/start")
def start_route(route_id: str, user=Depends(driver_only)):
    return {"data": start_driver_route(user["id"], route_id)}

@router.post("/me/routes/{route_id}/stops/{stop_id}/complete")
def complete_stop(route_id: str, stop_id: str, payload: CompleteStopRequest, user=Depends(driver_only)):
    return {
        "data": complete_driver_stop(
            user["id"],
            route_id,
            stop_id,
            actual_bag_count=payload.actual_bag_count,
            issue_note=payload.issue_note,
            proof_photo_url=payload.proof_photo_url,
        )
    }

@router.post("/me/routes/{route_id}/location")
def push_driver_location(route_id: str, payload: DriverLocationUpdateRequest, user=Depends(driver_only)):
    return {
        "data": update_driver_location(
            user["id"],
            route_id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            heading=payload.heading,
            speed_kph=payload.speed_kph,
            source=payload.source or "driver_device",
        )
    }
```

Code Explanation:

- Purpose:
  This code exposes the protected backend endpoints used by the driver execution workspace.
- Input:
  Authenticated driver request together with route identifiers, stop identifiers, and execution payload data.
- Process:
  The backend validates the driver role, loads the driver dashboard, starts a route, confirms stop completion, and stores route-location updates during execution.
- Output:
  Updated execution data is returned so the driver dashboard and monitoring modules can reflect current route progress.

Why this snippet is enough:

- Menunjukkan bahwa A.5 punya protected execution API khusus driver.
- Menunjukkan action inti driver: dashboard, start route, complete stop, dan update location.
- Menjadi pintu masuk paling jelas untuk modul driver execution.

## Code Snippet A.5.2 Route Start and Stop Completion Logic

Source:

- `backend/app/services/route_service.py`

Suggested title in report:

- `Code Snippet A.5.2 Route Start and Stop Completion Logic`

```python
def start_driver_route(profile_id: str, route_id: str):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("driver_id") != driver["id"]:
        raise HTTPException(status_code=403, detail="This route is not assigned to the current driver")

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "route_status": "in_progress",
                "confirmed_at": now_iso,
                "dispatched_at": route.get("dispatched_at") or now_iso,
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "confirmed", confirmed_at=now_iso)
    _upsert_route_execution(route["id"], "in_progress", started_at=now_iso)

    return _build_driver_dashboard_payload(driver)

def complete_driver_stop(
    profile_id: str,
    route_id: str,
    stop_id: str,
    *,
    actual_bag_count: int | None = None,
    issue_note: str | None = None,
    proof_photo_url: str | None = None,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)

    if route.get("route_status") in {"pending_driver_confirmation", "confirmed"}:
        start_driver_route(profile_id, route["id"])

    now_iso = _now_iso()
    (
        supabase_admin.table("route_stops")
        .update({"stop_status": "completed", "updated_at": now_iso})
        .eq("id", stop_id)
        .execute()
    )
    _upsert_stop_execution(
        stop_id,
        actual_bag_count=actual_bag_count,
        issue_note=issue_note,
        proof_photo_url=proof_photo_url,
    )

    return _build_driver_dashboard_payload(driver)
```

Code Explanation:

- Purpose:
  This code implements the transition from planned route data into confirmed field execution.
- Input:
  Driver profile identifier, route identifier, stop identifier, and optional stop-completion evidence data.
- Process:
  The backend checks that the route belongs to the current driver, changes the route state into active execution, stores driver confirmation, marks route stops as completed, and records execution evidence for each stop.
- Output:
  The updated dashboard payload is returned with the latest route and stop progress.

Why this snippet is enough:

- Menunjukkan perubahan status route dari assignment ke execution.
- Menunjukkan bahwa stop completion menyimpan actual execution evidence.
- Menjadi bukti inti bahwa A.5 bukan hanya tampilan UI, tetapi juga update data operasional.

## Code Snippet A.5.3 Route Rejection and Interruption Logic

Source:

- `backend/app/services/route_service.py`

Suggested title in report:

- `Code Snippet A.5.3 Route Rejection and Interruption Logic`

```python
def reject_driver_route(
    profile_id: str,
    route_id: str,
    *,
    reason: str,
    issue_type: str | None = None,
    evidence_photo_urls: list[str] | None = None,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)
    clean_reason = (reason or "").strip()

    if route.get("route_status") == "in_progress":
        return interrupt_driver_route(
            profile_id,
            route["id"],
            reason=clean_reason,
            issue_type=issue_type or "driver_cannot_continue",
            evidence_photo_urls=evidence_photo_urls,
        )

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": None,
                "route_status": "optimized",
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "rejected", rejection_reason=clean_reason)
    _upsert_route_execution(route["id"], "reassignment_needed")
    _insert_route_issue(
        route["id"],
        driver,
        issue_type or "driver_rejected_route",
        "medium",
        clean_reason,
        evidence_photo_urls=evidence_photo_urls,
    )

    return _build_driver_dashboard_payload(driver)

def interrupt_driver_route(
    profile_id: str,
    route_id: str,
    *,
    reason: str,
    issue_type: str | None = None,
    evidence_photo_urls: list[str] | None = None,
):
    driver = _get_driver_record_by_profile(profile_id)
    route = _get_route_record(route_id)
    clean_reason = (reason or "").strip()

    now_iso = _now_iso()
    (
        supabase_admin.table("routes")
        .update(
            {
                "driver_id": None,
                "route_status": "optimized",
                "updated_at": now_iso,
            }
        )
        .eq("id", route["id"])
        .execute()
    )
    _upsert_driver_confirmation(route["id"], driver["id"], "interrupted", rejection_reason=clean_reason)
    _upsert_route_execution(route["id"], "interrupted")
    _insert_route_issue(
        route["id"],
        driver,
        issue_type or "driver_emergency_stop",
        "high",
        clean_reason,
        evidence_photo_urls=evidence_photo_urls,
    )

    return _build_driver_dashboard_payload(driver)
```

Code Explanation:

- Purpose:
  This code handles execution exceptions when a driver rejects an assignment or interrupts a route in progress.
- Input:
  Driver identity, route identifier, reason text, issue type, and evidence photo URLs.
- Process:
  The backend resets the route for reassignment, stores the rejection or interruption status, records execution-state changes, and logs the issue together with the supporting evidence.
- Output:
  The route becomes visible again for reassignment and the updated execution state is returned to the driver workspace.

Why this snippet is enough:

- Menunjukkan bahwa route exception ditangani secara terstruktur.
- Menunjukkan evidence logging dan reassignment state.
- Sangat representatif untuk membedakan A.5 dari sekadar route viewing.

## Code Snippet A.5.4 Driver Route Actions in the Frontend

Source:

- `frontend/src/pages/driver/DriverDasboard.jsx`

Suggested title in report:

- `Code Snippet A.5.4 Driver Route Actions in the Frontend`

```jsx
const handleStartRoute = useCallback(async () => {
  if (!activeRoute?.route_id) return

  setSubmitting("start")
  setError("")
  setNotice("")

  try {
    await startAssignedRoute(activeRoute.route_id)
    await refreshDashboardData()
    setDismissedAssignmentRouteId(activeRoute.route_id)
    setNotice(t("driver.notice_started", "Route started. Stay safe and follow the planned stop order."))
  } catch (err) {
    setError(err.message || t("driver.error_start", "Failed to start route"))
  } finally {
    setSubmitting("")
  }
}, [activeRoute?.route_id, refreshDashboardData, t])

const handleConfirmPickup = useCallback(async (payload = {}) => {
  if (!activeRoute?.route_id || !nextStop?.stop_id) return

  const { proofFiles = [], ...restPayload } = payload
  const uploadedPhotoUrls = await uploadRouteEvidence({
    files: proofFiles,
    category: "stop-completion",
    stopId: nextStop.stop_id,
  })

  await completeAssignedStop(activeRoute.route_id, nextStop.stop_id, {
    ...restPayload,
    proof_photo_url: uploadedPhotoUrls[0] || null,
  })
  await refreshDashboardData()
  setCompletionOpen(false)
}, [activeRoute?.route_id, nextStop?.stop_id, refreshDashboardData, uploadRouteEvidence])

async function handleIssueSubmit(payload) {
  if (!activeRoute?.route_id) return

  const { evidenceFiles = [], ...issuePayload } = payload
  const uploadedPhotoUrls = await uploadRouteEvidence({
    files: evidenceFiles,
    category: issueMode === "interrupt" ? "route-interruption" : "route-rejection",
    stopId: nextStop?.stop_id || "general",
  })

  if (issueMode === "interrupt") {
    await interruptAssignedRoute(activeRoute.route_id, {
      ...issuePayload,
      evidence_photo_urls: uploadedPhotoUrls,
    })
  } else {
    await rejectAssignedRoute(activeRoute.route_id, {
      ...issuePayload,
      evidence_photo_urls: uploadedPhotoUrls,
    })
  }

  await refreshDashboardData()
}
```

Code Explanation:

- Purpose:
  This code represents the main execution actions performed by the driver on the frontend workspace.
- Input:
  Route identifiers, next-stop identifiers, stop-completion data, and issue-report evidence files.
- Process:
  The driver interface triggers route start, uploads proof photos, confirms pickup completion, submits route rejection or interruption, and refreshes the dashboard after each successful action.
- Output:
  The frontend remains synchronized with the latest route execution state and displays updated progress to the driver.

Why this snippet is enough:

- Menunjukkan real driver actions dari sisi UI.
- Menunjukkan linkage antara upload photo evidence dan backend execution calls.
- Sangat cocok sebagai bukti bahwa driver workspace benar-benar operasional.

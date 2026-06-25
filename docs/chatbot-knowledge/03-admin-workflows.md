# Admin Workflows

This file explains admin-facing workflows that exist in the current codebase.

## Pickup Data Workflow

Keywords: pickup jobs, pickup data, generate batch, validate batch, reset batch, send to optimization, service date.

Pickup jobs are operational pickup tasks for a specific `service_date`.

Admin/procurement operations can:

- List pickup jobs.
- View pickup job detail.
- Generate pickup jobs for a service date.
- Regenerate pickup jobs for a service date.
- Validate pickup batch.
- Reset pickup batch.
- Send selected pickup jobs to route optimization.

Step-by-step guidance:

1. Open Pickup Data.
2. Choose or inspect the relevant service date.
3. Generate pickup jobs if none exist for that date.
4. Validate the pickup batch.
5. Review pickup job data, including location and status.
6. Send valid jobs to optimization.
7. Continue to Route Optimization.

Indonesian: Jika tidak ada data rute, biasanya cek dulu pickup job untuk service date tersebut. Job harus dibuat/divalidasi dan dikirim ke optimization.

## Resource Management Workflow

Keywords: depots, vehicles, drivers, pickup nodes, pickup schedules, resource management.

Admin can manage these operational resources:

- Depots.
- Vehicles.
- Drivers.
- Pickup nodes.
- Pickup schedules.

Available actions:

- List resources.
- Create depots, vehicles, pickup nodes, and pickup schedules.
- Update resources.
- Toggle active/inactive status.
- Update driver records.
- Toggle driver status.

Why resources matter:

- Depots provide start/end route coordinates.
- Vehicles provide capacity and vehicle assignment.
- Drivers receive route assignments.
- Pickup nodes provide customer/location coordinates.
- Pickup schedules help generate pickup jobs.

Common checks before route optimization:

- At least one depot exists and has valid coordinates.
- Vehicles exist and are active/usable.
- Pickup nodes exist and have valid coordinates.
- Pickup schedules are active.
- Drivers are approved/synced and active if routes need assignment.

## Route Optimization Workflow

Keywords: route optimization, service date, optimization run, clusters, route detail, assign driver, OSRM.

Admin/procurement operations can:

- Check optimization status.
- Create optimization run.
- Load optimization run by service date.
- Generate clusters.
- Run route optimization.
- Adjust clusters.
- View route detail.
- Assign driver.
- View driver recommendations.

Step-by-step guidance:

1. Open Route Optimization.
2. Select the service date.
3. Create or load an optimization run for that date.
4. Generate clusters.
5. Review cluster map and cluster summary.
6. Run route optimization.
7. Review generated routes.
8. Open a route detail page.
9. Assign an active driver to the route.
10. Move to route monitoring once routes are assigned/executing.

### Route Optimization Workflow Panel And Scheduler

The Route Optimization page has a workflow panel that starts with the selected `service_date`.

The workflow panel shows:

- Current Run: current optimization run code and status, or "No active run".
- Scheduler: the next scheduled run time from `optimizationStatus.next_run_at`.
- Batch window: shown as "Every X minutes" from `optimizationStatus.batch_window_minutes`.
- Step 1 Select Service Date.
- Validate Batch if draft jobs still exist.
- Generate Clusters.
- Run Optimization.
- Review/route output after the run exists.

Important: "Scheduler" on this page is an operational status display. It tells when the next automatic/batch window is expected; it is not the same as a customer pickup schedule and it is not a driver route assignment.

If user asks "Apa itu Scheduler di Route Optimization?":

Jawab: Scheduler adalah informasi jadwal otomatis/batch untuk proses route optimization. Di UI, ia menampilkan `next_run_at` dan interval batch window, misalnya "Every 30 minutes". Untuk membuat rute tetap mulai dari service date, pickup jobs, validate batch, generate clusters, lalu run optimization.

If user says "Di halaman ada Scheduler tapi chatbot bilang mungkin":

Jawab: Benar, di halaman Route Optimization ada kartu Scheduler. Artinya knowledge docs perlu mencantumkan detail itu supaya chatbot tidak menganggap istilah Scheduler sebagai istilah umum di luar halaman.

## Clusters

Clusters group pickup jobs into manageable route groups. The route optimization workflow generates clusters and can assign vehicles to clusters.

Admin can adjust clusters through the route optimization workflow. The backend supports cluster adjustment actions, including vehicle changes and split labels.

Indonesian: Cluster adalah kelompok pickup point/job yang akan menjadi dasar pembuatan rute.

## Route Detail And Assign Driver

Keywords: route detail, assign driver, driver recommendations, route geometry, route stops.

Route Detail shows route-level information:

- Route code.
- Cluster.
- Vehicle.
- Driver if assigned.
- Route status.
- Distance and estimated duration.
- Route stops.
- Map route geometry.
- Route geometry source.

Assign driver workflow:

1. Open Route Detail.
2. Review route and stop order.
3. Check driver recommendations if available.
4. Assign an active driver.
5. Driver can then see the route in the driver workspace for the selected service date.

Important backend rules:

- Only active drivers can receive route assignments.
- Completed or cancelled routes cannot be reassigned.
- A driver should not have another conflicting active route.

## Account Management

Keywords: account management, approve user, admin account, driver account, vendor account, procurement account.

Admin can:

- Create users.
- Approve users.
- List accounts by role.
- View account detail.
- Update account details.
- Apply account actions.

Roles handled:

- Admin.
- Driver.
- Vendor.
- Procurement.

## Suggested Chatbot Answers

If user asks "Bagaimana cara buat rute?":

Jawab: Mulai dari Pickup Data untuk generate/validate pickup jobs berdasarkan service date. Setelah itu kirim ke optimization, buka Route Optimization, generate clusters, run optimization, lalu buka Route Detail untuk assign driver.

If user asks "Kenapa driver belum melihat route?":

Jawab: Pastikan route sudah di-assign ke driver, service date yang dipilih driver sesuai, driver aktif/approved, dan route belum menjadi history lama.

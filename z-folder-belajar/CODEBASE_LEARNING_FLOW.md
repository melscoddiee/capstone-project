# Codebase Learning Flow

Dokumen ini adalah peta belajar codebase berdasarkan kondisi project saat ini.
Fokusnya bukan hanya modul route, tetapi juga auth, vendor, procurement, dan chatbot
supaya kamu bisa memahami alur sistem dari UI sampai data.

## Tujuan Dokumen

- membantu kamu tahu mulai baca dari file mana
- membantu kamu membedakan flow utama vs flow legacy/prototype
- membantu kamu trace alur `frontend -> API client -> router backend -> service -> database`
- membantu kamu memahami hubungan route, vendor, procurement, dan chatbot

## 1. Gambaran Besar Project

Project ini adalah aplikasi operasional logistik/pickup berbasis role.
Ada 5 domain utama yang saling terhubung:

- auth dan approval account
- operasional route: pickup, optimization, assignment, monitoring, history
- driver execution
- vendor dan procurement
- chatbot bantuan berbasis n8n + knowledge docs

Stack utamanya:

- frontend: React + Vite
- backend: FastAPI
- auth dan data utama: Supabase/Postgres
- worker background: optimization worker
- routing geometry: OSRM fallback-aware
- chatbot: floating widget frontend ke webhook n8n

## 2. Entry Point yang Wajib Dipahami Dulu

Kalau kamu baru masuk ke codebase ini, jangan mulai dari semua file sekaligus.
Mulai dari entry point berikut:

### Frontend

- `frontend/src/main.jsx`
- `frontend/src/App.jsx`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/lib/api.js`

### Backend

- `backend/app/main.py`
- `backend/app/api/auth.py`
- `backend/app/core/rbac.py`
- `backend/app/dependencies/auth.py`

### Dokumen pendukung

- `ROUTE_FOUNDATION.md`
- `docs/chatbot-knowledge/01-system-overview.md`
- `docs/chatbot-knowledge-base.md`

Kalau 9 file itu sudah paham, membaca modul lain akan jauh lebih ringan.

## 3. Cara Baca Arsitektur Project

Gunakan mental model ini:

- `AppRoutes.jsx` menentukan user bisa masuk ke halaman mana
- tiap halaman memanggil helper API dari `frontend/src/lib/*Api.js` atau `frontend/src/services/*`
- helper API memanggil backend FastAPI
- backend router hanya tipis, logika utama ada di `backend/app/services/*`
- service membaca/menulis Supabase atau SQLAlchemy
- tabel migration menjelaskan bentuk data dan relasinya

Versi singkat alurnya:

`UI -> route guard -> page -> API client -> backend router -> service -> table -> response -> UI`

## 4. Peta Folder dan Tanggung Jawabnya

### Frontend

- `frontend/src/routes/`: peta halaman dan proteksi akses
- `frontend/src/pages/admin/`: workspace admin operasional
- `frontend/src/pages/driver/`: workspace driver
- `frontend/src/pages/vendor/`: workspace vendor
- `frontend/src/pages/procurement-staff/`: workspace procurement
- `frontend/src/components/`: layout, UI, map, chatbot, approval widgets
- `frontend/src/lib/`: API helper, Supabase client, storage helper, date helper
- `frontend/src/utils/`: aturan auth flow, validation, pending access, onboarding config

### Backend

- `backend/app/main.py`: boot FastAPI dan register semua router
- `backend/app/api/`: endpoint layer
- `backend/app/services/`: business logic layer
- `backend/app/models/`: model SQLAlchemy untuk area vendor/procurement
- `backend/app/schemas/`: request-response schema Pydantic
- `backend/db/migrations/`: perubahan struktur database operasional
- `backend/app/workers/`: entrypoint worker background
- `backend/app/ml/`: model dan pipeline evaluasi vendor

### Chatbot

- `frontend/src/components/chatbot/FloatingChatbot.jsx`
- `docs/chatbot-knowledge/*.md`
- `docs/chatbot-knowledge-base.md`
- `n8n/workflows/*.json`

## 5. Auth dan Role Flow

Ini fondasi paling penting karena hampir semua halaman dan endpoint bergantung pada auth.

### Frontend auth flow

File inti:

- `frontend/src/context/AuthContext.jsx`
- `frontend/src/lib/supabase.js`
- `frontend/src/lib/api.js`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/utils/authFlow.js`

Alurnya:

1. frontend membaca session dari Supabase Auth
2. access token dipasang ke axios melalui `setApiAccessToken()`
3. profile user dibaca dari tabel `profiles`
4. `ProtectedRoute` mengecek login, role, dan status approval
5. user diarahkan ke route final atau pending route yang sesuai

Hal penting:

- role final diambil dari `role`
- role sementara/pending bisa datang dari `requested_role`
- vendor punya perlakuan khusus: kalau belum approved akan diarahkan ke `/vendor/setup`
- super admin dan admin operational tidak dipaksa lewat approval pending flow

### Backend auth flow

File inti:

- `backend/app/api/auth.py`
- `backend/app/core/rbac.py`

Alurnya:

1. backend menerima bearer token
2. token diverifikasi secara lokal bila memungkinkan
3. kalau perlu, backend fallback ke Supabase claims lookup
4. profile user dibaca dari tabel `profiles`
5. helper RBAC memutuskan user boleh akses endpoint tertentu atau tidak

Catatan penting:

- ada cache token dan cache profile di backend
- backend membedakan `assigned role` dan `effective role`
- alias role seperti `admin -> super_admin` dan `procurement -> procurement_staff` sudah dinormalisasi

## 6. Peta Route Frontend yang Perlu Diingat

File utama:

- `frontend/src/routes/AppRoutes.jsx`

### Public routes

- `/`
- `/login`
- `/forgot-password`
- `/reset-password`
- `/register/driver`
- `/register/vendor`
- `/register/procurement`

### Pending / onboarding routes

- `/onboarding`
- `/waiting-approval`

### Admin operasional routes

- `/admin`
- `/admin/dashboard`
- `/admin/pickup`
- `/admin/route`
- `/admin/route/:routeId`
- `/admin/monitoring`
- `/admin/history`
- `/admin/report-route`
- `/admin/report-issue`
- `/admin/driver`
- `/admin/vehicle`
- `/admin/pickup-nodes`
- `/admin/pickup-schedules`
- `/admin/depots`
- `/admin/profile`

### Account management routes

- `/admin/account`
- `/admin/account/super_admin`
- `/admin/account/admin_operational`
- `/admin/account/driver`
- `/admin/account/vendor`
- `/admin/account/vendor/review/:vendorId`
- `/admin/account/procurement_staff`
- `/admin/account/:role/:id`

### Driver routes

- `/driver/dashboard`
- `/driver/route`
- `/driver/history`
- `/driver/notifications`
- `/driver/profile`

Semua route driver saat ini masuk ke page tunggal:

- `frontend/src/pages/driver/DriverDasboard.jsx`

### Vendor routes

- `/vendor/dashboard`
- `/vendor/setup`
- `/vendor/profile`
- `/vendor/documents`
- `/vendor/analytics`
- `/vendor/notifications`
- `/vendor/feedback`

Catatan penting vendor:

- `/vendor/dashboard` saat ini memakai `VendorDashboardLegacy.jsx`
- `/vendor/setup` dan `/vendor/profile` memakai `VendorProfile.jsx`
- vendor pages tetap bisa diakses dengan `requireApproved={false}` karena onboarding vendor memang berjalan di workspace vendor sendiri
- vendor routes saat ini tidak memakai `allowedRole="vendor"`, jadi proteksi utamanya lebih bergantung pada flow redirect dan perilaku UI daripada role guard eksplisit

### Procurement routes

- `/procurement/dashboard`
- `/procurement/vendors`
- `/procurement/vendors/:vendorId`
- `/procurement/evaluation`
- `/procurement/evaluation-criteria`
- `/procurement/evaluations`
- `/procurement/recommendations`
- `/procurement/history`
- `/procurement/ranking`
- `/procurement/analytics`
- `/procurement/profile`

## 7. Peta Router Backend

File utama:

- `backend/app/main.py`

Router yang didaftarkan:

- `/admin`
- `/driver`
- `/pickup`
- `/procurement`
- `/resources`
- `/route`
- `/vendor`
- `/vendors`

Ini penting karena codebase ini memang memisahkan domain dengan prefix router.

### Router admin

File:

- `backend/app/api/admin.py`

Fungsi utama:

- create user/admin action
- approve account
- list akun per role
- detail akun
- update akun

### Router resources

File:

- `backend/app/api/resources.py`

Fungsi utama:

- CRUD ringan depots
- CRUD ringan vehicles
- update drivers master data
- CRUD pickup nodes
- CRUD pickup schedules
- option endpoints untuk dropdown frontend

### Router pickup

File:

- `backend/app/api/pickup.py`

Fungsi utama:

- list pickup jobs
- detail pickup job
- validate batch
- generate batch
- regenerate batch
- reset batch
- kirim jobs ke optimization flow

### Router route

File:

- `backend/app/api/route.py`

Fungsi utama:

- status optimization
- buat optimization run
- ambil detail run
- ambil latest run by service date
- generate clusters
- run optimize
- adjust cluster
- route detail
- assign driver
- driver recommendation
- monitoring
- history
- issues

### Router driver

File:

- `backend/app/api/driver.py`

Fungsi utama:

- dashboard driver
- update profile driver
- start route
- reject route
- interrupt route
- complete stop
- kirim location

### Router vendor

File:

- `backend/app/api/vendor.py`

Ini adalah jalur vendor basic/legacy + portal helper.

Fungsi utama:

- register vendor
- login vendor
- vendor company profile basic
- submit performance summary
- simpan link dokumen
- ambil feedback vendor

### Router vendors

File:

- `backend/app/api/vendors.py`

Ini adalah jalur vendor yang lebih kaya dan lebih dekat ke workflow utama sekarang.

Fungsi utama:

- create/update vendor profile
- get my vendor profile
- upload document record
- list document vendor
- approve/reject document vendor
- list vendor profiles
- vendor detail
- approve/reject/review vendor profile
- evaluation criteria
- create evaluation
- ranking
- hasil evaluasi publik untuk vendor

### Router procurement

File:

- `backend/app/api/procurement.py`

Fungsi utama:

- list vendor untuk procurement
- jalankan vendor evaluation batch
- lihat hasil evaluation batch

## 8. Alur Belajar Domain Route

Kalau target utamamu memahami sistem operasional, ini jalur terbaik.

### Urutan bisnis route

1. master data disiapkan
2. pickup jobs dibentuk per `service_date`
3. jobs dikirim ke optimization run
4. cluster dibuat
5. route dioptimalkan
6. route di-assign ke driver
7. driver menjalankan route
8. admin memonitor route
9. route masuk history dan issues

### File belajar yang disarankan

#### Tahap 1: UI dan request

- `frontend/src/pages/admin/RouteOptimization.jsx`
- `frontend/src/lib/pickupApi.js`
- `frontend/src/lib/routeApi.js`

#### Tahap 2: backend router

- `backend/app/api/pickup.py`
- `backend/app/api/route.py`

#### Tahap 3: service utama

- `backend/app/services/pickup_service.py`
- `backend/app/services/pickup_generation_service.py`
- `backend/app/services/optimization_service.py`
- `backend/app/services/route_service.py`
- `backend/app/services/route_runtime.py`

#### Tahap 4: worker

- `backend/app/services/optimization/worker.py`
- `backend/app/workers/optimization_worker.py`

#### Tahap 5: struktur data

- `backend/db/migrations/003_create_route_foundation.sql`
- `backend/db/migrations/005_add_optimization_worker_queue.sql`
- `backend/db/migrations/006_add_route_geometry_and_driver_tracking.sql`

## 9. Alur Per Code untuk Route

### Flow A: admin membuka route optimization page

Code path:

`AppRoutes.jsx -> RouteOptimization.jsx -> routeApi.js/pickupApi.js -> api/route.py + api/pickup.py`

Yang perlu dipahami:

- bagaimana `service_date` dipilih
- bagaimana pickup batch dicek
- bagaimana status run ditampilkan
- bagaimana user men-trigger cluster lalu optimize

### Flow B: create optimization run

Code path:

`RouteOptimization.jsx -> createOptimizationRun() -> POST /route/optimization/run -> create_optimization_run()`

Yang perlu dipahami:

- run menyimpan status dan metadata proses
- service tidak hanya menyimpan hasil, tetapi juga mengatur workflow state
- optimization run adalah payung untuk cluster dan route hasilnya

### Flow C: cluster generation dan optimization

Code path:

`generateClusters()/runRouteOptimization() -> api/route.py -> optimization_service.py -> optimization worker`

Yang perlu dipahami:

- task berat dipisah ke worker
- run bisa punya `queued_task`
- worker polling queue dari tabel run
- hasil cluster/route disimpan lalu diambil ulang oleh UI

### Flow D: route detail dan assign driver

Code path:

`RouteDetail.jsx -> getRouteDetail()/assignRouteDriver() -> api/route.py -> route_service.py`

Yang perlu dipahami:

- route detail bukan hanya daftar stop
- ada geometry, navigation URL, driver recommendation, status route, dan progress info
- driver assignment harus menjaga agar driver tidak punya active route bentrok

### Flow E: driver execution

Code path:

`DriverDasboard.jsx -> driverApi.js -> api/driver.py -> route_service.py`

Aksi utama:

- `startAssignedRoute()`
- `rejectAssignedRoute()`
- `interruptAssignedRoute()`
- `completeAssignedStop()`
- `pushDriverLocation()`

Yang perlu dipahami:

- route status dan stop status berubah di backend
- issue record bisa dibuat saat reject atau interrupt
- location disimpan terpisah dari stop execution

### Flow F: monitoring dan history

Code path:

`RouteMonitoring.jsx / RouteHistory.jsx -> routeApi.js -> api/route.py -> route_service.py`

Yang perlu dipahami:

- monitoring = current operational state
- history = rekam jejak run dan eksekusi
- issues = ringkasan anomali dan tindakan driver

## 10. Tabel Inti untuk Domain Route

Kalau ingin paham backend route, kamu wajib paham hubungan tabel berikut:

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
- `driver_locations`

Relasi mental model:

`pickup_jobs -> optimization_runs -> clusters -> routes -> route_stops -> route_executions/stop_executions`

Lalu observability-nya dipisah ke:

- `issues`
- `driver_locations`

## 11. Route Runtime dan Geometry

File penting:

- `backend/app/services/route_runtime.py`

Tanggung jawab utamanya:

- membangun travel matrix
- fallback haversine bila OSRM tidak ada
- membangun `route_geometry_json`
- membangun `route_navigation_url`
- menyiapkan mode tracking runtime

Artinya, file ini adalah jembatan antara:

- hasil optimasi
- tampilan map
- arah navigasi driver
- kualitas geometry route

Tambahan penting:

- kalau OSRM aktif, geometry bisa mengikuti jalan
- kalau OSRM tidak aktif, sistem tetap bisa jalan dengan garis lurus/fallback

## 12. Scope Gate Route yang Sering Terlewat

File:

- `frontend/src/components/route/RouteModuleScopeGate.jsx`
- `frontend/src/utils/authFlow.js`

Hal penting:

- modul route saat ini dibatasi untuk site `EcoBali`
- user di site lain tetap bisa punya account, tetapi route module ditahan oleh UI guard

Jadi kalau ada perilaku "route tidak muncul", jangan langsung anggap bug backend.
Cek juga scope site user.

## 13. Alur Belajar Domain Vendor

Domain vendor di codebase ini sedikit lebih kompleks karena ada 2 jalur API.

### Jalur 1: `/vendor`

Tujuan:

- auth/register vendor basic
- company profile basic
- performance helper
- link dokumen
- feedback vendor

Frontend yang terkait:

- `frontend/src/services/vendorService.js`
- `frontend/src/lib/vendorPortalApi.js`

Catatan auth penting:

- jalur ini memakai `vendor_token` tersendiri di `localStorage`
- auth-nya tidak identik dengan flow Supabase utama di `AuthContext`
- karena itu saat membaca vendor, kamu perlu membedakan "vendor token legacy/basic" vs "session app utama"

### Jalur 2: `/vendors`

Tujuan:

- profile vendor yang lebih lengkap
- workflow review dokumen
- approval/rejection
- evaluasi vendor
- ranking
- hasil evaluasi publik

Frontend yang terkait:

- `frontend/src/lib/vendorsApi.js`
- `frontend/src/pages/vendor/*`
- `frontend/src/pages/procurement-staff/*`
- `frontend/src/pages/admin/account/VendorAccount.jsx`
- `frontend/src/pages/admin/account/VendorAccountDetail.jsx`

Kesimpulan penting:

- `/vendor` = basic portal/legacy path
- `/vendors` = richer workflow path yang lebih penting untuk dipelajari sekarang

## 14. Alur Per Code untuk Vendor dan Procurement

### Flow A: vendor login dan masuk workspace

Code path:

`Login/Register -> AuthContext -> AppRoutes -> /vendor/*`

Yang perlu diingat:

- vendor final route diarahkan ke `/vendor/dashboard`
- kalau status belum approved, pending route vendor diarahkan ke `/vendor/setup`
- vendor pages tidak diproteksi dengan `requireApproved=true`
- sebagian fitur vendor lama juga masih punya flow auth sendiri melalui `frontend/src/services/vendorService.js` ke router `/vendor`

### Flow B: vendor isi profile

Code path:

`VendorProfile.jsx -> vendorsApi.js -> /vendors -> vendor_service.py`

Yang perlu dipahami:

- profile vendor disusun dari data inti vendor + capability + documents + review history + evaluation summary
- service vendor punya validation state dan journey step

### Flow C: vendor upload document

Code path:

`VendorDocuments.jsx -> uploadVendorDocumentFile() -> storage helper -> uploadVendorDocumentRecord() -> /vendors/{vendor_id}/documents`

Yang perlu dipahami:

- file upload dan record metadata adalah 2 langkah berbeda
- storage menghasilkan public URL
- backend menyimpan record dokumen dan status review-nya

### Flow D: reviewer approve/reject vendor

Code path:

`VendorAccountDetail.jsx / ProcurementVendorDetail.jsx -> vendorsApi.js -> /vendors/{vendor_id}/decision -> vendor_service.py`

Yang perlu dipahami:

- approval vendor bukan hanya toggle status
- ada sinkronisasi status vendor ke profile user
- ada review log/history
- ada validasi kesiapan dokumen

### Flow E: procurement evaluation

Code path:

`procurement pages -> vendorsApi.js atau procurementApi.js -> vendor_evaluation_service.py / procurement_service.py`

Yang perlu dipahami:

- ada dua lapisan evaluasi: batch/prototype style dan evaluation workflow yang lebih kaya
- beberapa tampilan procurement masih campuran real data dan prototype summary
- `backend/app/ml/` dipakai untuk model evaluasi vendor

## 15. File Vendor yang Paling Penting

### Frontend

- `frontend/src/lib/vendorsApi.js`
- `frontend/src/lib/vendorPortalApi.js`
- `frontend/src/services/vendorService.js`
- `frontend/src/pages/vendor/VendorDashboardLegacy.jsx`
- `frontend/src/pages/vendor/VendorProfile.jsx`
- `frontend/src/pages/vendor/VendorDocuments.jsx`
- `frontend/src/pages/procurement-staff/ProcurementDashboard.jsx`
- `frontend/src/pages/procurement-staff/VendorManagement.jsx`
- `frontend/src/pages/procurement-staff/ProcurementVendorDetail.jsx`

### Backend

- `backend/app/api/vendor.py`
- `backend/app/api/vendors.py`
- `backend/app/api/procurement.py`
- `backend/app/services/vendor_service.py`
- `backend/app/services/procurement_service.py`
- `backend/app/services/vendor_evaluation_service.py`
- `backend/app/models/vendor.py`
- `backend/app/models/procurement.py`

## 16. Alur Belajar Domain Chatbot

Chatbot di project ini bukan modul backend FastAPI.
Ia hidup sebagai widget frontend yang mengirim request langsung ke webhook n8n.

### File inti

- `frontend/src/components/chatbot/FloatingChatbot.jsx`
- `docs/chatbot-knowledge/00-index.md`
- `docs/chatbot-knowledge/01-system-overview.md`
- `docs/chatbot-knowledge/*.md`
- `docs/chatbot-knowledge-base.md`
- `n8n/README.md`
- `n8n/workflows/README.md`

### Alur chatbot sekarang

1. user login lalu melihat floating chatbot
2. widget disembunyikan di halaman auth seperti `/login` dan `/register`
3. widget membuat atau memakai `sessionId` dari localStorage
4. widget mengirim request ke `VITE_CHATBOT_WEBHOOK_URL`
5. payload berisi:
   - `message`
   - `history`
   - `sessionId`
   - `role`
   - `pathname`
   - `language`
6. n8n mengembalikan balasan
7. widget menampilkan reply di bubble chat

### Hal penting tentang chatbot

- chatbot tidak memakai router backend FastAPI utama
- chatbot tidak langsung query live database
- pengetahuannya berasal dari knowledge docs yang di-ingest ke n8n/RAG
- jawaban chatbot seharusnya dibatasi pada apa yang memang ada di codebase/docs

### File flow chatbot yang perlu kamu trace

`AppRoutes.jsx -> FloatingChatbot.jsx -> webhook n8n -> docs/chatbot-knowledge`

## 17. Startup Behavior Backend yang Sering Terlupakan

File:

- `backend/app/main.py`

Saat startup:

- init tabel vendor
- init tabel procurement
- init tabel tambahan driver route
- bisa menjalankan scheduler auto-generate pickup jobs

Artinya backend bukan hanya API pasif.
Ia juga menyiapkan struktur data dan scheduler background sederhana saat boot.

## 18. Bagian yang Paling Penting untuk Dibedakan

Supaya tidak bingung saat belajar, bedakan istilah berikut:

- `auth` vs `approval`
- `assigned role` vs `effective role`
- `pickup jobs` vs `optimization runs`
- `cluster` vs `route`
- `monitoring` vs `history`
- `vendor` router vs `vendors` router
- `chatbot knowledge` vs `live operational data`

Kalau 7 pasang konsep ini sudah jelas, membaca codebase akan jauh lebih cepat.

## 19. Learning Roadmap yang Paling Efisien

Kalau kamu ingin memahami codebase ini tanpa overwhelm, baca dengan urutan ini:

### Step 1

Baca auth dan route guard:

- `frontend/src/context/AuthContext.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/utils/authFlow.js`
- `backend/app/api/auth.py`
- `backend/app/core/rbac.py`

### Step 2

Baca peta route frontend dan router backend:

- `frontend/src/routes/AppRoutes.jsx`
- `backend/app/main.py`

### Step 3

Baca master data dan pickup:

- `frontend/src/lib/resourceApi.js`
- `frontend/src/lib/pickupApi.js`
- `backend/app/api/resources.py`
- `backend/app/api/pickup.py`

### Step 4

Baca optimization dan route:

- `frontend/src/pages/admin/RouteOptimization.jsx`
- `frontend/src/lib/routeApi.js`
- `backend/app/api/route.py`
- `backend/app/services/optimization_service.py`
- `backend/app/services/route_service.py`
- `backend/app/services/route_runtime.py`

### Step 5

Baca driver execution:

- `frontend/src/pages/driver/DriverDasboard.jsx`
- `frontend/src/lib/driverApi.js`
- `backend/app/api/driver.py`
- `backend/app/services/route_service.py`

### Step 6

Baca vendor dan procurement:

- `frontend/src/lib/vendorsApi.js`
- `frontend/src/lib/vendorPortalApi.js`
- `backend/app/api/vendor.py`
- `backend/app/api/vendors.py`
- `backend/app/api/procurement.py`
- `backend/app/services/vendor_service.py`
- `backend/app/services/procurement_service.py`
- `backend/app/services/vendor_evaluation_service.py`

### Step 7

Baca chatbot:

- `frontend/src/components/chatbot/FloatingChatbot.jsx`
- `docs/chatbot-knowledge/00-index.md`
- `docs/chatbot-knowledge-base.md`
- `n8n/workflows/*.json`

## 20. Shortcut Kalau Kamu Mau Cepat Paham

Kalau waktumu terbatas, fokus dulu ke file berikut:

- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/lib/api.js`
- `frontend/src/lib/routeApi.js`
- `frontend/src/lib/vendorsApi.js`
- `frontend/src/components/chatbot/FloatingChatbot.jsx`
- `backend/app/main.py`
- `backend/app/api/route.py`
- `backend/app/api/vendors.py`
- `backend/app/api/procurement.py`
- `backend/app/services/optimization_service.py`
- `backend/app/services/route_service.py`
- `backend/app/services/vendor_service.py`
- `backend/app/services/vendor_evaluation_service.py`

Kalau file-file itu sudah nyambung di kepala, sisanya biasanya tinggal detail implementasi.

## 21. Kesimpulan Mental Model

Cara paling sehat membaca codebase ini adalah:

- lihat dulu siapa user-nya
- lihat user masuk dari route mana
- lihat page itu memanggil API helper apa
- lihat helper itu kena endpoint backend mana
- lihat endpoint itu meneruskan ke service mana
- lihat service itu membaca tabel atau model apa
- lihat hasil akhirnya kembali ke UI atau knowledge chatbot

Formula sederhananya:

`siapa usernya -> halaman apa -> API apa -> service apa -> data apa -> status apa`

Kalau kamu mau, langkah berikutnya yang paling berguna adalah membuat versi lanjutan dari dokumen ini dalam bentuk:

- tabel mapping halaman -> endpoint -> service -> tabel
- learning checklist per hari
- sequence diagram untuk route, vendor, dan chatbot

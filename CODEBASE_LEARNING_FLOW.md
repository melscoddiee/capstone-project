Kalau untuk teori, jangan pelajari semuanya sekaligus. Untuk project kamu, teori yang paling penting itu cukup dibagi jadi **6 blok**.

**1. Web app flow**
Pelajari:
- client-server architecture
- REST API
- request/response lifecycle
- state management dasar

Karena di project ini kamu terus bolak-balik antara:
- frontend
- backend
- database

Tujuannya supaya kamu paham:
- data datang dari mana
- diproses di mana
- tampil lagi di mana

**2. Authentication dan authorization**
Pelajari:
- session vs token
- JWT dasar
- access token
- role-based access control
- protected route
- backend token verification

Karena project kamu pakai:
- Supabase Auth
- role admin/driver/procurement
- proteksi halaman dan endpoint

Ini penting supaya kamu paham bedanya:
- “siapa user ini?”
- “user ini boleh ngapain?”

**3. Relational database dan data modeling**
Pelajari:
- table relationship
- primary key / foreign key
- one-to-many
- status field / workflow state
- migration concept
- normalization secukupnya

Karena inti project kamu ada di hubungan:
- `pickup_jobs`
- `optimization_runs`
- `clusters`
- `routes`
- `route_stops`
- `driver_locations`

Kalau teori ini kuat, service backend jadi jauh lebih gampang dibaca.

**4. Workflow / business process modeling**
Pelajari:
- state transition
- pipeline / process flow
- queue and worker
- idempotency dasar
- asynchronous processing

Karena project kamu sekarang sudah punya flow:
- pickup dibuat
- masuk queue
- worker proses cluster
- worker proses optimize
- hasil dimonitor
- driver eksekusi

Ini bukan sekadar CRUD biasa. Ini sudah masuk **workflow system**.

**5. Dasar optimization dan routing**
Ini teori paling penting untuk fitur route kamu.

Pelajari:
- clustering basics
- centroid
- outlier
- capacity constraint
- TSP / VRP konsep dasar
- genetic algorithm dasar
- distance matrix
- road network vs straight-line distance

Kamu tidak harus jadi ahli matematika dulu.
Yang penting paham:
- kenapa job perlu dikelompokkan
- kenapa urutan stop penting
- kenapa GA hanya menyusun urutan
- kenapa OSRM dibutuhkan untuk bentuk jalan asli

**6. Realtime dan observability**
Pelajari:
- polling vs realtime subscription
- event-driven update
- location tracking basics
- monitoring dashboard mindset
- latest state vs history

Karena sekarang project kamu sudah punya:
- `Route Monitoring`
- `driver_locations`
- Supabase Realtime
- mode `mock / lite / live`

Ini penting supaya kamu paham kenapa monitoring tidak sama dengan history.

---

## Urutan belajar teori yang saya sarankan
Kalau mau paling efisien, urutannya begini:

1. **client-server + REST**
2. **JWT + role-based auth**
3. **relational database**
4. **workflow / queue / worker**
5. **clustering + routing basics**
6. **realtime tracking basics**

---

## Versi paling relevan untuk project kamu
Kalau disesuaikan dengan codebase ini, fokus utamanya adalah:

- **JWT dan role access**
- **relational database**
- **workflow state machine**
- **queue-worker architecture**
- **clustering dan route optimization dasar**
- **realtime tracking**

---

## Tips supaya belajarnya tidak berat
Belajar teorinya sambil selalu kaitkan ke file nyata di project.

Contoh:
- teori JWT -> lihat [backend/app/api/auth.py](/Users/mels/Documents/Uni/My Project/logistic-system/backend/app/api/auth.py:1)
- teori relational DB -> lihat [backend/db/migrations/003_create_route_foundation.sql](/Users/mels/Documents/Uni/My Project/logistic-system/backend/db/migrations/003_create_route_foundation.sql:1)
- teori worker/queue -> lihat [backend/app/services/optimization/worker.py](/Users/mels/Documents/Uni/My Project/logistic-system/backend/app/services/optimization/worker.py:1)
- teori GA/routing -> lihat [backend/app/services/optimization/algorithms.py](/Users/mels/Documents/Uni/My Project/logistic-system/backend/app/services/optimization/algorithms.py:1)
- teori realtime -> lihat [frontend/src/pages/admin/RouteMonitoring.jsx](/Users/mels/Documents/Uni/My Project/logistic-system/frontend/src/pages/admin/RouteMonitoring.jsx:1)

Jadi jangan belajar teori dalam ruang kosong. Langsung tempelkan ke code.

---

## Kalau kamu mau roadmap teori paling praktis
Saya sarankan:
- **Minggu 1**: REST API, JWT, role-based auth
- **Minggu 2**: relational database, migrations, workflow states
- **Minggu 3**: queue-worker, async processing, polling vs realtime
- **Minggu 4**: clustering, GA, routing engine, OSRM basics

Kalau kamu mau, next saya bisa bantu buatkan **learning roadmap teori + mapping file codebase** dalam bentuk tabel:
- teori apa
- kenapa penting
- file mana yang mewakili
- level prioritasnya.

# Codebase Learning Flow

Panduan ini merangkum alur belajar codebase **berdasarkan kondisi terbaru project**,
bukan hanya fondasi route awal. Fokus utamanya sekarang mencakup:

- auth yang lebih aman
- pickup dan route optimization
- worker queue untuk proses berat
- route monitoring dan route history
- fondasi route geometry berbasis OSRM
- driver tracking dan realtime monitoring

Tujuan dokumen ini:
- memberi peta belajar codebase dari dasar sampai arsitektur operasional terbaru
- membantu memahami hubungan frontend, backend, auth, database, worker, dan realtime
- memberi urutan belajar yang paling mengalir
- memberi tips belajar konsep-konsep penting tanpa cepat overwhelm

## 1. Gambaran Besar Project

Project ini adalah sistem logistik full-stack dengan domain utama:

- administrasi akun dan approval
- master data operasional
- pembentukan pickup jobs
- route optimization
- assignment dan eksekusi driver
- monitoring dan histori operasional

Komponen utamanya:

- `frontend/`: dashboard admin dan driver
- `backend/`: API, business logic, orchestration
- `backend/db/migrations/`: struktur database
- `Supabase`: auth, data storage, realtime
- `optimization-worker`: proses background untuk clustering dan route optimization
- `OSRM`: routing engine untuk geometry jalan asli

Analogi sederhananya:

- frontend = layar kontrol
- backend = koordinator operasional
- database = arsip dan sumber kebenaran utama
- worker = tim belakang layar yang mengerjakan proses berat
- OSRM = mesin peta yang tahu bentuk jalan

## 2. Alur Bisnis Inti yang Perlu Diingat

Lihat project ini dengan sudut pandang **alur bisnis**, bukan sekadar folder.

Alur bisnis intinya:

1. user login dan diverifikasi
2. admin mengelola akun serta master data
3. pickup jobs dibentuk dari schedule
4. pickup jobs masuk ke optimization run
5. cluster dibuat
6. route dioptimalkan
7. route di-assign ke driver
8. driver menjalankan route
9. admin memonitor progress route
10. histori run dan eksekusi tersimpan untuk audit

Analogi dunia nyata:

- auth = cek identitas dan izin masuk
- master data = daftar armada, sopir, depot, dan titik pickup
- pickup jobs = daftar kerja lapangan hari itu
- optimization run = sesi kerja dispatcher
- clustering = membagi tugas ke kelompok armada
- route optimization = menentukan urutan jalan
- monitoring = control tower operasional
- history = arsip run dan eksekusi

## 3. Perubahan Arsitektur Penting yang Sudah Masuk

Ini bagian yang penting supaya kamu tidak membaca codebase dengan mental model lama.

### Dulu

- backend route optimization cenderung dijalankan langsung dalam process web
- clustering dan optimization sangat bergantung pada state memory
- route geometry masih garis lurus
- monitoring belum benar-benar siap untuk tracking live

### Sekarang

- proses berat route optimization dipisah ke `optimization-worker`
- backend membuat queue task, worker yang memproses
- hasil cluster dan route disimpan ke database lalu dihydrate kembali ke UI
- route detail bisa menyimpan `route_geometry_json` dan `route_geometry_source`
- monitoring dan history sudah punya halaman sendiri
- driver tracking sudah punya fondasi `mock / lite / live`
- route geometry bisa di-upgrade ke OSRM agar mengikuti jalan asli

Kalau memahami satu perubahan ini, membaca codebase jadi jauh lebih mudah:

`request user -> backend enqueue -> worker process -> database update -> frontend hydrate / monitor`

## 4. Peta Folder yang Perlu Diprioritaskan

### Frontend

- `frontend/src/main.jsx`
- `frontend/src/App.jsx`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/lib/`
- `frontend/src/pages/admin/`
- `frontend/src/pages/driver/`
- `frontend/src/components/maps/`
- `frontend/src/locales/`

### Backend

- `backend/app/main.py`
- `backend/app/api/`
- `backend/app/services/`
- `backend/app/services/optimization/`
- `backend/app/services/route_runtime.py`
- `backend/app/core/supabase_client.py`
- `backend/app/schemas/`
- `backend/db/migrations/`

### Fokus tambahan terbaru

- `docker-compose.yml`
- `ROUTING_TRACKING_STACK_CHECKLIST.md`

### Yang jangan dijadikan fokus awal

- `backend/app/models/`
- `backend/app/db/`
- `backend/app/scemas/`

Catatan:

- di project ini, pusat logika aktif ada di `services`
- backend banyak memakai `supabase_admin.table(...)`
- jadi jangan berasumsi ORM model adalah pusat sistem

## 5. Urutan Belajar Terbaik

Urutan belajar paling enak untuk codebase ini:

1. lihat peta halaman frontend
2. pahami auth dan role
3. pahami API client frontend
4. pahami router backend
5. pahami master data
6. pahami pickup flow
7. pahami optimization run dan worker
8. pahami route detail, assignment, dan eksekusi driver
9. pahami monitoring dan history
10. pahami route geometry, OSRM, dan tracking mode

## 6. Step-by-Step Learning Flow

## Step 1: Masuk lewat pintu utama frontend

File:

- `frontend/src/main.jsx`
- `frontend/src/App.jsx`
- `frontend/src/routes/AppRoutes.jsx`

Tujuan:

- memahami aplikasi dimulai dari mana
- memahami pembagian halaman admin dan driver
- memahami URL mana menuju komponen mana

Yang dicari saat membaca:

- aplikasi dirender dari file mana
- router didaftarkan di mana
- halaman public dan protected apa saja
- role apa saja yang aktif

Analogi:

- ini seperti melihat denah gedung sebelum masuk ke ruang-ruangnya

## Step 2: Pahami login, session, dan role

File:

- `frontend/src/context/AuthContext.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/lib/supabase.js`
- `backend/app/api/auth.py`

Tujuan:

- memahami bagaimana user dikenali
- memahami kenapa user tertentu hanya boleh masuk halaman tertentu
- memahami bagaimana token diverifikasi di backend

Yang dicari saat membaca:

- bagaimana session dipakai di frontend
- bagaimana profile user dibaca dari tabel `profiles`
- bagaimana route guard ditentukan
- bagaimana backend memverifikasi JWT

Catatan penting versi terbaru:

- backend auth sekarang tidak lagi percaya token mentah
- token diverifikasi berdasarkan algoritma JWT:
  - HMAC dengan `SUPABASE_JWT_SECRET`
  - atau JWKS Supabase untuk asymmetric token

Analogi:

- `AuthContext` = kartu identitas digital user
- `ProtectedRoute` = satpam pintu frontend
- `backend/app/api/auth.py` = pemeriksa keaslian kartu saat request masuk ke backend

## Step 3: Pahami cara frontend berbicara ke backend

File:

- `frontend/src/lib/api.js`
- `frontend/src/lib/adminApi.js`
- `frontend/src/lib/resourceApi.js`
- `frontend/src/lib/pickupApi.js`
- `frontend/src/lib/routeApi.js`
- `frontend/src/lib/driverApi.js`

Tujuan:

- memahami pola komunikasi data
- memahami endpoint apa yang dipakai tiap halaman

Yang dicari saat membaca:

- base URL API
- bagaimana auth header dipasang
- domain API mana dipakai halaman tertentu

Analogi:

- file di `lib/` adalah kurir yang membawa permintaan dari UI ke backend

## Step 4: Pahami pintu masuk backend

File:

- `backend/app/main.py`
- `backend/app/api/auth.py`
- `backend/app/api/admin.py`
- `backend/app/api/resources.py`
- `backend/app/api/pickup.py`
- `backend/app/api/route.py`
- `backend/app/api/driver.py`

Tujuan:

- memahami endpoint aktif di backend
- memahami pemisahan domain per router

Yang dicari saat membaca:

- router apa saja yang didaftarkan
- prefix endpoint seperti `/admin`, `/pickup`, `/route`, `/driver`
- service apa yang dipanggil tiap endpoint

Analogi:

- file API adalah loket layanan
- service adalah staf operasional di belakang loket

## Step 5: Pahami master data operasional

File:

- `frontend/src/pages/admin/DriverManagement.jsx`
- `frontend/src/pages/admin/VehicleManagement.jsx`
- `frontend/src/pages/admin/PickupNodes.jsx`
- `frontend/src/pages/admin/PickupSchedules.jsx`
- `frontend/src/pages/admin/DepotManagement.jsx`
- `backend/app/services/resource_service.py`

Tujuan:

- memahami data dasar yang dibutuhkan sistem sebelum optimasi bisa jalan

Yang dicari saat membaca:

- apa itu depot
- apa itu vehicle
- apa itu driver
- apa itu pickup node
- apa itu pickup schedule

Analogi:

- ini seperti menyiapkan semua bahan sebelum operasi dimulai

## Step 6: Pahami account management dan approval

File:

- `frontend/src/components/admin/AccountApprovalPage.jsx`
- `frontend/src/pages/admin/account/`
- `backend/app/services/admin_service.py`
- `backend/db/migrations/001_add_employee_card_url.sql`
- `backend/db/migrations/002_add_account_review_fields.sql`

Tujuan:

- memahami bagaimana admin membuat, meninjau, dan menyetujui akun

Yang dicari saat membaca:

- dari mana profile user diambil
- bagaimana approval status diubah
- bagaimana role final ditetapkan

## Step 7: Pahami pickup flow

File:

- `frontend/src/pages/admin/PickupData.jsx`
- `frontend/src/lib/pickupApi.js`
- `backend/app/services/pickup_service.py`
- `backend/app/services/pickup_generation_service.py`

Tujuan:

- memahami bagaimana tugas pickup harian dibentuk
- memahami status pickup sebelum masuk optimasi

Yang dicari saat membaca:

- `pickup_jobs` itu apa
- bedanya `request_status` dan `optimization_status`
- bagaimana batch pickup di-generate
- bagaimana pickup dipersiapkan untuk optimization run

Catatan penting:

- pada flow normal sekarang, banyak job hasil generate langsung:
  - `request_status = validated`
  - `optimization_status = waiting`
- itu sebabnya tombol `Validate Batch` di UI hanya ditampilkan kondisional

## Step 8: Pahami fondasi tabel route

File:

- `ROUTE_FOUNDATION.md`
- `backend/db/migrations/003_create_route_foundation.sql`
- `backend/db/migrations/004_add_pickup_metadata_staging.sql`
- `backend/db/migrations/005_add_optimization_worker_queue.sql`
- `backend/db/migrations/006_add_route_geometry_and_driver_tracking.sql`

Tujuan:

- memahami struktur data inti sebelum membaca engine optimasi dan tracking

Tabel terpenting:

- `pickup_jobs`
- `optimization_runs`
- `clusters`
- `routes`
- `route_stops`
- `drivers`
- `vehicles`
- `depots`
- `driver_locations`

Yang dicari saat membaca:

- tabel mana itu input, proses, output, dan observability
- bagaimana hubungan `optimization_runs -> clusters -> routes -> route_stops`
- kenapa `driver_locations` dipisah dari `route_stops`

Analogi:

- migration SQL adalah blueprint gudang data

## Step 9: Pahami route optimization flow dari sisi user

File:

- `frontend/src/pages/admin/RouteOptimization.jsx`
- `frontend/src/components/maps/ClusterOverviewMap.jsx`
- `frontend/src/components/maps/RouteExecutionMap.jsx`
- `frontend/src/lib/routeApi.js`

Tujuan:

- memahami bagaimana admin bekerja dari service date sampai hasil cluster dan route

Yang dicari saat membaca:

- bagaimana `service date` sekarang dipakai
- bagaimana run lama di-load kembali berdasarkan tanggal
- bagaimana `selectedRunId` menjaga UI tetap sinkron
- bagaimana loading state hasil cluster dan route ditampilkan

Catatan penting versi terbaru:

- `service date` bukan hanya input generate
- `service date` juga menjadi kunci untuk membuka run yang sudah pernah dibuat pada tanggal itu

## Step 10: Pahami optimization engine dan worker

File:

- `backend/app/services/optimization_service.py`
- `backend/app/services/optimization/common.py`
- `backend/app/services/optimization/algorithms.py`
- `backend/app/services/optimization/worker.py`
- `backend/app/services/optimization/constants.py`
- `backend/app/services/optimization/state.py`

Tujuan:

- memahami bagaimana pickup jobs diubah menjadi cluster lalu route
- memahami pemisahan orchestrator vs algoritma vs worker

Urutan logikanya sekarang:

1. backend membuat atau membuka `optimization_run`
2. backend enqueue task `clusters` atau `optimize`
3. `optimization-worker` mengambil task
4. worker menjalankan clustering atau optimization
5. hasil disimpan ke DB
6. frontend menghydrate data terbaru

Yang dicari saat membaca:

- `create_optimization_run`
- `generate_clusters_for_run`
- `optimize_run`
- `get_optimization_run`
- `run_ga_routing`
- loop worker dan cara claim task

Catatan penting versi terbaru:

- service besar lama belum dihapus total
- `optimization_service.py` sekarang adalah orchestrator/facade
- logika berat sudah dipecah ke folder `optimization/`

Analogi:

- `optimization_service.py` = koordinator dispatcher
- `algorithms.py` = tim perencana matematis
- `worker.py` = pelaksana tugas background

## Step 11: Pahami kualitas clustering dan GA

File:

- `backend/app/services/optimization/algorithms.py`

Tujuan:

- memahami kenapa cluster dan route bisa baik atau buruk
- memahami perbaikan guardrail yang sudah ditambahkan

Yang dicari saat membaca:

- scoring rebalance cluster
- guardrail jarak terhadap centroid
- outlier reassignment pass
- distance matrix dan GA routing

Catatan penting:

- saat ini GA tetap fokus pada **urutan stop**
- geometry jalan asli bukan tugas GA, melainkan tugas OSRM

Ini konsep yang sangat penting:

`GA menentukan urutan, OSRM menentukan bentuk jalannya`

## Step 12: Pahami route detail, assignment driver, dan route runtime

File:

- `frontend/src/pages/admin/RouteDetail.jsx`
- `backend/app/services/route_service.py`
- `backend/app/services/route_runtime.py`

Tujuan:

- memahami bagaimana route hasil optimasi dipakai secara operasional

Yang dicari saat membaca:

- bagaimana route di-assign ke driver
- bagaimana route detail menyusun stop dan payload route
- bagaimana `route_geometry_json`, `route_geometry_source`, dan `route_navigation_url` dipakai

Catatan penting:

- `route_runtime.py` adalah fondasi baru untuk:
  - route geometry mode
  - navigation URL
  - tracking runtime config

## Step 13: Pahami driver execution flow

File:

- `frontend/src/pages/driver/DriverDasboard.jsx`
- `backend/app/api/driver.py`
- `backend/app/services/route_service.py`

Tujuan:

- memahami bagaimana driver melihat route dan mengeksekusi stop

Yang dicari saat membaca:

- `get_driver_dashboard`
- `start_driver_route`
- `complete_driver_stop`
- `update_driver_location`

Catatan penting versi terbaru:

- driver dashboard sekarang sudah mengenal:
  - `tracking mode`
  - `navigation_url`
  - pengiriman lokasi berkala

## Step 14: Pahami route monitoring dan route history

File:

- `frontend/src/pages/admin/RouteMonitoring.jsx`
- `frontend/src/pages/admin/RouteHistory.jsx`
- `backend/app/services/route_service.py`
- `frontend/src/locales/en/admin.js`
- `frontend/src/locales/id/admin.js`

Tujuan:

- memahami pemisahan antara planning workspace, monitoring, dan histori

Konsep terbaiknya:

- `Route Optimization` = planning workspace
- `Route Monitoring` = control tower operasional aktif
- `Route History` = arsip run dan eksekusi

Yang dicari saat membaca:

- bagaimana `get_route_monitoring()` dibentuk
- bagaimana `get_route_history()` dibentuk
- bagaimana `All service dates` ditangani
- bagaimana latest location masuk ke monitoring

## Step 15: Pahami route geometry, OSRM, dan tracking mode

File:

- `backend/app/services/route_runtime.py`
- `docker-compose.yml`
- `ROUTING_TRACKING_STACK_CHECKLIST.md`

Tujuan:

- memahami upgrade dari garis lurus ke jalan asli
- memahami mode dev vs pilot vs production

Yang dicari saat membaca:

- `ROUTE_GEOMETRY_MODE`
- `OSRM_BASE_URL`
- `DRIVER_TRACKING_MODE`
- `DRIVER_TRACKING_INTERVAL_SECONDS`

Konsep penting:

- `mock` = aman untuk development, hemat limit
- `lite` = semi-real untuk pilot
- `live` = siap menuju production kecil

## 7. Template Membaca Satu Fitur Supaya Tidak Bingung

Saat membaca satu fitur, gunakan pola tetap ini:

1. mulai dari page frontend
2. cek file `lib/*Api.js` yang dipanggil
3. cari endpoint backend yang sesuai
4. baca service yang dipanggil endpoint itu
5. cocokkan ke tabel database yang dipakai
6. kalau fitur berat, cek apakah worker atau runtime mode ikut bermain

Template berpikirnya:

`Page -> API Client -> FastAPI Router -> Service -> Table / Worker / External Runtime`

Contoh untuk route detail:

`RouteDetail.jsx -> routeApi.js -> api/route.py -> route_service.py + route_runtime.py -> routes + route_stops + driver_locations`

## 8. Bagian yang Paling Bernilai untuk Dipahami Dulu

Kalau waktu belajarnya terbatas, prioritaskan:

- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/lib/api.js`
- `backend/app/main.py`
- `backend/app/api/auth.py`
- `backend/app/services/resource_service.py`
- `backend/app/services/pickup_service.py`
- `backend/app/services/pickup_generation_service.py`
- `backend/app/services/optimization_service.py`
- `backend/app/services/optimization/algorithms.py`
- `backend/app/services/route_service.py`
- `backend/app/services/route_runtime.py`
- `backend/db/migrations/003_create_route_foundation.sql`
- `backend/db/migrations/005_add_optimization_worker_queue.sql`
- `backend/db/migrations/006_add_route_geometry_and_driver_tracking.sql`

## 9. Bagian yang Masih Perlu Diingat Saat Belajar

Beberapa area belum perlu dijadikan fokus utama saat awal:

- sebagian modul procurement masih cenderung presentational
- beberapa area account/vendor bukan pusat flow route
- realtime saat ini masih mode yang aman untuk dev/pilot, belum full production-scale
- route geometry lama yang sudah tersimpan tidak otomatis berubah saat mode routing diganti

Maknanya:

- fokus dulu pada alur admin -> pickup -> optimization -> route -> driver -> monitoring

## 10. Checklist Praktis Belajar Codebase Ini

Checklist sesi 1:

- pahami routing aplikasi
- pahami login, session, dan role
- pahami API client frontend

Checklist sesi 2:

- pahami master data
- pahami account approval
- pahami pola CRUD resource

Checklist sesi 3:

- pahami `pickup_jobs`
- pahami generate pickup jobs
- pahami status `request_status` vs `optimization_status`

Checklist sesi 4:

- pahami `optimization_runs`, `clusters`, `routes`, `route_stops`
- pahami flow queue dan worker
- pahami peran GA vs peran OSRM

Checklist sesi 5:

- pahami route detail
- pahami assignment driver
- pahami start route dan complete stop

Checklist sesi 6:

- pahami route monitoring
- pahami route history
- pahami `driver_locations`
- pahami mode `mock / lite / live`

## 11. Tips Belajar Konsep-Konsepnya Supaya Lebih Mudah

### 1. Jangan pelajari semuanya sebagai “fitur UI”

Lihat project ini sebagai gabungan 5 konsep:

- auth dan access control
- operational master data
- workflow pipeline
- optimization engine
- execution dan observability

Kalau konsepnya kebaca, file-file akan terasa lebih mudah dipetakan.

### 2. Bedakan “planning” dan “execution”

Ini konsep yang paling sering membingungkan:

- `Route Optimization` = planning
- `Route Monitoring` = execution monitoring
- `Route History` = audit dan arsip

Kalau tiga ini tercampur di kepala, pembacaan kode akan terasa kacau.

### 3. Bedakan “sequence engine” dan “road engine”

Konsep penting:

- GA = menentukan urutan stop
- OSRM = menentukan geometry jalan yang realistis

Jangan berharap satu modul menyelesaikan dua hal ini sekaligus.

### 4. Bedakan “web request” dan “background work”

Konsep worker penting dipahami seperti ini:

- backend request = cepat, menerima perintah
- worker = lambat, mengerjakan proses berat

Ini akan membantu memahami kenapa UI sekarang sering membaca `queued`, `clustering`, atau `optimizing`.

### 5. Belajar dari data shape, bukan cuma function name

Saat bingung, lihat objek penting:

- `pickup_job`
- `optimization_run`
- `cluster`
- `route`
- `route_stop`
- `driver_location`

Kalau kamu tahu bentuk data dan status-statusnya, service akan jauh lebih mudah dibaca.

### 6. Pakai pertanyaan belajar yang konsisten

Saat membuka file baru, tanyakan:

1. file ini menerima input dari mana
2. file ini mengubah data apa
3. output file ini dipakai siapa
4. state terpenting apa yang dijaga
5. apakah file ini sinkron, background, atau realtime

## 12. Urutan Satu Kalimat Paling Singkat

Kalau ingin versi super singkat, urutan terbaik memahami codebase ini adalah:

`AppRoutes -> Auth -> API client frontend -> main.py -> router backend -> resource flow -> pickup flow -> migration route tables -> optimization orchestrator + worker -> route service -> route runtime -> driver dashboard -> monitoring/history`

## 13. Dokumen Pendamping yang Wajib Dibaca Setelah Ini

- [ROUTING_TRACKING_STACK_CHECKLIST.md](/Users/mels/Documents/Uni/My Project/logistic-system/ROUTING_TRACKING_STACK_CHECKLIST.md)

Dokumen itu lebih fokus pada:

- apa yang sudah selesai untuk stack `Leaflet + OSM + OSRM + Supabase Realtime`
- mana yang masih mode dev
- langkah upgrade ke production

## 14. Kesimpulan

Cara paling sehat mempelajari codebase ini adalah:

- lihat peta aplikasi dulu
- pahami auth dan siapa user-nya
- pahami alur request frontend ke backend
- pahami master data
- pahami pickup jobs
- pahami optimization run dan worker
- pahami route detail dan assignment driver
- pahami monitoring dan history
- pahami geometry route, OSRM, dan tracking mode

Kalau urutan ini diikuti, pembelajaran akan terasa sambung:

- dari tampilan
- ke aturan akses
- ke flow request
- ke business logic
- ke struktur data
- ke proses background
- ke monitoring lapangan

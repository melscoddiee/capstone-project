# Codebase Learning Flow

Panduan ini dibuat khusus untuk branch `feature/routefondation` karena branch ini saat ini paling lengkap untuk memahami alur utama sistem.

Tujuan dokumen ini:
- memberi peta belajar codebase dari level paling dasar sampai alur bisnis inti
- membantu memahami hubungan FE, BE, auth, database, dan route optimization
- menjelaskan urutan belajar yang paling mengalir

## 1. Gambaran Besar Project

Project ini adalah sistem logistik full-stack.

Komponen utamanya:
- `frontend/`: tampilan aplikasi yang dipakai user
- `backend/`: API dan logika bisnis
- `backend/db/migrations/`: struktur tabel database
- `Supabase`: auth + data storage utama

Analogi sederhananya:
- frontend = dashboard dan layar kontrol
- backend = petugas operasional di balik layar
- database = gudang arsip dan data transaksi
- routes = jalur jalan yang menghubungkan user ke layar tertentu

## 2. Cara Paling Tepat Memandang Branch Ini

Branch ini paling enak dipahami dengan sudut pandang **alur bisnis**, bukan sekadar folder.

Alur bisnis intinya:
1. user login dan dikenali role-nya
2. admin mengelola akun dan master data operasional
3. pickup jobs dibuat dari schedule
4. pickup jobs masuk ke proses route optimization
5. route hasil optimasi di-assign ke driver
6. driver menjalankan route dan menyelesaikan stop

Kalau dianalogikan ke dunia nyata:
- auth = cek identitas orang yang masuk gedung
- master data = daftar kendaraan, driver, depot, titik pickup
- pickup jobs = daftar tugas lapangan hari itu
- optimization = menyusun tugas jadi rute yang efisien
- driver execution = pelaksanaan tugas di lapangan

## 3. Mulai Dari FE atau BE?

Urutan terbaik untuk branch ini:
- mulai tipis dari FE
- lalu masuk dalam ke BE
- lalu balik lagi ke FE untuk melihat hasil akhirnya

Kenapa tidak langsung FE semua?
- karena FE memberi gambaran halaman dan perjalanan user
- tetapi makna bisnis paling penting justru ada di backend service

Kenapa tidak langsung BE semua?
- karena tanpa melihat FE dulu, kita tidak tahu konteks layar, role, dan flow user

Jadi pola belajarnya adalah:
1. lihat peta tampilan dulu
2. pahami aturan akses user
3. masuk ke service backend
4. cocokkan lagi ke halaman frontend

## 4. Peta Folder yang Perlu Diprioritaskan

### Frontend
- `frontend/src/main.jsx`
- `frontend/src/App.jsx`
- `frontend/src/routes/AppRoutes.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/utils/authFlow.js`
- `frontend/src/lib/`
- `frontend/src/pages/admin/`
- `frontend/src/pages/driver/`

### Backend
- `backend/app/main.py`
- `backend/app/api/`
- `backend/app/services/`
- `backend/app/core/supabase_client.py`
- `backend/app/schemas/`
- `backend/db/migrations/`

### Yang jangan dijadikan fokus awal
- `backend/app/models/`
- `backend/app/db/`
- `backend/app/scemas/`

Catatan:
- di branch ini, pusat logika aktif ada di `services`
- backend lebih sering akses data langsung lewat `supabase_admin.table(...)`
- jadi jangan berasumsi ORM model adalah pusat sistem

## 5. Urutan Belajar Terbaik

## Step 1: Masuk lewat pintu utama frontend

File:
- `frontend/src/main.jsx`
- `frontend/src/App.jsx`
- `frontend/src/routes/AppRoutes.jsx`

Tujuan:
- memahami aplikasi dimulai dari mana
- memahami siapa membuka halaman apa
- memahami URL mana menuju komponen mana

Yang dicari saat membaca:
- aplikasi dirender dari file mana
- router diletakkan di mana
- halaman publik dan halaman protected apa saja
- role apa saja yang ada

Analogi:
- ini seperti melihat denah mall sebelum masuk toko-tokonya

## Step 2: Pahami mekanisme login, session, dan role

File:
- `frontend/src/context/AuthContext.jsx`
- `frontend/src/routes/ProtectedRoute.jsx`
- `frontend/src/utils/authFlow.js`
- `frontend/src/lib/supabase.js`

Tujuan:
- memahami bagaimana user login dikenali
- memahami kenapa ada user yang boleh masuk halaman tertentu dan ada yang tidak
- memahami status seperti `draft`, `submitted`, `approved`

Yang dicari saat membaca:
- bagaimana session diambil dari Supabase
- bagaimana profile dibaca dari tabel `profiles`
- bagaimana redirect ditentukan setelah login
- bagaimana role dan approval status memengaruhi akses halaman

Analogi:
- `AuthContext` = kartu identitas digital user
- `ProtectedRoute` = satpam penjaga pintu
- `authFlow` = aturan pintu mana yang boleh dibuka oleh siapa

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
- bagaimana token auth dipasang di header
- endpoint mana dipanggil untuk fitur tertentu

Analogi:
- file di `lib/` ini adalah kurir yang membawa permintaan dari UI ke backend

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
- prefix endpoint seperti `/admin`, `/pickup`, `/route`
- role restriction di tiap router

Analogi:
- file API adalah loket-loket layanan
- mereka menerima request lalu meneruskannya ke staf operasional di service

## Step 5: Masuk ke master data operasional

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
- belum ada rute, tapi kendaraan, sopir, titik pickup, dan jadwalnya harus ada dulu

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
- bagaimana status akun diubah
- bagaimana role final ditetapkan

Analogi:
- ini seperti HR dan admin operasional yang memverifikasi orang sebelum boleh bekerja di sistem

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
- bagaimana pickup dikirim ke optimization queue

Analogi:
- `pickup_jobs` = daftar pekerjaan pickup untuk hari tertentu
- ini seperti daftar order yang siap dibagikan ke armada

## Step 8: Pahami fondasi tabel route

File:
- `ROUTE_FOUNDATION.md`
- `backend/db/migrations/003_create_route_foundation.sql`
- `backend/db/migrations/004_add_pickup_metadata_staging.sql`

Tujuan:
- memahami struktur data inti sebelum membaca engine optimasi

Tabel terpenting:
- `pickup_jobs`
- `optimization_runs`
- `clusters`
- `routes`
- `route_stops`
- `drivers`
- `vehicles`
- `depots`

Yang dicari saat membaca:
- satu tabel mewakili objek apa
- hubungan antar tabel bagaimana
- tabel mana itu input, proses, dan output

Analogi:
- migration SQL adalah blueprint gudang data
- kalau service adalah SOP kerja, maka migration adalah bentuk rak-rak penyimpanannya

## Step 9: Pahami route optimization flow

File:
- `frontend/src/pages/admin/RouteOptimization.jsx`
- `frontend/src/components/maps/ClusterOverviewMap.jsx`
- `backend/app/services/optimization_service.py`
- `backend/app/schemas/route.py`

Tujuan:
- memahami bagaimana pickup jobs diubah menjadi cluster lalu route

Urutan logikanya:
1. ambil pickup jobs yang siap
2. buat optimization run
3. cluster jobs
4. optimalkan urutan rute
5. simpan route dan stop

Yang dicari saat membaca:
- `create_optimization_run`
- `generate_clusters_for_run`
- `optimize_run`
- `adjust_cluster`
- `get_route_detail`

Analogi:
- ini seperti dispatcher yang menerima banyak tugas pickup lalu membagi tugas itu ke beberapa kendaraan dengan urutan jalan terbaik

## Step 10: Pahami route detail dan assignment driver

File:
- `frontend/src/pages/admin/RouteDetail.jsx`
- `backend/app/services/route_service.py`

Tujuan:
- memahami bagaimana route hasil optimasi diberikan ke driver

Yang dicari saat membaca:
- bagaimana route di-assign ke driver
- kenapa route status berubah
- bagaimana detail stop disusun

Analogi:
- setelah dispatcher selesai menyusun rute, rute itu diberikan ke sopir tertentu untuk dieksekusi

## Step 11: Pahami driver execution flow

File:
- `frontend/src/pages/driver/DriverDasboard.jsx`
- `backend/app/api/driver.py`
- `backend/app/services/route_service.py`

Tujuan:
- memahami bagaimana driver melihat tugas dan menandai stop selesai

Yang dicari saat membaca:
- `get_driver_dashboard`
- `start_driver_route`
- `complete_driver_stop`

Analogi:
- ini adalah fase pelaksanaan lapangan
- rute yang sudah dirancang sekarang benar-benar dijalankan oleh driver

## 6. Alur Membaca Satu Fitur Supaya Tidak Bingung

Saat membaca satu fitur, gunakan pola tetap ini:

1. mulai dari page frontend
2. cek file `lib/*Api.js` yang dipanggil
3. cari endpoint backend yang sesuai
4. baca service yang dipanggil endpoint itu
5. cocokkan ke tabel database yang dipakai

Template berpikirnya:

`Page -> API Client -> FastAPI Router -> Service -> Supabase Table`

Contoh untuk route detail:

`RouteDetail.jsx -> routeApi.js -> api/route.py -> services/route_service.py + optimization_service.py -> routes + route_stops + drivers`

## 7. Bagian yang Paling Bernilai untuk Dipahami Dulu

Kalau waktu belajarnya terbatas, prioritaskan bagian ini:
- `AppRoutes.jsx`
- `AuthContext.jsx`
- `ProtectedRoute.jsx`
- `api.js`
- `main.py`
- `resource_service.py`
- `pickup_service.py`
- `pickup_generation_service.py`
- `optimization_service.py`
- `route_service.py`
- `003_create_route_foundation.sql`

Ini adalah tulang punggung branch ini.

## 8. Bagian yang Masih Campuran atau Belum Jadi Fokus Awal

Beberapa area belum perlu dijadikan fokus utama saat awal belajar:
- modul procurement banyak memakai mock data
- vendor dashboard lebih dominan tampilan
- beberapa path di sidebar belum sepenuhnya sinkron dengan route final
- folder `backend/app/scemas/` adalah typo/duplikat dan bukan pusat alur aktif

Maknanya:
- jangan panik kalau ada area yang terasa belum sepenuhnya nyambung
- fokus dulu pada alur admin -> pickup -> route -> driver

## 9. Checklist Praktis Belajar Branch Ini

Checklist sesi 1:
- pahami alur login
- pahami role user
- pahami public route vs protected route

Checklist sesi 2:
- pahami master data
- pahami akun dan approval

Checklist sesi 3:
- pahami `pickup_jobs`
- pahami status pickup
- pahami generate dan validate batch

Checklist sesi 4:
- pahami `optimization_runs`, `clusters`, `routes`, `route_stops`
- pahami flow cluster lalu optimize

Checklist sesi 5:
- pahami assignment driver
- pahami start route dan complete stop

## 10. Urutan Satu Kalimat Paling Singkat

Kalau ingin versi super singkat, urutan terbaik memahami branch ini adalah:

`AppRoutes -> Auth -> API client frontend -> main.py -> router backend -> resource service -> pickup flow -> route foundation tables -> optimization service -> route service -> driver dashboard`

## 11. Kesimpulan

Branch `feature/routefondation` paling enak dipahami dengan alur berikut:
- lihat peta aplikasi dulu
- pahami siapa user-nya
- pahami bagaimana request berjalan
- pahami master data
- pahami pickup jobs
- pahami engine route optimization
- pahami eksekusi driver

Kalau urutannya diikuti seperti ini, pembelajaran akan terasa sambung:
- dari tampilan
- ke aturan akses
- ke alur request
- ke logika bisnis
- ke struktur data
- ke proses lapangan

# FAQ

FAQ ini ditulis terutama dalam Bahasa Indonesia karena user aplikasi mungkin bertanya dalam Bahasa Indonesia. Jawaban dibuat ringkas agar cocok untuk chatbot.

## Admin

### 1. Apa fungsi admin di aplikasi ini?

Admin mengelola data operasional, pickup jobs, resource, route optimization, assign driver, route monitoring, history, issue summary, dan account management.

### 2. Bagaimana cara membuat rute?

Mulai dari Pickup Data: generate dan validate pickup jobs untuk service date. Lalu send to optimization, buka Route Optimization, generate clusters, run optimization, dan assign driver dari Route Detail.

### 3. Apa itu pickup jobs?

Pickup jobs adalah daftar tugas pickup untuk tanggal layanan tertentu. Jobs ini menjadi input route optimization.

### 4. Apa itu service date?

Service date adalah tanggal operasional. Route, pickup jobs, monitoring, dan history biasanya difilter berdasarkan tanggal ini.

### 5. Kenapa route optimization kosong?

Kemungkinan pickup jobs belum dibuat, belum divalidasi, belum dikirim ke optimization, cluster belum dibuat, atau data depot/vehicle/pickup node belum lengkap.

### 6. Apa itu clusters?

Clusters adalah kelompok pickup jobs yang dipakai sebagai dasar pembuatan rute dan pembagian kendaraan.

### 7. Admin bisa assign driver di mana?

Admin bisa assign driver dari halaman Route Detail setelah route dibuat.

### 8. Kenapa driver tidak muncul saat assign?

Kemungkinan driver belum aktif, belum approved/sync ke driver master, atau sedang punya route aktif yang bentrok.

### 9. Bisa reassign route completed?

Tidak. Completed atau cancelled routes tidak bisa reassigned menurut aturan backend saat ini.

### 10. Apa yang harus dicek sebelum optimization?

Cek pickup jobs, depot, vehicle, pickup nodes, pickup schedules, koordinat, dan service date.

### 10a. Setelah register kenapa saya belum masuk dashboard final?

Karena akun non-admin bisa masuk flow pending-access dulu. Status `draft` diarahkan ke `/onboarding`, sedangkan status `submitted` diarahkan ke `/waiting-approval` sampai review selesai.

### 10b. Login bisa pakai apa saja?

Login menerima username atau email. Jika user memasukkan username, sistem akan mencari email profile yang terkait lebih dulu.

### 10c. Apa itu Scheduler di Route Optimization?

Scheduler adalah kartu informasi di halaman Route Optimization yang menampilkan kapan batch/automation berikutnya berjalan (`next_run_at`) dan intervalnya (`Every X minutes`). Ini bukan jadwal pickup customer dan bukan assign driver.

### 10d. Kalau ada Scheduler, apakah route otomatis langsung dibuat?

Tidak selalu. Workflow tetap perlu service date yang benar, pickup jobs, validate batch jika masih ada draft, generate clusters, lalu run optimization. Scheduler hanya memberi informasi batch window/next run.

## Driver

### 11. Driver bisa melihat halaman apa saja?

Driver bisa membuka Dashboard, Route, History, Notifications, dan Profile.

### 12. Kenapa driver tidak melihat route?

Mungkin route belum di-assign, service date salah, akun belum aktif/approved, atau rute tersebut sudah masuk history.

### 13. Apa fungsi Start Route?

Start Route memulai eksekusi rute dan mengubah status menjadi in progress.

### 14. Apa fungsi Navigate?

Navigate membuka Google Maps menuju koordinat next stop.

### 15. Apa fungsi Confirm Pickup?

Confirm Pickup menandai stop saat ini selesai, refresh dashboard, memindahkan posisi visual driver ke stop itu, dan menyorot segment menuju stop berikutnya.

### 16. Apakah driver map pakai GPS live?

Tidak untuk demo saat ini. Progress map bersifat manual/event-based setelah Confirm Pickup.

### 17. Apakah backend punya endpoint lokasi driver?

Ya, ada endpoint `POST /driver/me/routes/{route_id}/location`, tetapi driver UI demo tidak mengirim GPS periodik.

### 18. Kapan pakai Cannot Take Route?

Gunakan sebelum route berjalan jika driver tidak bisa mengambil assignment.

### 19. Kapan pakai Emergency Stop?

Gunakan saat route sudah in progress dan driver harus berhenti karena keadaan darurat atau kendala serius.

### 20. Kenapa Emergency Stop disabled?

Emergency Stop hanya untuk route in progress. Jika route belum berjalan, gunakan Cannot Take Route. Jika completed, action tidak tersedia.

### 21. Kenapa route lama tidak muncul di Route?

Route page hanya menampilkan active route untuk service date yang dipilih. Rute lama ada di History.

### 22. Bagaimana cari history lama?

Buka History lalu gunakan search service date di driver workspace.

### 23. Apa isi Profile driver?

Profile menampilkan avatar initials, nama, driver code, email/phone jika ada, assigned vehicle, depot/site, status, dan logout.

### 24. Apakah driver bisa upload foto profile?

Pada pending onboarding driver, profile photo justru termasuk dokumen wajib. Yang belum ada adalah alur upload foto profile bebas di workspace driver final seperti fitur profile editor umum.

### 24a. Dokumen apa saja yang wajib untuk driver?

KTP, SIM, STNK, vehicle photo, dan profile photo.

### 24b. Field apa saja yang wajib diisi driver saat onboarding?

Selain nama, username, dan phone, driver juga wajib mengisi tanggal lahir, alamat terstruktur, kontak darurat, nama kendaraan, plat nomor, tipe kendaraan, fuel type, kapasitas bag, dan fuel efficiency.

### 24c. Berapa batas upload file driver?

Saat ini maksimal 2 MB per file. Dokumen menerima format `.jpg`, `.jpeg`, `.png`, `.pdf`, sedangkan foto menerima `.jpg`, `.jpeg`, `.png`, `.webp`.

### 24d. Kenapa profile driver tidak bisa diedit?

Jika status pending sudah `submitted`, profile biasanya terkunci untuk review. Kalau status `send_back` atau `rejected`, user bisa edit lagi lalu submit ulang.

## OSRM And Route Optimization

### 25. Apa itu OSRM?

OSRM adalah routing engine untuk menghitung jarak, durasi, dan bentuk rute berdasarkan jaringan jalan.

### 26. Apa bedanya OSRM dan straight line?

OSRM mengikuti jaringan jalan. Straight line/haversine hanya menghitung garis langsung antar titik sebagai fallback.

### 27. Kenapa route terlihat garis lurus?

Kemungkinan OSRM tidak aktif, URL OSRM kosong, OSRM server mati, map data belum disiapkan, request timeout, atau koordinat invalid.

### 28. Apa itu route geometry?

Route geometry adalah kumpulan titik latitude/longitude untuk menggambar rute di map.

### 29. Apa arti `route_geometry_source=osrm`?

Artinya geometry rute berasal dari OSRM road-network route.

### 30. Apa arti `route_geometry_source=mock_straight_line`?

Artinya sistem memakai fallback garis lurus karena OSRM tidak tersedia atau tidak valid.

### 31. OSRM butuh data map lokal?

Ya. OSRM perlu prepared map data agar bisa menghitung route berdasarkan jalan.

### 32. Apa itu OSRM Table API?

OSRM Table API menghitung matrix jarak/durasi antar depot dan pickup jobs untuk membantu optimization.

### 33. Apa itu OSRM Route API?

OSRM Route API menghasilkan geometry rute yang bisa digambar di map.

## Monitoring, History, Issues

### 34. Apa isi Route Monitoring?

Monitoring menampilkan routes per service date, status, driver, vehicle, progress stop, next stop, issue count, dan latest location jika ada.

### 35. Apa beda monitoring dan history?

Monitoring fokus route yang sedang/akan berjalan pada service date. History fokus review route lama dan execution summary.

### 36. Apa itu Issue Summary?

Issue Summary merangkum issue seperti emergency stop dan route rejection berdasarkan service date.

### 37. Apakah rejected route masuk history?

Ya. Driver History bisa menampilkan rejected route.

### 38. Apakah interrupted route masuk history?

Ya. Emergency Stop/Interrupted route masuk history dan issue summary.

### 39. Kenapa old in-progress route masuk History?

Karena Route page hanya untuk active route pada selected service date. Older in-progress route ditampilkan sebagai history.

### 40. Apa arti warning badge di history?

Badge warning menunjukkan route punya issue, rejected, interrupted, cancelled, atau perlu review.

## Vendor And Procurement

### 41. Vendor portal sudah selesai?

Belum. Vendor portal masih In development. Tetapi vendor sudah punya alur inti seperti register/login, profile atau company profile dasar, upload/link dokumen onboarding, review admin, dan summary hasil evaluasi. Yang belum boleh dianggap production-ready penuh adalah analytics, notifications, dan keseluruhan portal vendor end-to-end.

### 42. Procurement module sudah production-ready?

Belum. Procurement masih In development. Vendor registry dan evaluasi support sudah ada di codebase, tetapi sebagian UI masih mock/prototype dan keputusan akhir tetap di reviewer procurement.

### 43. Apakah AHP sudah production?

Belum. AHP ditampilkan di prototype procurement UI, tetapi jangan dianggap production scoring final.

### 44. Apakah Random Forest dan XGBoost berjalan real?

Jangan dijelaskan sebagai pipeline production final. Backend punya struktur evaluasi dan field ML/support, tetapi UI procurement masih belum boleh dianggap sistem scoring production matang penuh.

### 45. Procurement bisa lihat vendor?

Ya. Ada Vendor Registry UI dan endpoint procurement untuk list vendor accounts. Namun modul keseluruhan tetap masih In development.

### 45b. Vendor bisa upload dokumen?

Ya, pada level onboarding/profile vendor. Ada helper upload file vendor dan link dokumen ke record vendor. Tetapi jangan dijelaskan seolah seluruh vendor portal sudah production-ready penuh.

### 45c. Vendor bisa lihat hasil evaluasi?

Vendor bisa melihat summary hasil evaluasi yang dipublikasikan, seperti status review, insight, recommendation, dan decision note. Jangan klaim vendor melihat seluruh detail internal scoring procurement.

### 45a. Apa arti status approval seperti draft, send_back, dan on_hold?

`draft` berarti onboarding belum selesai. `submitted` berarti menunggu review. `send_back` berarti admin meminta revisi. `on_hold` berarti review ditahan sementara. `approved` membuka workspace final. `rejected` berarti request ditolak.

## Customer

### 45d. Customer bisa membuka halaman apa saja?

Customer bisa membuka Dashboard, Service Registration, Pickup Status/Jadwal, dan Profile. Mobile memakai bottom navigation untuk Beranda, Jadwal, dan Profil.

### 45e. Kenapa customer belum melihat jadwal pickup?

Cek urutannya: registrasi layanan harus ada, aplikasi harus approved, pembayaran harus paid, subscription harus active, lalu pickup job atau pickup schedule harus tersedia. Kalau active tetapi belum ada `next_pickup`, biasanya job operasional untuk service date tersebut belum dibuat.

### 45f. Kenapa tombol bayar muncul?

Tombol bayar muncul saat application sudah `auto_approved`, payment belum `paid`, dan subscription masih `pending_payment`. Sistem memakai checkout URL yang sudah ada atau membuat payment link baru.

### 45g. Kenapa Continue to Payment disabled di service registration?

Biasanya ada field wajib yang belum valid: koordinat belum di Bali, address belum lengkap, pickup day belum sesuai frekuensi, belum pilih paket, durasi bukan 6-36 bulan, business name kosong untuk tipe business, atau tax information kosong saat tax invoice dicentang.

### 45h. Apakah customer profile bisa edit semua data?

Belum. Customer profile saat ini terutama menampilkan data akun, identitas layanan, alamat pickup, dan subscription dari service registration. Untuk perubahan detail, user diarahkan ke support link atau service registration/update service jika tersedia.

## Chatbot

### 46. Chatbot bisa jawab apa?

Chatbot bisa menjelaskan fitur, workflow, troubleshooting, route optimization, OSRM, driver flow, admin flow, dan status vendor/procurement berdasarkan knowledge base.

### 47. Chatbot bisa baca database live?

Belum. Chatbot tidak bisa query database live kecuali nanti ditambah backend/n8n database tool.

### 48. Kenapa chatbot bilang webhook belum dikonfigurasi?

Karena `VITE_CHATBOT_WEBHOOK_URL` belum diset di env frontend atau dev server belum direstart.

### 49. Apa body webhook chatbot?

Frontend mengirim `{ message, role, pathname, language }` ke n8n webhook.

### 50. Apa response yang diharapkan chatbot?

Response ideal adalah `{ "reply": "jawaban" }`. Frontend juga mendukung plain text, `{ text }`, dan `{ output }`.

### 51. Apakah n8n bisa dijalankan lokal lewat Docker Compose?

Ya. n8n bisa dijalankan lokal lewat service `n8n` di `docker-compose.yml` dan dibuka di `http://localhost:5678`.

### 52. Apakah harus install n8n manual di laptop?

Tidak harus. Kalau pakai Docker Compose, kamu cukup menjalankan container n8n tanpa install n8n global.

### 53. Di mana knowledge base chatbot dibaca oleh n8n?

Pada setup Docker Compose lokal, folder `docs/chatbot-knowledge` dimount ke dalam container n8n sebagai `/data/chatbot-knowledge`.

### 54. Bagaimana supaya chatbot lebih terpercaya?

Sebaiknya response chatbot mengembalikan `reply`, `sources`, dan `confidence`, bukan hanya jawaban teks.

### 55. Kenapa jawaban chatbot masih bisa ketinggalan?

Karena chatbot RAG perlu ingest ulang saat file knowledge berubah. Kalau docs berubah tapi vector store tidak diperbarui, jawaban bisa tertinggal.

### 56. Kenapa akun bisa login tapi modul route tetap diblok?

Karena login berhasil tidak otomatis berarti semua modul terbuka. Route workflow saat ini dibatasi ke scope EcoBali pilot, jadi user dengan site di luar scope bisa melihat gate/blokir walau akun valid.

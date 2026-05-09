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

Belum. UI hanya menyediakan placeholder untuk future photo upload.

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

Belum. Vendor portal masih In development. Dashboard ada, tetapi upload dokumen, analytics, notifications, dan real evaluation result belum lengkap.

### 42. Procurement module sudah production-ready?

Belum. Procurement masih In development dan banyak memakai mock/prototype data.

### 43. Apakah AHP sudah production?

Belum. AHP ditampilkan di prototype procurement UI, tetapi jangan dianggap production scoring final.

### 44. Apakah Random Forest dan XGBoost berjalan real?

Belum sebagai production pipeline di current codebase. UI menampilkan konsep/model output berbasis mock/prototype data.

### 45. Procurement bisa lihat vendor?

Ada Vendor Registry UI dan endpoint untuk list vendor accounts, tetapi modul keseluruhan masih In development.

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

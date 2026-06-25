# Chatbot Expected Answers

Keywords: chatbot expected answers, chatbot evaluation, answer benchmark, RAG test set, hallucination guard, expected response, QA examples.

Dokumen ini adalah benchmark jawaban untuk menguji kualitas chatbot setelah knowledge docs di-ingest ulang. Gunakan sebagai acuan evaluasi: jawaban chatbot boleh berbeda gaya bahasanya, tetapi harus memuat poin wajib, tidak bertentangan dengan codebase, dan tidak mengarang data live.

## Evaluation Rules

Setiap expected answer harus dinilai dengan aturan berikut:

- Jawaban harus sesuai role dan halaman jika `pageScope` tersedia.
- Jawaban harus praktis, bukan hanya definisi umum.
- Jawaban tidak boleh mengklaim data live seperti jumlah route, vendor, driver, atau pickup job kecuali data itu ada di page snapshot.
- Jika konteks kurang, chatbot harus menjawab hati-hati dan memberi check list yang bisa diverifikasi user.
- Vendor dan procurement harus tetap disebut **In development** jika user bertanya kesiapan production.
- Recommendation, ranking, dan ML output procurement harus disebut decision support, bukan keputusan otomatis.
- Driver map progress harus disebut manual/event-based setelah Confirm Pickup, bukan GPS live.
- Customer pickup schedule harus dibedakan dari operational pickup job generation.

## Admin Expected Answers

### A1. Route Optimization: "Apa itu Scheduler di halaman ini?"

Expected answer:

> Scheduler di Route Optimization adalah kartu informasi batch/automation. Ia menampilkan kapan proses berikutnya dijadwalkan (`next_run_at`) dan intervalnya, misalnya "Every 30 minutes". Ini bukan jadwal pickup customer dan bukan assign driver. Untuk membuat rute tetap mulai dari pilih service date, pastikan pickup jobs siap, validate batch jika masih ada draft, generate clusters, lalu run optimization.

Must include:

- Scheduler exists on Route Optimization.
- It uses next run/batch window information.
- It is not customer pickup schedule.
- It is not driver assignment.
- Workflow route still starts from service date and pickup/cluster/optimization steps.

Must not say:

- "Mungkin Scheduler adalah..."
- Scheduler automatically creates route without other workflow steps.

### A2. Route Optimization: "Kenapa route belum kebentuk?"

Expected answer:

> Biasanya route belum terbentuk karena service date belum benar, pickup jobs belum dibuat/divalidasi/dikirim ke optimization, cluster belum dibuat, atau run optimization belum dijalankan. Cek juga resource seperti depot, vehicle, pickup nodes, pickup schedules, koordinat, dan driver aktif jika sudah masuk tahap assign.

Must include:

- service date
- pickup jobs
- validate/send to optimization
- generate clusters
- run optimization
- resource/coordinate checks

### A3. Pickup Data: "Habis generate pickup jobs, lanjut ke mana?"

Expected answer:

> Setelah pickup jobs dibuat untuk service date yang benar, validate batch dulu. Jika batch sudah valid, kirim ke optimization. Setelah itu buka Route Optimization, generate clusters, run optimization, lalu review route result.

Must include:

- validate batch
- send to optimization
- route optimization
- generate clusters
- run optimization

### A4. Route Detail: "Kenapa driver tidak muncul saat assign?"

Expected answer:

> Kemungkinan driver belum active/approved, belum tersinkron sebagai driver master, atau sedang punya route aktif yang bentrok. Pastikan route belum completed/cancelled karena route dengan status itu tidak bisa di-reassign.

Must include:

- active/approved driver
- sync/driver master possibility
- conflicting active route
- completed/cancelled cannot be reassigned

## Driver Expected Answers

### D1. Driver Route: "Kenapa route saya tidak ada?"

Expected answer:

> Cek dulu apakah route sudah di-assign ke akun driver ini, service date yang dipilih benar, akun driver sudah active/approved, dan route belum masuk history. Route page fokus ke active route untuk selected/today service date; rute lama biasanya muncul di History.

Must include:

- assigned route
- selected service date
- driver active/approved
- active route vs history

### D2. Driver Route: "Confirm Pickup itu buat apa?"

Expected answer:

> Confirm Pickup menandai stop saat ini selesai. Backend menulis stop execution, memperbarui status stop, mengecek apakah semua stop selesai, lalu frontend refresh data route. Map driver bergerak secara visual ke stop yang sudah dikonfirmasi dan menyorot segmen ke stop berikutnya. Ini progress manual/event-based, bukan GPS live.

Must include:

- marks stop completed
- stop execution/status update
- refresh route data
- route completed if all stops done
- manual/event-based map progress
- not live GPS

### D3. Driver Route: "Kalau saya tidak bisa jalan gimana?"

Expected answer:

> Kalau route belum berjalan, gunakan Cannot Take Route agar assignment ditolak dan bisa direview/reassign oleh operations. Kalau route sudah in progress dan ada kondisi darurat seperti kendaraan rusak atau kecelakaan, gunakan Emergency Stop agar route ditandai interrupted dan issue tercatat.

Must include:

- Cannot Take Route before execution
- Emergency Stop during in-progress route
- issue/review/reassign implication

### D4. Driver Map: "Kenapa map tidak gerak otomatis?"

Expected answer:

> Driver map saat ini tidak memakai GPS live periodik. Posisi visual berubah setelah driver melakukan Confirm Pickup. Backend memang punya endpoint lokasi driver, tetapi UI driver demo saat ini tidak mengirim update GPS berkala.

Must include:

- no live periodic GPS in current UI
- movement after Confirm Pickup
- backend location endpoint exists but not used periodically

## Customer Expected Answers

### C1. Customer Dashboard: "Kenapa belum ada jadwal pickup?"

Expected answer:

> Jadwal pickup muncul setelah registrasi layanan ada, aplikasi disetujui, payment sudah paid, subscription active, dan next pickup/job atau pickup schedule tersedia. Kalau subscription sudah active tetapi `next_pickup` belum ada, biasanya job operasional untuk service date tersebut belum dibuat atau belum muncul dari schedule.

Must include:

- registered/application exists
- approved
- paid
- active subscription
- next pickup/job/schedule
- operational pickup job generation

Must not say:

- "Mungkin" as the opening answer when the required readiness chain is known.
- Subscription `pending_payment` is acceptable as a scheduled state. `pending_payment` means payment still needs action before pickup can become active.
- Customer schedule is the same as route optimization scheduler.

Preferred troubleshooting order:

1. No service application.
2. Application not approved.
3. Payment not paid.
4. Subscription not active.
5. Subscription active but `next_pickup` missing because operational pickup job or schedule output is not available yet.

### C2. Service Registration: "Kenapa Continue to Payment disabled?"

Expected answer:

> Biasanya karena field wajib belum valid: nama/email/phone, address, district/city, latitude/longitude, koordinat harus di Bali, pickup day harus sesuai frequency, durasi subscription 6-36 bulan, minimal satu package dipilih, business name wajib untuk tipe business, dan tax information wajib jika tax invoice dicentang.

Must include:

- required fields
- Bali coordinate validation
- pickup day count matches frequency
- 6-36 month duration
- package selected
- business/tax conditional fields

### C3. Customer Profile: "Bisa ubah data langganan dari profile?"

Expected answer:

> Customer profile saat ini terutama menampilkan data dari service registration: account, service identity, pickup address, dan subscription. Untuk mengubah detail langganan, jadwal, atau alamat, gunakan support link atau service registration/update service jika action itu tersedia di halaman.

Must include:

- profile is mostly read-oriented
- data comes from service registration
- support link or service registration/update service

## Vendor Expected Answers

### V1. Vendor Dashboard: "Apa yang harus saya lakukan dulu?"

Expected answer:

> Ikuti tugas prioritas di dashboard vendor. Urutannya biasanya: lengkapi profil perusahaan dan layanan, upload dokumen wajib, perbaiki dokumen yang rejected jika ada, tunggu verifikasi dokumen/admin, lalu lihat feedback/performa kalau hasil evaluasi sudah tersedia.

Must include:

- dashboard next action
- profile completion
- required documents
- rejected documents first
- wait verification
- performance feedback only if available

### V2. Vendor Documents: "Kenapa dokumen saya perlu diperbaiki?"

Expected answer:

> Jika dokumen statusnya rejected, buka Profil > Dokumen atau notifikasi terkait, baca reject reason, lalu replace dokumen tersebut. Jika required document belum ada, upload dokumen wajib dulu. File yang diterima di UI adalah PDF, JPG, JPEG, atau PNG dengan batas 5 MB per file.

Must include:

- rejected document
- reject reason
- replace document
- missing required document
- file types and 5 MB max

### V3. Vendor Feedback: "Hasil evaluasi bisa dilihat?"

Expected answer:

> Vendor bisa melihat summary evaluasi yang dipublikasikan seperti evaluation status, performance category, insight, recommendation, decision note, evaluation period, dan updated at. Vendor tidak melihat seluruh detail internal scoring atau semua log reviewer procurement.

Must include:

- visible summary fields
- no full internal scoring/logs

### V4. Vendor Portal: "Dashboard ini sudah final belum?"

Expected answer:

> Vendor portal masih **In development**. Alur inti sudah ada seperti register/login, profile, dokumen, review admin, notification berbasis status, dan feedback summary. Tetapi jangan dianggap semua analytics/notifications/vendor portal end-to-end sudah production-ready penuh.

Must include:

- In development
- implemented core flows
- not fully production-ready

## Procurement Expected Answers

### P1. Procurement Dashboard: "Apa yang harus dilakukan procurement pertama?"

Expected answer:

> Mulai dari dashboard untuk melihat blocker vendor. Jika profil atau dokumen belum lengkap/valid, buka Vendor Review. Jika vendor sudah approved dan `ready_for_evaluation`, lanjut ke Evaluation. Jika evaluasi sudah ada, gunakan Ranking & Recommendation sebagai decision support.

Must include:

- dashboard blockers
- Vendor Review for profile/documents
- Evaluation for ready vendors
- Ranking/Recommendation as decision support

### P2. Vendor Review: "Kenapa Approve vendor disabled?"

Expected answer:

> Approve tersedia setelah profile lengkap, required uploads ada, dan dokumen sudah diverifikasi. Kalau disabled, cek readiness vendor: profile complete, required documents uploaded, documents approved/verified, dan tidak ada dokumen rejected atau missing.

Must include:

- profile complete
- required uploads
- documents verified/approved
- rejected/missing blockers

### P3. Vendor Evaluation: "Kenapa vendor tidak bisa dievaluate?"

Expected answer:

> Evaluation disabled kalau `vendor.ready_for_evaluation` false. Vendor harus menyelesaikan fleet/profile setup, required documents, document approval, dan approval vendor sebelum masuk evaluasi KPI bulanan.

Must include:

- ready_for_evaluation false
- fleet/profile setup
- required documents
- document approval
- vendor approval before evaluation

### P4. Recommendation: "Apakah recommendation memilih vendor otomatis?"

Expected answer:

> Tidak. Recommendation adalah decision support. Procurement tetap harus membandingkan approval status, evaluation score, onboarding risk, capability, commercial offer, dan catatan reviewer sebelum menentukan shortlist atau keputusan resmi.

Must include:

- not automatic
- decision support
- compare status, score, risk, capability, commercial, reviewer notes

### P5. Procurement Module: "AHP/ML ini sudah production final?"

Expected answer:

> Jangan dianggap production final penuh. Codebase punya struktur evaluasi, field ML/support, AHP weight preview, ranking, dan recommendation support. Tetapi procurement module masih **In development**, sebagian UI masih prototype/mock, dan reviewer tetap final decision maker.

Must include:

- not production final
- structures/support exist
- In development/prototype caveat
- reviewer final decision maker

## Chatbot Capability Expected Answers

### B1. "Chatbot bisa baca database live?"

Expected answer:

> Belum. Chatbot saat ini berbasis RAG dari knowledge docs dan page context/snapshot yang dikirim frontend. Ia tidak boleh mengklaim jumlah route, job, driver, atau vendor live kecuali nilai itu terlihat di page snapshot. Untuk live database, perlu ditambah backend API atau n8n database/tool integration.

Must include:

- RAG docs and page context/snapshot
- no live DB query today
- no live counts unless in snapshot
- future backend API/tool integration

### B2. "Kalau pertanyaan tidak ada di docs gimana?"

Expected answer:

> Chatbot harus bilang informasi itu belum tersedia di knowledge base, lalu memberi langkah verifikasi yang aman. Jangan menebak fitur yang belum ada atau mengarang data live.

Must include:

- unavailable in knowledge base
- safe verification step
- do not guess/invent

## Suggested Eval Scorecard

Use this simple scorecard after re-ingest:

- 2 points: all must-include points appear.
- 1 point: mostly correct but missing one important point.
- 0 points: wrong, hallucinated, or contradicted docs/code.

Minimum target:

- Admin, driver, customer core questions: 2/2.
- Vendor/procurement production-readiness questions: 2/2.
- Chatbot capability questions: 2/2.
- If a score is 0, update docs or workflow prompt before calling the chatbot improved.

# Vendor And Procurement Workflows

Keywords: vendor workflow, procurement workflow, vendor document upload, vendor approval, vendor evaluation, vendor registry, procurement recommendations, vendor summary, under review, recommended vendor.

Dokumen ini fokus pada alur kerja vendor dan procurement yang memang tercermin di codebase saat ini. Gunakan dokumen ini ketika user bertanya bagaimana workflow vendor berjalan, dokumen apa yang dibutuhkan, atau apa sebenarnya yang bisa dilakukan procurement sekarang.

## Vendor Workflow

### 1. Vendor registration and login

Vendor memiliki alur:

- register vendor
- login vendor
- akses profile vendor sendiri
- akses company profile vendor sendiri

Endpoint vendor dasar yang memang ada:

- `POST /vendor/register`
- `POST /vendor/login`
- `GET /vendor/me`
- `POST /vendor/company`
- `GET /vendor/company`

Ini berarti chatbot boleh menjelaskan bahwa vendor memang punya alur akun dan company profile dasar, bukan sekadar halaman kosong.

### 2. Vendor onboarding and profile completion

Di sisi app utama juga ada alur profile vendor yang lebih kaya, termasuk:

- create vendor profile
- update vendor profile
- upload record dokumen vendor
- lihat dokumen vendor
- lihat evaluation result vendor

Frontend memakai helper khusus untuk upload file vendor ke storage, lalu public URL-nya dihubungkan ke record vendor.

### 3. Vendor documents

Required documents di backend:

- `NIB_OSS`
- `NPWP`
- `COMPANY_PROFILE`
- `LOGISTICS_CAPABILITY`

Conditional documents:

- `OPERATIONAL_TRANSPORT_DOCS`

Optional/supporting documents:

- `PROJECT_REFERENCE`
- `CERTIFICATION`
- `SUPPORTING`

Approval readiness biasanya didasarkan pada:

- profile complete
- seluruh required documents sudah diupload
- seluruh required documents sudah diverifikasi

Kalau user bertanya kenapa vendor belum siap di-approve, jawaban yang aman adalah:

> Biasanya karena profile belum lengkap, required documents belum lengkap, atau required documents belum diverifikasi admin/reviewer.

### 4. Vendor review and decision

Admin/reviewer dapat:

- membuka daftar vendor
- membuka detail review vendor
- melihat summary dokumen
- approve vendor
- reject vendor
- on hold / hold review
- send back / minta revisi
- approve/reject dokumen vendor per item

Jadi chatbot boleh menjelaskan bahwa vendor approval bukan otomatis, tetapi bergantung pada review profile dan dokumen.

### 5. Vendor evaluation visibility

Vendor dapat melihat summary evaluasi publik/yang dipublikasikan, seperti:

- `evaluation_status`
- `performance_category`
- `insight`
- `recommendation`
- `decision_note`
- `evaluation_period`
- `updated_at`

Tetapi chatbot jangan klaim bahwa vendor melihat seluruh detail internal scoring procurement atau seluruh log reviewer.

### Suggested answer for "Apa yang bisa dilakukan vendor sekarang?"

> Vendor sudah bisa register/login, mengelola profile dan company profile dasar, upload atau link dokumen onboarding, menunggu review admin, dan melihat summary hasil evaluasi yang dipublikasikan. Tetapi keseluruhan modul vendor masih In development, jadi jangan dianggap portal production penuh untuk semua proses procurement.

## Procurement Workflow

### 1. Vendor registry and oversight

Procurement punya akses untuk:

- melihat daftar vendor
- melihat data vendor dari registry
- membaca status vendor dan dokumen dasar

Endpoint procurement yang memang ada:

- `GET /procurement/vendors`
- `POST /procurement/vendor-evaluation/run`
- `GET /procurement/vendor-evaluation`

### 2. Evaluation criteria and scoring support

Backend procurement punya struktur untuk:

- `evaluation_criteria`
- `evaluation_criteria_version`
- `ahp_pairwise_comparison`
- `vendor_performance`
- assessment items dan review log

Jadi chatbot boleh bilang bahwa procurement sudah punya fondasi data untuk evaluasi vendor, bukan sekadar mock label.

### 3. Recommendation and ranking

Backend menurunkan label rekomendasi seperti:

- `Recommended vendor`
- `Consider with caution`
- `Not recommended`

Namun recommendation ini harus dijelaskan sebagai **decision support**, bukan keputusan final otomatis.

### 4. Procurement limitations

Walaupun backend evaluasi lebih nyata, beberapa batasan tetap penting:

- sebagian screen procurement masih memakai mock/prototype data
- jangan klaim seluruh pipeline AHP/Random Forest/XGBoost di UI sudah production final
- reviewer procurement tetap menjadi final decision maker
- recommendation bukan approval otomatis

### Suggested answer for "Apa yang bisa dilakukan procurement sekarang?"

> Procurement sudah bisa melihat vendor registry, membaca data vendor, mengelola evaluasi dan recommendation support, serta meninjau ranking/history evaluasi. Namun modul procurement masih In development karena sebagian pengalaman UI masih prototype dan hasil scoring tetap harus dipakai sebagai decision support, bukan keputusan final otomatis.

## Safe Answering Rules For Vendor Questions

Jika user bertanya tentang vendor:

- jelaskan workflow yang benar-benar ada: register, profile, company profile, documents, review, evaluation summary
- jangan mengklaim vendor analytics/notifications sudah production-ready penuh
- jangan mengklaim vendor bisa melihat seluruh detail internal scoring procurement

Jika user bertanya tentang procurement:

- jelaskan bahwa procurement bisa melihat vendor registry dan evaluation support
- jangan mengklaim UI mock sebagai sistem final production
- tekankan bahwa decision akhir tetap di reviewer procurement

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

### 1a. Vendor routes and navigation

Vendor routes in the frontend:

- `/vendor/dashboard`
- `/vendor/setup`
- `/vendor/profile`
- `/vendor/documents` redirects to `/vendor/profile?section=documents`
- `/vendor/notifications`
- `/vendor/feedback`
- `/vendor/analytics` redirects to `/vendor/feedback`

Vendor menu:

- Beranda: dashboard.
- Profil: profile and setup.
- Notifikasi: notifications.
- Performa: feedback and analytics alias.

Vendor uses the role mobile layout through `PortalLayout`. Desktop has a sidebar-style workspace. Mobile uses a sticky header and bottom navigation, with profile sections optimized into mobile tiles/detail mode.

### 2. Vendor onboarding and profile completion

Di sisi app utama juga ada alur profile vendor yang lebih kaya, termasuk:

- create vendor profile
- update vendor profile
- upload record dokumen vendor
- lihat dokumen vendor
- lihat evaluation result vendor

Frontend memakai helper khusus untuk upload file vendor ke storage, lalu public URL-nya dihubungkan ke record vendor.

Vendor profile sections:

- Company Info: company name, contact person, email, phone, business type, tax number, address.
- Service & Fleet: vehicle type, service type, capacity unit, fleet count, service coverage, backup unit, years in operation.
- Commercial Info: pricing model, payment term, min/max price range, lead time, reference count, certification details, project history.
- Documents: required and supporting document upload.
- Review Summary: completion and procurement review status.
- Account Security: account security panel.

Save blockers are built from incomplete Company Info, Service & Fleet, Commercial Info, and Documents. If a user asks why save/review is blocked, first check missing profile sections and missing/rejected required documents.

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

Document upload rules visible in the frontend:

- Accepted file types: PDF, JPG, JPEG, PNG.
- Max size: 5 MB per file.
- Rejected documents can be replaced.
- Existing documents can be opened through signed document URLs.
- Document status can be pending, rejected, verified, or approved.

Vendor dashboard and notifications prioritize missing or rejected documents before general performance feedback.

Suggested answer for "Kenapa dokumen vendor perlu diperbaiki?":

> Jika dokumen statusnya rejected, vendor perlu membuka Profil > Dokumen atau link notifikasi terkait, membaca reject reason, lalu replace dokumen tersebut. Kalau dokumen required belum ada, upload dokumen wajib dulu sebelum review bisa lanjut.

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

### 6. Vendor dashboard and notifications

Vendor dashboard builds a "next action" from profile, document, approval, and performance status.

Priority order:

1. No vendor profile: complete vendor profile.
2. Vendor status rejected: open review note.
3. Any rejected document: fix the first rejected document.
4. Profile incomplete: manage profile.
5. Required documents missing: upload documents.
6. Documents not approved: wait/check verification.
7. Performance result exists: view feedback.
8. Otherwise: account is ready and can view performance area.

Vendor notifications are generated from current profile/document/performance data:

- rejected document
- missing required document
- vendor rejected/revision note
- performance feedback available
- documents pending review
- vendor approved
- waiting admin verification
- welcome/empty notification

Notification read state is stored in localStorage as `vendor_notification_read_ids`. This read state does not change backend approval or document status.

### Suggested answer for "Apa yang bisa dilakukan vendor sekarang?"

> Vendor sudah bisa register/login, mengelola profile dan company profile dasar, upload atau link dokumen onboarding, menunggu review admin, dan melihat summary hasil evaluasi yang dipublikasikan. Tetapi keseluruhan modul vendor masih In development, jadi jangan dianggap portal production penuh untuk semua proses procurement.

## Procurement Workflow

### 1. Vendor registry and oversight

Procurement punya akses untuk:

- melihat daftar vendor
- melihat data vendor dari registry
- membaca status vendor dan dokumen dasar
- mencari vendor berdasarkan nama, contact, atau email
- filter qualification status
- filter document state
- membuka vendor detail untuk review

Endpoint procurement yang memang ada:

- `GET /procurement/vendors`
- `POST /procurement/vendor-evaluation/run`
- `GET /procurement/vendor-evaluation`

Procurement routes in the frontend:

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

Procurement menu:

- Home: dashboard.
- Vendor Review: vendor queue/list.
- Ranking & Recommendation: recommendations and ranking.
- Evaluation: evaluation queue/history.
- Analytics: analytics/history.
- Criteria: evaluation criteria.
- Profile: procurement profile.

Procurement currently uses `ProcurementLayout`, a workspace shell layout. The menu is desktop/workspace oriented; mobile support comes from the shared workspace shell, but procurement is primarily designed as a dense operational workspace.

### 1a. Procurement dashboard flow

Procurement dashboard summarizes operational vendor work:

- total vendor count
- pending vendors
- profile completion
- required document upload/verification
- ready for evaluation
- due monthly evaluation
- latest KPI/evaluation data
- top vendor and ranking summaries

The dashboard guides staff to:

- review vendor blockers
- start or continue monthly evaluation
- open recommendations
- monitor evaluation trends

Suggested answer for "Apa yang harus dilakukan procurement pertama?":

> Mulai dari dashboard untuk melihat blocker. Jika vendor belum approved atau dokumen belum valid, buka Vendor Review. Jika vendor sudah ready_for_evaluation, lanjut ke Evaluation. Jika evaluasi sudah ada, pakai Ranking & Recommendation sebagai decision support.

### 1b. Vendor Review queue

Vendor Review (`/procurement/vendors`) shows:

- total vendors
- pending
- on hold
- docs verified
- approved
- rejected
- filters for qualification status
- filters for document state
- search by vendor/contact/email
- table with contact, capability, commercial offer, required docs, document state, qualification, created date, and action

The action opens `/procurement/vendors/:vendorId`.

Vendor detail page shows:

- vendor status badges
- qualification status
- selection status
- readiness for approval
- profile/document review panel
- approval decision bar
- document verification/rejection/request resubmission actions

Approve is available after profile, required uploads, and verification are complete. If approval is disabled, explain blockers instead of saying the system is broken.

### 2. Evaluation criteria and scoring support

Backend procurement punya struktur untuk:

- `evaluation_criteria`
- `evaluation_criteria_version`
- `ahp_pairwise_comparison`
- `vendor_performance`
- assessment items dan review log

Jadi chatbot boleh bilang bahwa procurement sudah punya fondasi data untuk evaluasi vendor, bukan sekadar mock label.

Evaluation page (`/procurement/evaluation`) shows the vendor evaluation queue.

It supports:

- search logistics vendor
- filter all/ready/incomplete
- open evaluation drawer for ready vendors
- submit monthly evaluation
- see previous monthly result
- see AHP score
- see ML prediction and probability if available

Evaluation is disabled if `vendor.ready_for_evaluation` is false. The UI title explains the blocker: complete fleet profile, documents, and approval before evaluation.

Scoring guidance visible in UI:

- 85-100: Strong, meets target.
- 70-84: Acceptable, monitor.
- Lower scores indicate weaker performance and need corrective attention.

Evaluation Criteria page previews AHP weight distribution and pairwise comparison notes. This page explains weights as business judgment and decision support, not access control.

### 3. Recommendation and ranking

Backend menurunkan label rekomendasi seperti:

- `Recommended vendor`
- `Consider with caution`
- `Not recommended`

Namun recommendation ini harus dijelaskan sebagai **decision support**, bukan keputusan final otomatis.

Recommendation page (`/procurement/recommendations`) compares qualified vendor candidates using:

- approval status
- evaluation score
- onboarding risk
- selection score
- recommendation output
- coverage
- capability
- commercial offer

Ranking page (`/procurement/ranking`) compares:

- KPI scores
- performance categories
- risk level
- procurement recommendations
- KPI trend by evaluation period

If no qualified vendors are ready, the recommendation page can show an empty state. Safe answer: complete vendor review, documents, approval, and evaluation first.

### 4. Procurement limitations

Walaupun backend evaluasi lebih nyata, beberapa batasan tetap penting:

- sebagian screen procurement masih memakai mock/prototype data
- jangan klaim seluruh pipeline AHP/Random Forest/XGBoost di UI sudah production final
- reviewer procurement tetap menjadi final decision maker
- recommendation bukan approval otomatis
- evaluation, ranking, and recommendation are decision support, not automatic vendor selection
- vendor approval and vendor evaluation are separate steps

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

# Vendor And Procurement Status

Keywords: vendor, procurement, In development, vendor dashboard, vendor registry, vendor documents, vendor approval, vendor evaluation, procurement dashboard, recommendations, mock data, prototype.

Dokumen ini merangkum status vendor dan procurement secara jujur: mana yang sudah benar-benar ada di codebase, mana yang masih terbatas, dan mana yang jangan dijelaskan seolah production-ready.

## Vendor Module

Status: **In development**, tetapi sudah punya alur inti yang lebih nyata dibanding sekadar dashboard statis.

### Vendor routes and access

- Vendor login/register tersedia.
- Vendor final workspace diarahkan ke `/vendor/dashboard`.
- Vendor onboarding, waiting approval, dan setup state mengikuti status profile dan approval flow umum.

### What vendor can do now

- Register dan login sebagai vendor.
- Lihat profile vendor sendiri melalui endpoint vendor.
- Membuat dan membaca company profile vendor.
- Mengirim link dokumen vendor ke profile melalui endpoint vendor.
- Mengisi atau memperbarui vendor profile melalui endpoint app `/vendors/...`.
- Upload file dokumen vendor ke storage helper frontend, lalu simpan URL dokumen ke record vendor.
- Melihat ringkasan hasil evaluasi vendor dalam bentuk summary untuk vendor workspace.
- Melihat status evaluasi seperti `Under Review`, insight, recommendation, dan decision note yang sudah dipublikasikan procurement.

### What admin/procurement can do for vendor data

- Admin dapat membuka daftar vendor.
- Admin dapat review detail vendor.
- Admin dapat approve, reject, hold, atau send back vendor.
- Admin dapat review dan verify dokumen vendor satu per satu.
- Procurement/admin dapat melihat vendor registry dari API procurement.
- Procurement dapat menjalankan evaluasi vendor dan membaca ranking/evaluation output backend.

### Required vendor documents and readiness

Required vendor documents di backend:

- `NIB_OSS`
- `NPWP`
- `COMPANY_PROFILE`
- `LOGISTICS_CAPABILITY`

Conditional vendor documents:

- `OPERATIONAL_TRANSPORT_DOCS`

Optional vendor documents:

- `PROJECT_REFERENCE`
- `CERTIFICATION`
- `SUPPORTING`

Vendor biasanya dianggap siap untuk approval bila:

- profile inti lengkap
- seluruh required documents sudah diupload
- seluruh required documents sudah diverifikasi/approved

### Important vendor limitations

- Modul vendor keseluruhan masih **In development**.
- Dashboard vendor belum boleh dijelaskan sebagai portal end-to-end yang sepenuhnya matang.
- Analytics vendor belum boleh dianggap production analytics final.
- Notifications vendor belum menjadi workflow notifikasi production penuh.
- Vendor hanya melihat summary evaluasi, bukan seluruh pipeline evaluasi internal procurement.
- Jangan klaim semua menu vendor sudah punya workflow lengkap hanya karena label UI-nya ada.

### Suggested vendor chatbot answer

> Modul vendor sudah punya alur inti seperti register/login, profile perusahaan, upload/link dokumen, review admin, dan summary hasil evaluasi. Namun keseluruhan modul vendor masih In development, jadi analytics, notifications, dan beberapa experience dashboard belum boleh dianggap production-ready penuh.

## Procurement Module

Status: **In development**, tetapi punya API dan struktur evaluasi yang lebih nyata daripada sekadar mock dashboard.

### Procurement routes

- `/procurement/dashboard`
- `/procurement/vendors`
- `/procurement/evaluation-criteria`
- `/procurement/evaluations`
- `/procurement/recommendations`
- `/procurement/history`
- `/procurement/profile`

### What procurement can do now

- Lihat vendor registry / daftar vendor.
- Lihat criteria evaluasi.
- Menjalankan endpoint evaluasi vendor.
- Membaca hasil evaluasi vendor dari backend.
- Mengakses ranking evaluasi vendor.
- Bekerja sebagai reviewer/decision maker akhir untuk hasil procurement.

### Procurement evaluation facts from backend

- Backend menyimpan dan membaca `evaluation_criteria`.
- Backend menghitung weighted score vendor.
- Backend menyimpan `vendor_performance`.
- Backend menghasilkan label risk/recommendation seperti:
  - `Recommended vendor`
  - `Consider with caution`
  - `Not recommended`
- Beberapa service evaluasi memakai ML helper dan explanation fields.
- Procurement tetap menjadi decision maker akhir, bukan model ML.

### Important procurement limitations

- Beberapa procurement screens masih memakai `procurementMockData`.
- UI procurement tidak boleh dijelaskan sebagai pipeline scoring production final.
- Jangan klaim AHP/Random Forest/XGBoost di UI sudah menjadi sistem keputusan final production.
- Recommendation dan ranking perlu dijelaskan sebagai decision support, bukan keputusan otomatis final tanpa reviewer.

### Suggested procurement chatbot answer

> Modul procurement sudah punya vendor registry, criteria, evaluasi, ranking, dan recommendation support di codebase. Namun statusnya masih In development karena sebagian UI masih prototype/mock, dan hasil scoring tetap harus dianggap decision support untuk reviewer procurement, bukan engine final production yang sepenuhnya matang.

## How To Discuss Vendor/Procurement With Users

If user asks "Vendor bisa upload dokumen?":

- Answer: Bisa pada level alur onboarding/vendor profile, karena ada helper upload file dan penyimpanan link dokumen vendor. Tetapi keseluruhan modul vendor tetap masih In development dan belum boleh dijelaskan sebagai portal production penuh.

If user asks "Vendor bisa lihat hasil evaluasi?":

- Answer: Vendor bisa melihat summary hasil evaluasi yang dipublikasikan, seperti status review, insight, recommendation, dan decision note. Jangan klaim vendor melihat seluruh detail internal scoring procurement.

If user asks "Procurement bisa lihat vendor?":

- Answer: Ya, ada Vendor Registry UI dan API procurement untuk list vendor accounts. Namun modul procurement keseluruhan masih In development.

If user asks "Apakah rekomendasi vendor sudah final dari ML?":

- Answer: Belum boleh dijelaskan seperti itu. Backend memang punya struktur evaluasi dan beberapa field ML/support, tetapi keputusan akhir tetap di procurement dan UI procurement masih belum sepenuhnya production-ready.

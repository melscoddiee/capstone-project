# How to Use — Vendor (Supademo Script)

> Script siap-rekam untuk video tutorial Supademo dari sudut pandang **vendor** yang mendaftarkan dirinya ke sistem procurement.

---

## 🎬 SCENE 1 — Registrasi Vendor Baru

### Step 1.1 — Akses Halaman Registrasi
- **Klik**: tombol "Register as Vendor" di landing page
- **Lihat**: halaman form registrasi sederhana
- **Narasi**: *"Sebagai vendor logistik, kita mulai dengan mendaftarkan perusahaan ke sistem."*

### Step 1.2 — Isi Form Registrasi Awal
- **Aksi**: isi form
  - Nama perusahaan
  - Email kontak
  - Password
- **Klik**: Submit
- **Lihat**: redirect ke dashboard vendor + notifikasi "Profile incomplete"
- **Narasi**: *"Registrasi awal hanya butuh data minimal. Detail lengkap akan diisi di halaman profile."*

---

## 🎬 SCENE 2 — Login & Dashboard Awal

### Step 2.1 — Login Vendor
- **Klik**: Login → pilih role "Vendor"
- **Aksi**: isi email + password
- **Klik**: Sign In
- **Lihat**: redirect ke `/vendor/dashboard`
- **Narasi**: *"Setelah login, vendor masuk ke dashboard mereka."*

### Step 2.2 — Vendor Dashboard Overview
- **Lihat**: dashboard dengan status badges:
  - Status: Pending
  - Qualification: Not yet
  - Profile: Incomplete
- **Sorot**: progress bar profil (misal 25% complete)
- **Narasi**: *"Dashboard menampilkan progress profil vendor. Profile harus 100% sebelum bisa di-review procurement."*

---

## 🎬 SCENE 3 — Melengkapi Profil

### Step 3.1 — Buka Menu Profile
- **Klik**: sidebar "Profile" atau button "Complete Profile"
- **Lihat**: form profil dengan multiple section
- **Narasi**: *"Profil terbagi dalam beberapa bagian — vendor isi semua sebelum submit."*

### Step 3.2 — Isi Company Information
- **Aksi**: isi
  - Company name
  - Contact person
  - Tax number (NPWP)
  - Business type (misal "PT Logistik / RWM")
- **Narasi**: *"Field tax number penting — ini adalah salah satu compliance check di AHP scoring."*

### Step 3.3 — Isi Service Coverage & Pricing
- **Aksi**: 
  - Service coverage (misal "Jakarta Selatan, Jakarta Pusat")
  - Pricing model (per-trip / per-ton / monthly)
  - Payment term (30 days, 45 days, dll)
  - Price range min & max (dalam IDR)
- **Narasi**: *"Price range akan dibandingkan benchmark median pasar oleh sistem. Vendor lebih murah dari median dapat skor cost lebih tinggi."*

### Step 3.4 — Isi Capability
- **Aksi**: 
  - Vehicle type (Pickup Truck, Box Truck, Container Truck, dll)
  - Service type (Last mile / Municipal waste hauling / MRF transfer)
  - Capacity unit (per ton / per trip / per kontainer)
  - Fleet count (jumlah armada)
- **Narasi**: *"Service type menentukan dokumen wajib — vendor RWM/waste otomatis wajib Izin DLH."*

### Step 3.5 — Save Profile
- **Klik**: Save
- **Lihat**: 
  - Progress bar berubah jadi 100%
  - Status berubah jadi "Profile complete, awaiting documents"
- **Narasi**: *"Profil tersimpan. Langkah berikutnya: upload dokumen."*

---

## 🎬 SCENE 4 — Upload Dokumen

### Step 4.1 — Buka Menu Documents
- **Klik**: sidebar "Documents"
- **Lihat**: list dokumen terbagi 3 section:
  - **Required** (wajib semua vendor)
  - **Conditional** (wajib berdasarkan service type)
  - **Optional** (boleh ada boleh tidak)
- **Narasi**: *"Sistem mendukung 10 jenis dokumen yang terbagi tingkatan."*

### Step 4.2 — Upload Required Documents (4 wajib)
- **Aksi**: upload satu per satu:
  - NIB / OSS (Business License)
  - NPWP (Tax ID)
  - Company Profile
  - Logistics Capability statement
- **Lihat**: setiap dokumen berubah status "Uploaded" → "Pending review"
- **Narasi**: *"4 dokumen wajib ini adalah base — semua vendor harus punya."*

### Step 4.3 — Upload Conditional (kalau vendor RWM)
- **Sorot**: section "Conditional Documents"
- **Sorot**: dokumen "Izin Angkut Sampah (DLH)" dengan label "Required for RWM vendors"
- **Aksi**: upload Izin DLH PDF
- **Narasi**: *"Untuk vendor pengangkut sampah, Izin DLH wajib sesuai UU 18/2008. Sistem mengingatkan otomatis."*

### Step 4.4 — Upload Optional (kalau ada)
- **Aksi**: upload
  - Project Reference (klien sebelumnya)
  - Certification (ISO, sertifikat kompetensi, dll)
- **Narasi**: *"Dokumen opsional memperkuat profil — tidak wajib tapi meningkatkan score."*

### Step 4.5 — Submit untuk Review
- **Klik**: tombol "Submit for Review" 
- **Lihat**: 
  - Status berubah jadi "Profile Submitted"
  - Notifikasi "Profile is now under procurement review. ETA 3-5 working days."
- **Narasi**: *"Profile lengkap & ter-submit. Sekarang menunggu review dari procurement."*

---

## 🎬 SCENE 5 — Menunggu Review (PROFILE_SUBMITTED)

### Step 5.1 — Dashboard "Waiting Review"
- **Lihat**: dashboard berubah:
  - Big banner: "Your profile is under review"
  - Status: Pending
  - Disabled menu: Jobs, Performance (tidak available sampai SELECTED)
- **Narasi**: *"Selama review, vendor hanya bisa lihat profile read-only. Menu operasional belum aktif."*

---

## 🎬 SCENE 6 — Skenario A: REVISION_REQUESTED

### Step 6.1 — Notifikasi Revisi
- **Lihat**: 
  - Header notification: red dot
  - Banner di dashboard: "Revision Requested — Round 1/3"
  - Reason: "Scan NPWP blur, harap upload ulang yang lebih jelas"
- **Narasi**: *"Procurement bisa minta revisi. Vendor mendapat alasan jelas dan jumlah revisi yang sudah dipakai."*

### Step 6.2 — Buka Documents → Identifikasi yang Perlu Re-upload
- **Klik**: menu "Documents"
- **Lihat**: dokumen yang ditolak ter-highlight merah dengan label "REJECTED — please re-upload"
- **Sorot**: dokumen lain tetap "Verified" — tidak perlu re-upload semua
- **Narasi**: *"Hanya dokumen yang ditolak yang perlu diperbaiki. Dokumen yang sudah verified tetap verified — efisien."*

### Step 6.3 — Re-upload Dokumen
- **Aksi**: klik tombol "Re-upload" pada NPWP → pilih file baru → submit
- **Lihat**: status NPWP berubah dari "rejected" → "pending"
- **Narasi**: *"Upload ulang dokumen yang ditolak."*

### Step 6.4 — Submit untuk Re-review
- **Klik**: tombol "Submit revised profile"
- **Lihat**: status balik jadi "Profile Submitted, awaiting review"
- **Narasi**: *"Profil ter-submit ulang. Procurement akan review lagi."*

---

## 🎬 SCENE 7 — Skenario B: QUALIFIED

### Step 7.1 — Notifikasi Qualified
- **Lihat**: 
  - Dashboard berubah dengan emerald gradient
  - Big badge: "Qualified"
  - Status: Approved, Qualification: Qualified
  - Banner: "Profile passed qualification. Now being evaluated for selection."
- **Narasi**: *"Selamat! Vendor lulus qualification. Tapi belum tentu di-pilih — masih harus bersaing di tahap Selection."*

### Step 7.2 — Status QUALIFIED_WITH_NOTE (variasi)
- **Lihat**: badge "Qualified with Note" + reason dari procurement
- **Narasi**: *"Status 'with note' artinya lulus dengan catatan — biasanya untuk monitoring."*

---

## 🎬 SCENE 8 — Skenario C: SELECTED

### Step 8.1 — Notifikasi Selected
- **Lihat**: 
  - Dashboard fully unlocked:
    - Big badge: "Selected"
    - Status: Active operational
    - **Full menu sekarang aktif**: Dashboard, Profile, Documents, Jobs/Pickups, Performance, Notifications, Feedback
- **Narasi**: *"Setelah di-select procurement, vendor menjadi vendor aktif. Full menu sekarang accessible."*

### Step 8.2 — Lihat Jobs (kalau ada)
- **Klik**: menu "Jobs" atau "Pickups"
- **Lihat**: daftar penugasan operasional
- **Narasi**: *"Vendor terima tugas dari sistem. Operasional dimulai di sini."*

### Step 8.3 — Performance Summary
- **Klik**: menu "Performance"
- **Lihat**: chart KPI bulanan, score history, ML risk indicator
- **Narasi**: *"Vendor bisa pantau performa sendiri. Transparency dua arah."*

---

## 🎬 SCENE 9 — Skenario D: DISQUALIFIED / NOT_SELECTED

### Step 9.1 — Disqualified
- **Lihat**: 
  - Big banner merah: "Profile Disqualified"
  - Reason dari procurement
  - Tombol "Submit Appeal" (kalau dibolehkan kebijakan)
- **Narasi**: *"Jika disqualified, vendor diberi alasan jelas dan opsi appeal."*

### Step 9.2 — Not Selected (tapi tetap qualified)
- **Lihat**: dashboard
  - Status: Qualified
  - Selection: Not selected this round
  - Banner: "Your profile passed qualification but was not selected this round. Will remain in candidate pool for future rounds."
- **Narasi**: *"Vendor qualified tapi tidak terpilih di putaran ini — tetap di pool untuk seleksi berikutnya."*

---

## 📊 Ringkasan Vendor State Machine

```
[REGISTERED]
      ↓
[PROFILE_INCOMPLETE] ──→ isi profil & docs
      ↓
[PROFILE_SUBMITTED] ──→ menunggu review
      ↓
   ┌──┴──┐
   │     │
[REVISION_REQUESTED]  [QUALIFIED] ────→ [SELECTED] (full menu)
   │ (re-upload)         │                   ↓
   │                  [BACKUP]          Operasional
   └─→ kembali ke         │                   ↓
   PROFILE_SUBMITTED      └─→ [NOT_SELECTED]  Monthly evaluation
                                              ↓
                                          Performance summary
```

---

## 🎤 Talking Points untuk Vendor

1. **Profile completion is gated** — full menu hanya aktif setelah SELECTED
2. **Conditional documents** — DLH permit wajib untuk RWM vendor
3. **Partial re-upload** — saat revisi, hanya yang ditolak yang perlu re-upload
4. **Revision cap 3** — mencegah loop revisi
5. **Status transparency** — vendor selalu tahu posisi di pipeline
6. **Performance dashboard** — vendor bisa pantau KPI sendiri

---

**Total durasi video target: 4-6 menit** (~30 detik per scene utama, lebih singkat dari procurement karena 1 user perspective).

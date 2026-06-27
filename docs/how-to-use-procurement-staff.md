# How to Use — Procurement Staff (Supademo Script)

> Script siap-rekam untuk video tutorial Supademo. Tiap langkah punya:
> **Klik / Aksi** → tombol atau halaman yang di-klik
> **Lihat** → apa yang muncul / yang harus disorot di video
> **Narasi** → suggested voice-over text (Indonesian)

---

## 🎬 SCENE 1 — Login & Home Dashboard

### Step 1.1 — Login
- **Klik**: tombol "Login" di landing page
- **Aksi**: Pilih role "Procurement Staff", isi email + password, klik Sign In
- **Lihat**: redirect ke `/procurement/dashboard`
- **Narasi**: *"Mari kita mulai dari halaman login. Sebagai procurement staff, kita akan masuk ke pusat keputusan vendor."*

### Step 1.2 — Home Dashboard Overview
- **Lihat**: Hero "Daily vendor decision center" + 4 summary cards muncul dengan stagger animation
- **Sorot**:
  - Card "Pending reviews" — vendor yang perlu di-review
  - Card "Ready evaluation" — vendor yang siap dievaluasi
  - Card "Due this month" — vendor yang perlu KPI bulanan
  - Card "Need follow-up" — vendor dengan performa kurang
- **Narasi**: *"Home menampilkan 4 metric utama. Stagger animation memandu mata dari overview ke detail."*

### Step 1.3 — Work Queue + Recommendation Snapshot
- **Lihat**: 2-column panel
  - Kiri: Work queue dengan prioritas (Urgent, Pending, Ready)
  - Kanan atas: Recommendation snapshot (top vendor)
  - Kanan bawah: Category Health donut chart
- **Narasi**: *"Work queue di kiri menampilkan task paling urgent. Donut chart di kanan memberi gambaran distribusi kategori vendor."*

### Step 1.4 — Vendor Decision Table
- **Aksi**: Scroll ke bawah → table "Vendor decision table"
- **Aksi**: Coba search "PT", filter category "Good", filter status "approved"
- **Lihat**: Table di-filter real-time
- **Narasi**: *"Table di bawah memberi shortlist view dengan search & filter. Procurement bisa drilldown cepat."*

---

## 🎬 SCENE 2 — Vendor Review (Qualification Stage)

### Step 2.1 — Buka Menu Vendor Review
- **Klik**: sidebar "Vendor Review"
- **Lihat**: halaman list vendor + 6 metric cards (Total, Pending, On Hold, Docs Verified, Qualified Pool, Rejected)
- **Narasi**: *"Vendor Review adalah Stage 1 — qualification. Di sini kita memutuskan apakah vendor layak masuk pool."*

### Step 2.2 — Search Vendor
- **Aksi**: Ketik "PT. ARIE" di search bar
- **Lihat**: list filtered, vendor real dari DLH muncul
- **Narasi**: *"Sistem berisi 65 vendor real dari registry DLH Jakarta plus synthetic supplement, total 1000 vendor."*

### Step 2.3 — Buka Detail Vendor
- **Klik**: row "PT. ARIE KARYA UTAMA"
- **Lihat**: halaman detail dengan:
  - Header + status badges (status, qualification, selection)
  - **AHP Qualification Score Card** (sorot ini)
  - Vendor Review Panel (profile + documents)
  - Decision bar di bawah
- **Narasi**: *"Setiap vendor punya AHP Qualification Score — skor 0-100 berbasis 3 dimensi."*

### Step 2.4 — Highlight AHP Score Breakdown
- **Sorot**: Score card (contoh: "87 / 100 — Ready to qualify")
  - Document completeness (50% weight)
  - Profile completeness (30% weight)
  - Compliance check (20% weight) → expand items (Tax, NIB, DLH permit)
- **Narasi**: *"Skor terurai jelas: dokumen 50%, profil 30%, compliance 20%. Procurement tahu PERSIS kenapa skor segini."*

### Step 2.5 — Verify Dokumen
- **Aksi**: Scroll ke section "Documents"
- **Klik**: tombol "Verify" pada NPWP atau NIB
- **Lihat**: document status berubah jadi "Verified", AHP score auto-update
- **Narasi**: *"Setiap dokumen bisa di-verify atau di-reject. Verifikasi langsung berdampak ke AHP score."*

### Step 2.6 — Conditional Document (DLH Permit)
- **Sorot**: section "Conditional Documents"
  - "Izin Angkut Sampah (DLH)" → wajib untuk vendor RWM
  - "Sertifikasi Pengelolaan Limbah" → wajib untuk B3
- **Narasi**: *"Untuk vendor pengangkut sampah (RWM), Izin DLH menjadi compliance gate sesuai UU 18/2008."*

### Step 2.7 — Decision Buttons (4 opsi)
- **Sorot**: Decision bar dengan 4 tombol:
  - **Qualify** (gated — disabled kalau ada doc yang belum verified)
  - **Qualify with Note** (lenient — dengan catatan)
  - **Send Back** (minta revisi)
  - **Disqualify** (tolak)
- **Narasi**: *"4 pilihan keputusan. Tombol Qualify gated — hanya aktif jika syarat lengkap."*

### Step 2.8 — Send Back Flow
- **Klik**: tombol "Send Back"
- **Lihat**: modal dengan field "Reason"
- **Aksi**: ketik "Scan NPWP blur, harap re-upload"
- **Klik**: Submit
- **Lihat**: 
  - Vendor status → `revision_requested`
  - Badge baru "Revision 1/3"
  - Banner "Pending revision: Scan NPWP blur..."
- **Narasi**: *"Send Back tercapping pada 3 putaran — mencegah loop revisi tak berujung."*

### Step 2.9 — Qualify dengan Note
- **Aksi**: kembali ke vendor lain, scroll & klik "Qualify with Note"
- **Lihat**: modal field "Catatan"
- **Aksi**: ketik "Setuju qualified, tapi monitor pengiriman bulan pertama"
- **Klik**: Submit
- **Lihat**: status berubah jadi "qualified_with_note", vendor muncul di Ranking page
- **Narasi**: *"Qualify with Note untuk kasus borderline. Vendor lulus tapi dengan catatan procurement."*

---

## 🎬 SCENE 3 — Ranking & Recommendation (Selection Stage)

### Step 3.1 — Buka Menu Ranking & Recommendation
- **Klik**: sidebar "Ranking & Recommendation"
- **Lihat**: halaman dengan 4 stat cards + search/filter bar + table
- **Narasi**: *"Stage 2 — Selection. Hanya vendor yang lulus qualification yang muncul di sini."*

### Step 3.2 — Search & Filter
- **Aksi**: 
  - Ketik "PT" di search
  - Pilih risk filter "Low"
  - Pilih recommendation filter "Preferred"
- **Lihat**: table ter-filter
- **Narasi**: *"Procurement bisa cari vendor cepat dengan multi-filter."*

### Step 3.3 — Sort by Selection Score
- **Klik**: header column "Selection Score"
- **Lihat**: indikator ▼ → ▲ → ⇅ saat di-klik berulang
- **Narasi**: *"Click untuk sort ascending atau descending."*

### Step 3.4 — Visual Highlight Selected Vendors
- **Sorot**: row dengan background emerald (selected) dan amber (backup)
  - Dot hijau di samping nama = preferred
  - Dot kuning = backup
- **Narasi**: *"Vendor yang sudah di-select atau di-backup di-highlight visual, mudah dibedakan."*

### Step 3.5 — Klik Action "Select Vendor"
- **Klik**: tombol "Select Vendor" pada vendor pertama
- **Lihat**: **Confirmation Modal** muncul dengan:
  - Title: "Konfirmasi Pilih Vendor"
  - Vendor info (nama, score, risk)
  - Field "Catatan (opsional)"
  - Tombol Cancel + Confirm Select
- **Narasi**: *"Action tidak langsung apply — modal konfirmasi muncul dengan field catatan opsional untuk audit trail."*

### Step 3.6 — Konfirmasi & Lihat Hasil
- **Aksi**: ketik catatan "Vendor utama untuk regional Jakarta Selatan"
- **Klik**: Confirm Select
- **Lihat**: 
  - Modal close
  - Row vendor berubah jadi background emerald
  - Badge "Preferred" muncul
  - Stat card "Selected Vendors" bertambah
- **Narasi**: *"Keputusan tersimpan, audit trail terisi, UI update real-time."*

### Step 3.7 — Buka Review Vendor (jump back)
- **Klik**: tombol "Buka Review Vendor" pada salah satu row
- **Lihat**: pindah ke halaman detail Vendor Review
- **Narasi**: *"Procurement bisa balik ke Vendor Review untuk re-cek kapan saja — clickable navigation."*

---

## 🎬 SCENE 4 — Evaluation (Monthly Performance)

### Step 4.1 — Buka Menu Evaluation
- **Klik**: sidebar "Evaluation"
- **Lihat**: list vendor yang aktif untuk dievaluasi
- **Narasi**: *"Stage 3 — Evaluation. Setelah vendor selected dan beroperasi, evaluasi bulanan dilakukan di sini."*

### Step 4.2 — Mulai Evaluasi
- **Klik**: tombol "Start Evaluation" pada vendor
- **Lihat**: form 30 kriteria CL01-CL30
- **Narasi**: *"30 detailed criteria mengukur performa operasional vendor."*

### Step 4.3 — Submit Evaluasi
- **Aksi**: isi rating tiap kriteria (1-5)
- **Klik**: Submit
- **Lihat**: 
  - Total AHP Score muncul
  - ML risk prediction (low/medium/high)
  - History performance ter-update
- **Narasi**: *"Hasil evaluasi disimpan, machine learning memprediksi risk untuk periode berikutnya."*

---

## 🎬 SCENE 5 — Profile

### Step 5.1 — Akses Profile
- **Klik**: sidebar "Profile"
- **Lihat**: form profil procurement staff
- **Narasi**: *"Procurement staff bisa update profil & kontak di sini."*

### Step 5.2 — Logout
- **Klik**: tombol logout (top-right)
- **Lihat**: redirect ke landing page
- **Narasi**: *"Logout untuk mengakhiri sesi. Demikian tutorial procurement staff."*

---

## 📊 Ringkasan Flow (Untuk Slide Intro Video)

```
1. LOGIN  →  HOME (overview, work queue)
2. VENDOR REVIEW (Stage 1)
   → cek profil + dokumen
   → AHP Qualification Score
   → Qualify / Qualify with Note / Send Back / Disqualify
3. RANKING & RECOMMENDATION (Stage 2)
   → vendor qualified only
   → AHP Selection Score + ML risk
   → Select / Backup / Not Selected
4. EVALUATION (Stage 3, monthly)
   → 30 KPI scoring
   → ML predict next-period risk
5. PROFILE
   → update kontak
```

---

## 🎤 Talking Points Penting

1. **Pemisahan tegas 3 stage**: Qualification → Selection → Evaluation
2. **AHP transparent**: setiap skor bisa di-trace breakdown-nya
3. **ML sebagai decision support**: bukan auto-decide, procurement tetap final
4. **DLH compliance domain-aware**: vendor RWM wajib Izin DLH
5. **Send back terkontrol**: cap 3 revisi mencegah loop
6. **Audit trail lengkap**: setiap keputusan ada reviewer + reason

---

**Total durasi video target: 5-7 menit** (~30-40 detik per scene).

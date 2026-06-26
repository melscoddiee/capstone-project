# Bab 3 — Metodologi (Draft untuk Skripsi)

> Dokumen ini adalah draft section metodologi yang siap copy-paste & adaptasi ke skripsi. Disusun berdasarkan implementasi sistem yang ada di repository ini.

---

## 3.1 Sumber Data

Dataset dalam penelitian ini dibangun dengan pendekatan **hybrid 2-tier** untuk menjamin keseimbangan antara verifiability (data dapat dicek dosen) dan ketersediaan skala yang memadai untuk training ML.

### 3.1.1 Tier 1 — Real Core (65 Vendor)

**Sumber**: Unit Pengelola Sampah Terpadu Dinas Lingkungan Hidup DKI Jakarta (UPST DLH DKI), publikasi publik di https://upstdlh.id/wastemanagement/data.

**Cakupan**: 65 vendor pengangkut sampah berlisensi resmi DLH DKI Jakarta.

**Field yang diekstrak**:
- Nama perusahaan (PT/CV, contoh: PT. ARIE KARYA UTAMA)
- Alamat operasional
- Jumlah armada berizin (real, range 0-13)
- Jumlah kontrak DLH-reported (real, range 0-75)
- Tier klasifikasi (computed: high/mid/low/unverified)

**Metode akuisisi**: Scraping etis menggunakan dua API endpoint DataTables yang ter-deteksi pada halaman publik:
- `/wastemanagement/ajaxpenyediajasa` — registry vendor (65 row)
- `/wastemanagement/ajaxdata` — 321 kontrak operasional vendor↔kawasan

Scraping memenuhi kaidah etis:
- Robots.txt diverifikasi mengizinkan akses
- User-Agent jujur menyebut tujuan academic-research
- Rate limit 1.5 detik antar request
- Data yang diambil bersifat publik

**Hasil enrichment** (cross-join 65 vendor × 321 kontrak):
- Vendor dengan ≥20 kontrak atau ≥10 armada → tier **high** (6.2%)
- Vendor dengan ≥5 kontrak atau ≥4 armada → tier **mid** (21.5%)
- Vendor dengan ≥1 aktivitas → tier **low** (69.2%)
- Vendor 0 kontrak & 0 armada → tier **unverified** (3.1%)

### 3.1.2 Tier 2 — Synthetic Supplement (935 Vendor)

**Tujuan**: Menyediakan dataset training pada skala yang memadai (~1.000 vendor) untuk model Random Forest yang membutuhkan variance distribusi yang cukup.

**Pendekatan**: Generator parameterized yang menggunakan **distribusi anchor dari Tier 1** sebagai template untuk synthesis. Vendor synthetic diberi identifier `SELV-NNNN` dan nama generic `PT Vendor Logistik NNNN` agar jelas terpisah dari vendor real.

**Field yang di-synthesize anchored**:
| Field | Anchor Source |
|---|---|
| Service type (RWM/Trading/Both) | Tier 1 proportion (43.8% / 31.2% / 25.0%) |
| Vehicle capability (CDD/Pickup/Tronton/dll) | Tier 1 conditional distribution |
| Wilayah operasi | Tier 1 contract demand (Jakarta Selatan 40.8%, dll) |
| Armada count | Tier 1 distribution (median 1, max 13) |

**Field yang tetap synthetic murni** (karena tidak ada sumber publik):
- AHP scores per kriteria (legal, cost, capability, fit, experience, responsiveness)
- Outcome labels (`hold_next_period`, `final_recommendation`)
- Detailed evaluation criteria CL01-CL30

### 3.1.3 Justifikasi Pendekatan Hybrid

Outcome operasional vendor logistik (apakah vendor X di-hold di periode Y dan alasannya) **tidak tersedia secara publik di Indonesia** maupun di internal klien dalam format terstruktur. Pendekatan hybrid dengan synthetic supplement diperlukan untuk:

1. Memenuhi minimum sample size untuk training Random Forest (target n=1.000)
2. Menjaga distribusi feature mendekati populasi vendor berlisensi nyata
3. Memungkinkan reproducibility — dosen dapat memverifikasi 65 vendor Tier 1 di registry publik DLH

---

## 3.2 Cleaning & Anonymization

### 3.2.1 Excel Source Cleaning (Referensi Awal)

Klien menyediakan data referensi dalam bentuk Excel berisi 1.163 vendor logistik. Proses cleaning:
- Normalisasi format (case, whitespace, encoding)
- Anonymization: nama PT di-hash menjadi `V0001`, `V0002`, ... `V1163`
- Mapping file disimpan privat (di-exclude via `.gitignore`)
- Output: `vendors_real.csv` (anonymized)

Excel dataset ini di-archive sebagai referensi pendukung, namun **tidak digunakan langsung** untuk dataset final karena tidak verifiable publik.

### 3.2.2 DLH Data Cleaning

- Parse field `total` yang sebagian berisi "0 (belum lapor DLH)" → extract leading integer
- Normalisasi nama PT (preserve kapitalisasi original untuk verifiability)
- Sanitasi vendor_id untuk database (e.g. `PT_ARIE_KARYA_UTAMA`)

---

## 3.3 Synthetic Enrichment Methodology

Generator hybrid (`backend/scripts/generate_vendor_module_roadmap_dummy.py`) dirancang dengan prinsip **additive & backward compatible**:

```python
# Tiga mode operasi via environment variable:
HYBRID_SOURCE=dlh   → 65 real DLH + 935 synthetic anchored
HYBRID_SOURCE=excel → 1163 Excel identitas + synthetic supplement
(default)           → 100% synthetic (legacy behavior)
```

### 3.3.1 Anchor Distribution Sampling

Untuk setiap vendor synthetic (row 66-1000), generator melakukan sampling probabilistic:
1. Service type: multinomial sample dari proporsi DLH (43.8% RWM, 31.2% Trading, 25% Both)
2. Capability conditional: Bernoulli sample per capability flag, conditional on service type
3. Vehicle type: di-derive dari capability set
4. City: weighted random dari `wilayah_contract_demand` DLH

### 3.3.2 Verifikasi Distribusi Output

Quality check dilakukan post-generation:
- Service type generated 43.2% / 31.3% / 25.5% vs anchor target 43.8% / 31.2% / 25.0% — match ≤0.7%
- 100% vendor ID unique (dedup tracking)
- Identitas Tier 1 (rows 1-65) preserved sebagai real DLH names

---

## 3.4 AHP Methodology

Analytical Hierarchy Process (Saaty, 1980) diterapkan **dua tahap dengan kriteria berbeda** sesuai sifat keputusan procurement:

### 3.4.1 AHP Qualification Score (Stage 1 — Vendor Review)

**Pertanyaan**: *"Apakah vendor ini memenuhi syarat dasar untuk masuk pool kandidat?"*

**Tiga dimensi dengan bobot**:
| Dimensi | Bobot | Rumus |
|---|---|---|
| Document completeness | 50% | (verified_required / total_required) × 50 |
| Profile completeness | 30% | 30 if all essential fields complete else 0 |
| Compliance check | 20% | Sum dari: tax(+5), NIB verified(+5), domain check(+10) |

**Domain-aware compliance check**:
- Vendor RWM/waste → DLH permit verified (+10)
- Vendor non-RWM → years_in_operation ≥2 (+10) atau certification (+5)

**Output**: Total 0-100 dengan tier rekomendasi:
- ≥85: Ready to qualify
- 70-84: Qualify with note
- 50-69: Needs improvement
- <50: Significant gaps — send back or hold

**Catatan**: ML tidak digunakan di stage ini — qualification adalah compliance gate yang deterministik.

### 3.4.2 AHP Selection Score (Stage 2 — Ranking)

**Pertanyaan**: *"Dari kandidat lolos, mana yang paling layak dipilih sebagai vendor utama?"*

**Enam dimensi dengan bobot**:
| Dimensi | Bobot | Catatan Runtime |
|---|---|---|
| Legal compliance | 25% | Berbasis status dokumen |
| Logistics capability | 25% | Berbasis capacity_unit & vehicle_type |
| Cost competitiveness | 20% | **Comparative vs median benchmark pasar** (lihat 3.4.3) |
| Service fit | 15% | Berbasis service_coverage match |
| Experience reference | 10% | Berbasis years_in_operation & project_history |
| Responsiveness | 5% | Berbasis kontak + lead_time_commitment |

### 3.4.3 Cost Scoring Comparative (Innovation)

Sebagai improvement dari binary scoring (vendor punya quote → 80, tidak → 55), implementasi runtime menggunakan **median benchmark pasar dinamis**:

```python
benchmark = median(mid_price of qualified vendors with quote)

ratio = vendor_mid_price / benchmark
score = {
    ratio ≤ 0.70  → 95  (jauh lebih murah)
    ratio ≤ 0.85  → 88  (cukup murah)
    ratio ≤ 1.00  → 78  (sekitar median)
    ratio ≤ 1.15  → 68  (sedikit mahal)
    ratio ≤ 1.30  → 55  (cukup mahal)
    > 1.30        → 42  (jauh di atas pasar)
}
```

Benchmark cache 5 menit TTL untuk efisiensi. Output: discriminative scoring yang nyata (spread 42-95) menggantikan binary lemah.

### 3.4.4 Bobot Kriteria — Justifikasi

Bobot mengikuti hierarki Saaty (1980) dengan adaptasi domain logistik waste management:
- **Legal & capability (25% masing-masing)**: paling penting karena vendor tanpa kapasitas atau ilegal tidak bisa operasi
- **Cost (20%)**: significant tapi bukan dominan — capability tetap diutamakan
- **Service fit (15%)**: relevan untuk match operasional
- **Experience & responsiveness (10% & 5%)**: trailing indicators

---

## 3.5 Machine Learning Models

Dua model ML berbeda dipakai untuk dua keputusan procurement berbeda.

### 3.5.1 Selection Model — `vendor_selection_model.pkl`

**Algoritma**: Random Forest Classifier (3-class)

**Input** (10 fitur):
- qualification_code (qualified=2, with_note=1, not=0)
- ahp_selection_score
- required_docs_uploaded_count
- required_docs_verified_count
- legal_compliance_score
- logistics_capability_score
- cost_competitiveness_score
- service_fit_score
- experience_reference_score
- responsiveness_score

**Output** (3-class label):
- Preferred (vendor utama)
- Consider with caution (backup)
- Not recommended

**Training metrics** (700 train / 150 val / 150 test):
| Metric | Value |
|---|---|
| Accuracy | 0.987 |
| Precision macro | 0.948 |
| Recall macro | 0.948 |
| F1 macro | 0.948 |

**Top-5 Feature Importance**:
1. qualification_code (27.0%)
2. ahp_selection_score (23.5%)
3. required_docs_verified_count (22.6%)
4. legal_compliance_score (15.0%)
5. logistics_capability_score (3.5%)

### 3.5.2 Risk Model — `vendor_model.pkl`

**Algoritma**: Random Forest (champion) vs HistGradientBoosting (challenger)

**Input** (12 fitur, focus pada performance history):
- avg_score_3m, score_trend_3m
- doc_rejection_count_3m, doc_missing_days
- approval_cycle_days
- complaint_count_3m, issue_recurrence_rate
- late_response_rate
- compliance_gap_count
- site_count_served
- evaluation_volatility
- evidence_completeness_ratio

**Output**: Probabilitas (0.0-1.0) untuk label `hold_next_period`. Threshold default 0.5.

**Training metrics**:
| Metric | Random Forest (champion) | HistGB (challenger) |
|---|---|---|
| Precision | 0.929 | 0.813 |
| Recall | 0.765 | 0.765 |
| F1 | 0.839 | 0.788 |
| PR-AUC | 0.962 | 0.732 |
| Brier | 0.099 | 0.194 |

**Top Feature Importance**:
1. late_response_rate (27.6%)
2. avg_score_3m (22.8%)
3. complaint_count_3m (15.7%)
4. doc_rejection_count_3m (12.3%)

### 3.5.3 ML Sebagai Decision Support

Dua model ini **bukan auto-decide** — output diserahkan ke procurement sebagai suggestion. Klasifikasi (Preferred/Caution/etc.) dan probabilitas di-display di UI; tombol final tetap di-klik procurement. Pendekatan ini menjaga **human oversight** untuk keputusan dengan implikasi kontraktual.

### 3.5.4 Disclosure: Proof-of-Architecture

Training data outcome (`hold_next_period`, `final_recommendation`) bersifat **synthetic** karena evaluasi vendor historis tidak tersedia publik. Akurasi 98.7% & PR-AUC 0.962 menunjukkan **pipeline ML berfungsi** dan **feature importance sesuai ekspektasi domain**, bukan klaim model siap deploy produksi tanpa retrain.

Arsitektur sistem dirancang **self-improving**: setiap evaluasi yang dilakukan procurement di sistem (30 KPI bulanan via Stage 3) tersimpan dan menjadi data training real untuk retrain berkala. Field structure, training pipeline, dan inference loader sudah siap menerima data real tanpa perubahan arsitektur.

---

## 3.6 System Architecture

### 3.6.1 9-State Vendor Lifecycle

Vendor di sistem berada di salah satu state berikut, dengan transisi terkontrol via API endpoints:

```
[REGISTERED]
    ↓
[PROFILE_INCOMPLETE] → [PROFILE_SUBMITTED]
                              ↓
                ┌─────────────┼─────────────┐
                ↓             ↓             ↓
       [REVISION_REQUESTED] [QUALIFIED] [DISQUALIFIED]
            (max 3 round)        ↓
                ↓             [SELECTED] or [BACKUP] or [NOT_SELECTED]
        kembali ke
        PROFILE_SUBMITTED
```

State machine menjamin invariant: vendor yang `disqualified` tidak bisa punya `selection_status`, dan sebaliknya.

### 3.6.2 3-Stage Procurement Flow

```
STAGE 1 — QUALIFICATION REVIEW
   AHP rule-based scoring (no ML)
   ↓
STAGE 2 — SELECTION / RANKING  
   AHP scoring + Random Forest classification
   ↓
STAGE 3 — POST-OPERATION EVALUATION (monthly)
   30 KPI scoring + Random Forest risk prediction
```

Pemisahan tegas mencegah confusion: Stage 1 menjawab "layak masuk?", Stage 2 menjawab "pilih yang mana?", Stage 3 menjawab "performa cukup?".

### 3.6.3 Send-Back Flow with Bounded Revision

Sistem mengimplementasikan kontrol loop revisi:
- `revision_count` integer field tracked per vendor
- Cap maksimum 3 putaran (`MAX_VENDOR_REVISIONS = 3`)
- Setelah cap tercapai, sistem **menolak send_back lebih lanjut** — memaksa eskalasi ke Qualify atau Disqualify
- Partial re-upload: hanya dokumen `rejected` yang reset ke `pending`; dokumen `verified` tetap dipertahankan

### 3.6.4 Domain-Aware Compliance Documents

Sistem menerapkan **adaptive document requirement** berdasarkan service type:

| Vendor service type | Required documents |
|---|---|
| Trading (general goods) | 4 base (NIB, NPWP, Company Profile, Logistics Capability) |
| RWM / Waste hauling | 4 base + Izin Angkut Sampah DLH |
| B3 / Hazardous waste | 4 base + Izin DLH + Sertifikasi Pengelolaan Limbah |

Implementasi mencerminkan regulasi nyata sektor logistik Indonesia (UU No. 18/2008 tentang Pengelolaan Sampah).

---

## 3.7 Technology Stack

| Layer | Technology |
|---|---|
| Backend | FastAPI (Python 3.11), SQLAlchemy ORM |
| Database | PostgreSQL via Supabase |
| ML | scikit-learn 1.8, Random Forest |
| Frontend | React 18, Vite, TailwindCSS |
| Routing engine (sister module) | OSRM |
| Automation (sister module) | n8n |
| Deployment | Docker Compose |

---

## 3.8 Limitations & Future Work

### 3.8.1 Limitations Akui Jujur

1. **Outcome data synthetic**: label `hold_next_period` dan `final_recommendation` di-synthesize, sehingga akurasi ML tinggi mencerminkan pembelajaran pola synthetic, bukan validasi production
2. **Scope geografis Jakarta-only**: data DLH terstruktur hanya tersedia di DKI Jakarta; extension ke provinsi lain perlu sumber data tambahan
3. **Cost benchmark per-kategori**: saat ini benchmark median diambil global (semua qualified vendor); ideal: benchmark per service_type
4. **No real performance history**: sistem dirancang mengumpulkan data via Stage 3, tapi di moment penelitian belum ada history operasional cukup

### 3.8.2 Future Work

1. **Retrain dengan real evaluation data** setelah 6-12 bulan operasional
2. **Multi-region support** dengan field `dlh_permit_authority` per provinsi
3. **Cost benchmark per-service-type** untuk komparasi yang lebih fair
4. **Active learning integration** — model meminta procurement labelling untuk kasus low-confidence
5. **A/B testing arsitektur** untuk membandingkan dengan baseline pure-AHP

---

## 3.9 Reproducibility

Semua langkah methodology dapat di-reproduce:

| Step | Script / File |
|---|---|
| Fetch DLH data | `backend/scripts/fetch_dlh_data.py` |
| Enrich vendor data | `backend/scripts/enrich_dlh_vendor_data.py` |
| Generate hybrid dataset | `USE_HYBRID_GENERATOR=true HYBRID_SOURCE=dlh python3 backend/scripts/generate_vendor_module_roadmap_dummy.py` |
| Train selection model | `python3 backend/app/ml/train_selection_model.py` |
| Train risk model | `python3 backend/app/ml/train_model.py` |
| Import seed ke DB | `python3 backend/scripts/import_vendor_selection_seed.py` |

Random seed tetap (`SEED = 20260510`) untuk reproducibility numerik. File output dataset & model metadata di-tracking via git.

---

## Referensi (sementara, untuk dilengkapi)

- Republik Indonesia. (2008). *Undang-Undang Nomor 18 Tahun 2008 tentang Pengelolaan Sampah*.
- Saaty, T. L. (1980). *The Analytic Hierarchy Process*. McGraw-Hill.
- UPST DLH DKI Jakarta. (2026). *Daftar Penyedia Jasa Bidang Kebersihan Berizin*. Retrieved from https://upstdlh.id/wastemanagement/data
- Breiman, L. (2001). Random Forests. *Machine Learning*, 45(1), 5-32.
- Pergub DKI Jakarta No. 47 Tahun 2017 tentang Izin Pengangkutan Sampah.

---

**Catatan untuk penulisan skripsi**: dokumen ini adalah draft technical. Saat di-copy ke skripsi, sesuaikan bahasa formal akademis dan tambahkan citation style sesuai pedoman kampus.

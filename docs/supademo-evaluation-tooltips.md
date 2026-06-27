# Supademo — Evaluation Tooltip Copy

> **Cara pakai**: Copy teks tooltip per step → paste ke Supademo tooltip box.
> Format: setiap step punya **Action** (di mana hover/klik di Supademo) + **Tooltip text** (yang di-paste).
> Bahasa default: English (match UI). Indonesia versi di bagian bawah.

---

## STEP 1 — Welcome (intro cover)
**Action**: Cover screen
**Tooltip**:
```
HOW TO USE: EVALUATION

Welcome to Stage 3 of the procurement flow. Here you score monthly KPIs for vendors that are currently operating, and the system uses those scores to forecast next-period risk.
```

---

## STEP 2 — Open Evaluation Menu
**Action**: Hover sidebar item "Evaluation"
**Tooltip**:
```
Click Evaluation in the sidebar to open the monthly KPI assessment workspace.
```

---

## STEP 3 — Land on Page
**Action**: Page loaded
**Tooltip**:
```
This page only lists vendors that are currently operational — those selected or kept as backup in Stage 2. Pending and rejected vendors do not appear here.
```

---

## STEP 4 — Page Description
**Action**: Hover di paragraf di bawah judul
**Tooltip**:
```
Monthly KPI assessment for vendors in active operation. If a vendor you expect is missing, go back to Ranking & Recommendation and select them first.
```

---

## STEP 5 — Evaluation Period Indicator
**Action**: Hover di indikator periode (bulan-tahun)
**Tooltip**:
```
This is the current evaluation period. Vendors are scored once per month based on this period's operational performance.
```

---

## STEP 6 — Search Bar
**Action**: Hover di search input "Search logistics vendor"
**Tooltip**:
```
Use this search to quickly find a vendor by name, contact person, or email.
```

---

## STEP 7 — Type a Search
**Action**: Type "PT" di search
**Tooltip**:
```
Type any keyword — the queue filters live. Useful when you have many active vendors and want to focus on one.
```

---

## STEP 8 — Readiness Filter
**Action**: Hover di dropdown "All readiness"
**Tooltip**:
```
This filter splits the queue by evaluation readiness — Ready (all data available) or Incomplete (missing capability or contact info).
```

---

## STEP 9 — Vendor Name Column
**Action**: Hover di header "Vendor Name"
**Tooltip**:
```
This column shows the vendor's name and their primary service capability under the name.
```

---

## STEP 10 — Status Column
**Action**: Hover di header "Status"
**Tooltip**:
```
Status shows two pieces: the vendor's account status and a readiness indicator for whether their profile is complete enough to evaluate.
```

---

## STEP 11 — Latest Score Column
**Action**: Hover di header "Latest Score"
**Tooltip**:
```
Latest Score is the KPI total from the most recent evaluation. Empty when the vendor has never been evaluated.
```

---

## STEP 12 — Next-Period Risk Column
**Action**: Hover di header "Next-Period Risk" (atau "ML Prediction")
**Tooltip**:
```
This is the AI's forecast for next period's performance risk. It's based on past evaluation history — empty when no history exists yet.
```

---

## STEP 13 — Latest Evaluation Column
**Action**: Hover di header "Latest Evaluation"
**Tooltip**:
```
This column shows when the vendor was last evaluated. Use it to spot vendors who haven't been evaluated this month yet.
```

---

## STEP 14 — Action Column
**Action**: Hover di header "Action"
**Tooltip**:
```
The Action column holds the Evaluate button — click it to score the vendor for the current period.
```

---

## STEP 15 — Empty Row State
**Action**: Hover di row dengan Latest Score "-" dan Latest Evaluation "-"
**Tooltip**:
```
Empty values mean this vendor has not been evaluated yet. Their next-period risk forecast will appear after the first evaluation is submitted.
```

---

## STEP 16 — Click Evaluate Button
**Action**: Hover di tombol "Evaluate"
**Tooltip**:
```
Click Evaluate to open the scoring form for this vendor.
```

---

## STEP 17 — Evaluation Form Opens
**Action**: Form opens (modal or detail view)
**Tooltip**:
```
This is the evaluation form. You'll score five core KPIs — each represents a different aspect of monthly logistics performance.
```

---

## STEP 18 — Vendor Context Header
**Action**: Hover di vendor info di atas form
**Tooltip**:
```
Vendor identity and last-period reference are shown here so you can compare this month against the previous one.
```

---

## STEP 19 — KPI01 Card
**Action**: Hover di KPI01 (On-time delivery / arrival)
**Tooltip**:
```
KPI01 measures on-time delivery or service completion. Source: route schedule, arrival timestamp, POD record.
```

---

## STEP 20 — KPI02 Card
**Action**: Hover di KPI02 (Operational coordination)
**Tooltip**:
```
KPI02 measures operational coordination and continuity. Source: route assignment, fleet readiness, missed job log.
```

---

## STEP 21 — KPI03 Card
**Action**: Hover di KPI03 (Handling quality)
**Tooltip**:
```
KPI03 measures handling quality. Source: handling checklist, condition note, damage report.
```

---

## STEP 22 — KPI04 Card
**Action**: Hover di KPI04 (Compliance & documentation)
**Tooltip**:
```
KPI04 measures compliance and documentation. Source: SLA recap, POD, delivery note, invoice support.
```

---

## STEP 23 — KPI05 Card
**Action**: Hover di KPI05 (Incident & complaint)
**Tooltip**:
```
KPI05 measures incident and complaint handling. Source: complaint record, incident log, escalation note.
```

---

## STEP 24 — Score Category Dropdown
**Action**: Hover di dropdown "Strong / Acceptable / Follow-up"
**Tooltip**:
```
Pick a category that matches the vendor's performance: Strong (85-100), Acceptable (70-84), or Follow-up (0-69).
```

---

## STEP 25 — Score Number Input
**Action**: Hover di input poin
**Tooltip**:
```
Fine-tune the exact number inside the category range. The system enforces the range automatically.
```

---

## STEP 26 — Tindak Lanjut Field
**Action**: Hover di field "Tindak Lanjut" / Action note
**Tooltip**:
```
This field is for the action note — what should happen next based on this KPI's score. Useful for vendors needing follow-up.
```

---

## STEP 27 — Source Hint
**Action**: Hover di area hint kecil di tiap KPI
**Tooltip**:
```
The source hint reminds you which operational record to check before assigning a score. Use it to keep scoring evidence-based.
```

---

## STEP 28 — Documentation Basis Dropdown
**Action**: Hover di dropdown "Route records / Vendor docs / Ops review"
**Tooltip**:
```
This dropdown records what kind of evidence backs your scoring — Route records, Vendor documents, or Ops review note.
```

---

## STEP 29 — Incident Flag
**Action**: Hover di dropdown "No issue / Has issue"
**Tooltip**:
```
Mark whether this KPI had any incident during the month — used by the ML model for risk forecasting.
```

---

## STEP 30 — Total Score Indicator
**Action**: Hover di running total score di atas form
**Tooltip**:
```
This is the running total — sum of all KPI scores entered so far. It updates live as you fill in each KPI.
```

---

## STEP 31 — Save Draft
**Action**: Hover di tombol "Save Draft"
**Tooltip**:
```
Save Draft stores your work in the browser so you can come back later without losing entries.
```

---

## STEP 32 — Submit Evaluation
**Action**: Hover di tombol "Submit Evaluation"
**Tooltip**:
```
Click Submit to finalize. The KPI total becomes the Latest Score and the ML model forecasts next-period risk.
```

---

## STEP 33 — Confirmation Modal
**Action**: Modal konfirmasi muncul
**Tooltip**:
```
This modal confirms your submission. Once submitted, the evaluation is locked for this period — only a new period can override it.
```

---

## STEP 34 — Visual Feedback
**Action**: Row di tabel update — Latest Score & Latest Evaluation terisi
**Tooltip**:
```
The vendor's row now shows the new Latest Score and Latest Evaluation date. The Next-Period Risk forecast updates within a moment.
```

---

## STEP 35 — Latest Evaluation Panel
**Action**: Hover di panel "Latest Evaluation Result"
**Tooltip**:
```
This panel summarizes the most recent evaluation — total score, category, ML risk forecast, and the period it covers.
```

---

## STEP 36 — ML Risk Forecast Indicator
**Action**: Hover di chip "Low / Medium / High" hasil ML
**Tooltip**:
```
This forecast tells you the AI's confidence that the vendor will struggle next period. Use it as decision support, not a verdict.
```

---

## STEP 37 — Re-evaluate Same Period
**Action**: Hover di tombol "Edit Draft" atau "Re-evaluate"
**Tooltip**:
```
You can update an evaluation while it's still a draft. Once submitted for the period, only a new period evaluation can override it.
```

---

## STEP 38 — Closing
**Action**: Outro cover
**Tooltip**:
```
You finished the Evaluation tutorial. You can now:
score the five monthly KPIs, attach action notes per KPI, mark evidence basis and incident flags, submit the evaluation, and read the AI's next-period risk forecast.

That's the full procurement flow — Vendor Review, Ranking, and Evaluation.
```

---

# 🇮🇩 VERSI BAHASA INDONESIA (Step Kunci)

> Pakai versi ini kalau Supademo-mu mau full Bahasa Indonesia.

**Step 1** — Welcome
```
CARA PAKAI: EVALUATION

Selamat datang di Stage 3 alur procurement. Di sini Anda memberi skor KPI bulanan untuk vendor yang sedang beroperasi, dan sistem memakai skor tersebut untuk meramalkan risiko periode berikutnya.
```

**Step 3** — Land on Page
```
Halaman ini hanya menampilkan vendor yang sedang operasional — vendor yang di Stage 2 ditandai Selected atau Backup. Vendor pending atau rejected tidak muncul di sini.
```

**Step 8** — Readiness Filter
```
Filter ini memisahkan queue berdasarkan kesiapan evaluasi — Ready (data lengkap) atau Incomplete (profile vendor belum lengkap).
```

**Step 12** — Next-Period Risk
```
Ini adalah prediksi AI untuk risiko performa periode berikutnya. Dihitung dari riwayat evaluasi sebelumnya — kosong jika vendor belum pernah dievaluasi.
```

**Step 17** — Evaluation Form
```
Ini form evaluasi. Anda akan memberi skor lima core KPI — masing-masing merepresentasikan aspek berbeda dari performa logistik bulanan.
```

**Step 19** — KPI01
```
KPI01 mengukur on-time delivery atau service completion. Sumber: jadwal rute, timestamp kedatangan, POD record.
```

**Step 23** — KPI05
```
KPI05 mengukur penanganan incident dan complaint. Sumber: catatan komplain, log insiden, escalation note.
```

**Step 24** — Score Category
```
Pilih kategori sesuai performa vendor: Strong (85-100), Acceptable (70-84), atau Follow-up (0-69).
```

**Step 26** — Tindak Lanjut
```
Field ini untuk action note — apa yang perlu ditindaklanjuti berdasarkan skor KPI ini. Berguna untuk vendor yang perlu perhatian khusus.
```

**Step 28** — Documentation Basis
```
Dropdown ini mencatat jenis evidence yang menjadi dasar penilaian — Route records, dokumen vendor, atau catatan ops review.
```

**Step 32** — Submit
```
Klik Submit untuk finalisasi. Total skor KPI menjadi Latest Score dan model ML memprediksi risiko periode berikutnya.
```

**Step 36** — ML Risk Forecast
```
Forecast ini memberi tahu seberapa yakin AI bahwa vendor akan struggle di periode berikutnya. Gunakan sebagai decision support, bukan vonis final.
```

**Step 38** — Closing
```
Tutorial Evaluation selesai. Sekarang Anda bisa:
memberi skor lima KPI bulanan, mencatat action note per KPI, menandai dasar evidence dan incident flag, submit evaluasi, dan membaca prediksi risiko AI untuk periode berikutnya.

Itu seluruh alur procurement — Vendor Review, Ranking, dan Evaluation.
```

---

# 📌 TIPS REKAMAN SUPADEMO

1. **Setup data demo**:
   - Minimal 3 vendor selected (untuk diisi di queue)
   - 1 vendor sudah pernah dievaluasi bulan lalu (untuk tunjukkan Latest Score & Next-Period Risk terisi)
   - 1 vendor belum pernah dievaluasi (untuk tunjukkan state kosong)
   - 1 vendor dengan status Incomplete (untuk demo readiness filter)

2. **Demo hero vendor**: PT. ARIE KARYA UTAMA atau vendor real DLH yang sudah Selected — argumen sidang kuat.

3. **Flow demo direkomendasikan**:
   - Land on page → scan queue
   - Click Evaluate pada vendor belum dievaluasi
   - Fill 5 KPI dengan kategori variasi (Strong, Acceptable, Follow-up)
   - Show total score live update
   - Submit
   - Show row update + ML risk muncul

4. **Pacing**: KPI explanation step (19-23) tahan 5-6 detik agar viewer paham tiap KPI. Step lain 3-4 detik cukup.

5. **Hindari over-record**: 38 step terlalu banyak untuk 1 video; bisa split jadi 2:
   - Part 1: Step 1-15 (overview & queue)
   - Part 2: Step 16-38 (evaluation flow)

---

**Total step**: 38
**Estimasi durasi video**: 5–7 menit (target ~8-10 detik per step, KPI explanation lebih lama).

---

# 📚 SERIES RECAP

```
docs/
├── supademo-vendor-review-tooltips.md           ← 72 step (Vendor Review queue)
├── supademo-vendor-detail-tooltips.md           ← 38 step (Vendor Detail page)
├── supademo-ranking-recommendation-tooltips.md  ← 41 step (Ranking page)
└── supademo-evaluation-tooltips.md              ← 38 step (Evaluation page) [NEW]
```

**Total**: 189 step Supademo untuk full procurement tutorial series.

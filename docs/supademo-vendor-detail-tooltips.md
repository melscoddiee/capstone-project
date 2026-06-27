# Supademo — Vendor Detail Page Narrative Tooltips

> Fokus: halaman **View Detail** vendor (`/procurement/vendors/{id}`).
> Style: setiap tooltip adalah **narasi yang menjelaskan** — bukan sekadar label.
> Procurement staff baru sekali baca → langsung paham fungsi tiap section + cara mengambil keputusan.

---

## STEP 1 — Land on Vendor Detail
**Action**: Halaman View Detail loaded, vendor "TESTVENDOR" terlihat
**Tooltip**:
```
This is the Vendor Detail page. Everything you need to qualify a vendor lives here in one screen — vendor identity, AHP score breakdown, profile sections, the document table, and the four decision buttons on the right.
```

---

## STEP 2 — Vendor Name & Status Badges
**Action**: Hover di nama "TESTVENDOR" + 3 badge (Pending, Not Qualified, Not Selected)
**Tooltip**:
```
At the top you see the vendor name and three status badges:
• Status (Pending) — overall account state
• Qualification (Not Qualified) — Stage 1 decision
• Selection (Not Selected) — Stage 2 decision

These three badges always reflect the latest state — they update instantly when you make a decision.
```

---

## STEP 3 — Ready Indicator Chip
**Action**: Hover di chip "Waiting for complete package"
**Tooltip**:
```
This indicator is your gating check. "Waiting for complete package" means the profile or required documents are not yet complete — so the Qualify button stays disabled. When everything is verified, this chip flips to "Ready to qualify" and Qualify unlocks.
```

---

## STEP 4 — Back to List & Refresh
**Action**: Hover di tombol "Back to List" dan "Refresh"
**Tooltip**:
```
Use Back to List to return to the queue without losing your filters. Refresh pulls the latest data — handy if a vendor just uploaded a new document while this page was open.
```

---

## STEP 5 — AHP Qualification Score Card (intro)
**Action**: Hover di seluruh card AHP di kiri (angka besar 0/100)
**Tooltip**:
```
This is the AHP Qualification Score — your transparent decision support. It's a rule-based score from 0 to 100 across three weighted dimensions. There's no machine learning here on purpose: qualification is a compliance gate that must be deterministic and explainable to vendors.
```

---

## STEP 6 — Why Score is 0
**Action**: Hover di angka "0/100"
**Tooltip**:
```
TESTVENDOR scores 0 because nothing has been completed yet — no documents uploaded, profile mostly empty, no compliance items earned. As the vendor uploads documents and you verify them, this number will grow live on this page.
```

---

## STEP 7 — Recommendation Pill (current state)
**Action**: Hover di pill merah "Significant gaps — send back or hold"
**Tooltip**:
```
The pill below the score gives a one-line recommendation:
• 85 or higher → Ready to qualify
• 70–84 → Qualify with note
• 50–69 → Needs improvement before qualification
• Below 50 → Significant gaps — send back or hold

The pill is decision support, not a command — you still choose the final action.
```

---

## STEP 8 — Explanation Note Under Score
**Action**: Hover di paragraf "Rule-based scoring across 3 dimensions..."
**Tooltip**:
```
This note reminds you (and any auditor) that the AHP score is decision support only. The procurement staff makes the final call — the system never auto-decides.
```

---

## STEP 9 — Document Completeness Dimension
**Action**: Hover di bar "Document completeness — 50% weight"
**Tooltip**:
```
Document completeness has the biggest weight (50%) because documents are the strongest objective signal of a vendor's readiness. The score is calculated simply: (verified required documents ÷ total required documents) × 50.

For TESTVENDOR: 0 of 4 documents are verified → 0/50 points.
```

---

## STEP 10 — Adaptive Required Documents
**Action**: Hover di "0/4 required documents verified"
**Tooltip**:
```
"Required" is adaptive. A general vendor needs 4 documents (NIB, NPWP, Company Profile, Logistics Capability). A waste-hauling vendor also needs the DLH permit — so their requirement becomes 5. The system reads service type and adjusts automatically.
```

---

## STEP 11 — Profile Completeness Dimension
**Action**: Hover di bar "Profile completeness — 30% weight"
**Tooltip**:
```
Profile completeness checks that all essential fields are filled: company name, contact, tax number, address, service coverage, pricing, payment term, and the logistics capability data. It's all-or-nothing — 30 points if complete, 0 if any essential field is empty.

TESTVENDOR has empty fields → 0/30.
```

---

## STEP 12 — Compliance Check Dimension
**Action**: Hover di bar "Compliance check — 20% weight"
**Tooltip**:
```
Compliance check is the 20% domain layer. It's broken into three sub-items so you (and the vendor) can see exactly what's missing. Hover the sub-items below to see each one.
```

---

## STEP 13 — Compliance Sub-item: Tax Number
**Action**: Hover di "Tax number on file" (0/5)
**Tooltip**:
```
First sub-item: Tax number on file (5 points). If the vendor has filled their NPWP field in the profile, this point is earned automatically — no document verification needed for this signal, just presence.
```

---

## STEP 14 — Compliance Sub-item: NIB Verified
**Action**: Hover di "Business License (NIB/OSS) verified" (0/5)
**Tooltip**:
```
Second sub-item: NIB / OSS verified (5 points). This requires you to actually verify the Business License document — not just upload. It's a stronger signal than just having a tax number on file.
```

---

## STEP 15 — Compliance Sub-item: Track Record or Cert
**Action**: Hover di "Operating track record or certification on file" (0/10)
**Tooltip**:
```
Third sub-item (10 points) is domain-aware. For a waste vendor, this becomes "DLH permit verified". For a general vendor, it falls back to track record — at least 2 years in operation earns the full 10 points, or having certification details earns 5 points as a partial credit.
```

---

## STEP 16 — Review Summary Cards Intro
**Action**: Hover di header "Review summary"
**Tooltip**:
```
Below the AHP card, the Review Summary shows the four operational metrics in plain numbers. These are the same signals the AHP score uses — just presented as quick stats for at-a-glance reading.
```

---

## STEP 17 — Required Uploaded Card
**Action**: Hover di card "REQUIRED UPLOADED 0/4"
**Tooltip**:
```
Required Uploaded shows how many of the mandatory documents the vendor has uploaded (regardless of whether you've verified them). For TESTVENDOR: zero out of four — the vendor hasn't started uploading yet.
```

---

## STEP 18 — Required Verified Card
**Action**: Hover di card "REQUIRED VERIFIED 0/4"
**Tooltip**:
```
Required Verified is the stricter count: documents you have personally verified. Verification is what counts toward the AHP Document Completeness dimension. A document can be uploaded but still pending your review.
```

---

## STEP 19 — Onboarding Risk Card
**Action**: Hover di card "ONBOARDING RISK High 100% probability"
**Tooltip**:
```
Onboarding Risk is the ML model's prediction of how likely this vendor will fail the qualification process. High risk here (100%) reflects the empty state — no profile, no documents. This number drops as the vendor completes their profile.
```

---

## STEP 20 — Selection Score Card
**Action**: Hover di card "SELECTION SCORE 50.05 Not selected"
**Tooltip**:
```
Selection Score (50.05) is the Stage 2 AHP score — the one used in Ranking & Recommendation if the vendor ever gets qualified. You don't need to act on this in Stage 1; it's shown for context so you know what the vendor's selection profile would look like later.
```

---

## STEP 21 — Action Items Yellow Banner
**Action**: Hover di alert banner kuning
**Tooltip**:
```
This yellow banner is the system's punch list — a single sentence that summarizes what needs to happen before this vendor can be qualified. It's auto-generated from the gaps the AHP score detected. Read it first; it tells you exactly what to do next.
```

---

## STEP 22 — Decision Panel Intro
**Action**: Hover di header "DECISION" di kanan
**Tooltip**:
```
This is your Decision Panel. Four actions live here, in priority order. Read the helper note at the top — it reminds you when each button is available so you never wonder "why is Qualify disabled?".
```

---

## STEP 23 — Why Qualify is Disabled
**Action**: Hover di button Qualify (disabled, abu-abu)
**Tooltip**:
```
Qualify is greyed out because the gating rule isn't met yet: profile must be complete AND all required documents must be verified. This is enforced both on the frontend (the button disables) and in the backend (the API will refuse) — so the rule can't be bypassed.
```

---

## STEP 24 — Qualify with Note
**Action**: Hover di button "Qualify with Note"
**Tooltip**:
```
Qualify with Note is the "qualified with a caveat" path. Use it when the profile is complete and required documents are uploaded — but verification is not 100% finished and you still want to let the vendor proceed to Stage 2 with a flag. A reason is required and will be visible to the vendor.
```

---

## STEP 25 — Send Back
**Action**: Hover di button "Send Back"
**Tooltip**:
```
Send Back asks the vendor to fix something specific. Only documents you previously rejected reset to Pending — verified documents stay verified, so the vendor's effort (and yours) is preserved. The system caps Send Back at 3 rounds to prevent endless revision loops.
```

---

## STEP 26 — Disqualify
**Action**: Hover di button "Disqualify"
**Tooltip**:
```
Disqualify is final — the vendor is removed from the candidate pool and cannot proceed. Any selection state is automatically cleared. Use it when the vendor truly cannot meet the standard (for example, a waste vendor that refuses to upload the mandatory DLH permit).
```

---

## STEP 27 — Company & Contact Section
**Action**: Hover di card "Company & Contact"
**Tooltip**:
```
This section displays the vendor's identity and procurement-facing contact. Empty fields here mean the vendor still needs to fill in their profile from their portal — you do not edit these as procurement; only the vendor can.
```

---

## STEP 28 — Logistics Capability Section
**Action**: Hover di card "Logistics Capability"
**Tooltip**:
```
Logistics Capability is the operational fit data: vehicle type, service type, capacity unit, fleet count. The Service type field is especially important — it's what triggers the DLH permit requirement for waste vendors.
```

---

## STEP 29 — Commercial Offer Section
**Action**: Hover di card "Commercial Offer"
**Tooltip**:
```
Commercial Offer is the pricing data used in Stage 2. The price range is later compared against the market median to compute the cost competitiveness score. Empty values here mean the vendor must still fill commercial info before they can be qualified.
```

---

## STEP 30 — Review Checklist (right side)
**Action**: Hover di card "Review checklist"
**Tooltip**:
```
The Review Checklist is your one-line progress tracker. Each row mirrors a gating condition:
• Profile completed
• Required documents uploaded
• Required documents verified
• Ready for selection

When all four flip to green, the vendor is ready to qualify.
```

---

## STEP 31 — Vendor Documents Table Header
**Action**: Hover di header "Vendor documents"
**Tooltip**:
```
This table lists every document type the system supports — required, conditional, and optional. Even documents that have not been uploaded yet appear here so you can see at a glance what's missing.
```

---

## STEP 32 — Document Row: Required Tag
**Action**: Hover di tag "REQUIRED" pada Business License (NIB/OSS)
**Tooltip**:
```
The "Required" tag means this document is mandatory for every vendor. Without it, you cannot Qualify. The Required column repeats this so it's always visible regardless of scroll position.
```

---

## STEP 33 — Document Row: Upload State
**Action**: Hover di kolom "Upload state" → "Missing — Waiting for vendor upload"
**Tooltip**:
```
The Upload state shows whether the vendor has even uploaded the file yet. "Missing — Waiting for vendor upload" means the ball is in the vendor's court; you'll see the file appear here once they upload.
```

---

## STEP 34 — Document Row: Verification
**Action**: Hover di kolom "Verification" → "Missing"
**Tooltip**:
```
Verification is your column. Once the vendor uploads, you'll see Verify and Reject options here. Verify counts toward the AHP Document Completeness dimension; Reject increments the document's resubmission counter and adds a reason the vendor must respond to.
```

---

## STEP 35 — Document Row: Actions Menu
**Action**: Hover di ikon ⋮ (3 dots) di kolom Actions
**Tooltip**:
```
This Actions menu (⋮) opens per-document options like Verify, Reject, Request resubmission, and View file. The menu adapts to the document's current state — for example, "Verify" doesn't appear until the vendor actually uploads something.
```

---

## STEP 36 — Live Score Update
**Action**: Hover bagian umum AHP card kembali
**Tooltip**:
```
Each verification or rejection updates the AHP score in real time. You don't need to refresh — just verify a document and the Document Completeness bar above grows visibly. This live feedback is what makes the page a "decision support" tool rather than a static form.
```

---

## STEP 37 — Recommended Workflow
**Action**: Pan camera ke seluruh halaman
**Tooltip**:
```
Recommended workflow on this page:
1. Read the yellow action banner first
2. Glance at the AHP score and recommendation pill
3. Check the Review checklist — which condition is failing?
4. Verify or reject documents in the table
5. Choose the right decision button on the right

Following this order means you never miss a gating condition.
```

---

## STEP 38 — Closing
**Action**: Layar normal
**Tooltip**:
```
You finished the Vendor Detail tutorial. You now understand:
• The three AHP dimensions and how they're scored
• Why Qualify is gated and when it unlocks
• How Qualify with Note, Send Back, and Disqualify differ
• The Review checklist as a quick gating tracker
• How verifying a document live-updates the score

Next: learn how to handle the Send Back flow round-by-round.
```

---

# 🇮🇩 VERSI INDONESIA — STEP KUNCI

> Pakai ini kalau Supademo-mu mau Bahasa Indonesia.
> Step number sama persis, action sama; cuma teks tooltip yang diganti.

**Step 1** — Land on Vendor Detail
```
Ini halaman Vendor Detail. Semua yang Anda butuhkan untuk mengualifikasi vendor ada di satu layar ini — identitas vendor, breakdown AHP score, profil, tabel dokumen, dan empat tombol keputusan di kanan.
```

**Step 5** — AHP Card Intro
```
Ini AHP Qualification Score — decision support yang transparan. Skor 0–100 dari tiga dimensi berbobot. Sengaja tidak pakai machine learning di sini: kualifikasi adalah compliance gate yang harus deterministik dan bisa dijelaskan ke vendor.
```

**Step 7** — Recommendation Pill
```
Pill di bawah skor memberi rekomendasi satu baris:
• 85 ke atas → Ready to qualify
• 70–84 → Qualify with note
• 50–69 → Perlu perbaikan sebelum qualify
• Di bawah 50 → Significant gaps, sebaiknya send back atau hold

Pill ini cuma saran — keputusan tetap di Anda.
```

**Step 9** — Document Completeness
```
Document completeness punya bobot terbesar (50%) karena dokumen adalah sinyal paling objektif tentang kesiapan vendor. Rumusnya: (jumlah dokumen wajib terverifikasi ÷ total dokumen wajib) × 50.

Untuk TESTVENDOR: 0 dari 4 dokumen verified → 0/50 poin.
```

**Step 10** — Adaptive Required
```
"Required" itu adaptif. Vendor umum butuh 4 dokumen (NIB, NPWP, Company Profile, Logistics Capability). Vendor pengangkut sampah wajib menambah Izin DLH — jadi requirement-nya jadi 5. Sistem membaca service type vendor dan menyesuaikan sendiri.
```

**Step 11** — Profile Completeness
```
Profile completeness mengecek apakah semua field esensial sudah terisi: nama perusahaan, kontak, NPWP, alamat, service coverage, pricing, payment term, dan logistics capability. Sifatnya all-or-nothing — 30 poin kalau lengkap, 0 kalau ada field esensial yang kosong.
```

**Step 12** — Compliance Check
```
Compliance check adalah dimensi 20% — domain-spesifik. Terbagi tiga sub-item supaya Anda (dan vendor) tahu persis apa yang kurang. Hover sub-item di bawah untuk lihat masing-masing.
```

**Step 15** — Track Record or Cert
```
Sub-item ketiga (10 poin) adalah domain-aware. Untuk vendor waste, ini berubah jadi "Izin DLH terverifikasi". Untuk vendor umum, fallback ke track record — vendor dengan ≥2 tahun operasi dapat 10 poin penuh, atau punya certification detail dapat 5 poin parsial.
```

**Step 21** — Yellow Action Banner
```
Banner kuning ini adalah punch list dari sistem — satu kalimat yang merangkum apa yang harus terjadi sebelum vendor bisa di-qualify. Otomatis dihasilkan dari gap yang dideteksi AHP. Baca ini dulu; dia kasih tahu Anda persis next-step.
```

**Step 23** — Why Qualify Disabled
```
Qualify ter-disabled karena gating rule belum terpenuhi: profil harus lengkap DAN semua dokumen wajib terverifikasi. Aturan ini dipatuhi di frontend (tombol disable) dan di backend (API tolak request) — tidak bisa di-bypass.
```

**Step 24** — Qualify with Note
```
Qualify with Note adalah jalur "lulus dengan catatan". Pakai ketika profil lengkap dan dokumen sudah diupload — tapi verifikasi belum 100% selesai dan Anda mau vendor lanjut ke Stage 2 dengan flag. Catatan wajib diisi dan akan dilihat vendor.
```

**Step 25** — Send Back
```
Send Back meminta vendor memperbaiki sesuatu yang spesifik. Hanya dokumen yang Anda reject sebelumnya yang reset ke Pending — dokumen yang sudah verified tetap verified, jadi usaha vendor (dan Anda) tidak hilang. Sistem cap Send Back maksimal 3 putaran untuk cegah loop revisi.
```

**Step 30** — Review Checklist
```
Review Checklist adalah progress tracker satu baris. Tiap row mencerminkan satu gating condition:
• Profile completed
• Required documents uploaded
• Required documents verified
• Ready for selection

Saat keempatnya jadi hijau, vendor siap di-qualify.
```

**Step 36** — Live Score Update
```
Setiap verifikasi atau rejection meng-update AHP score secara real-time. Anda tidak perlu refresh — cukup verify satu dokumen, dan Document Completeness bar di atas langsung tumbuh. Live feedback inilah yang membuat halaman ini decision support, bukan form statis.
```

**Step 37** — Recommended Workflow
```
Workflow yang direkomendasikan di halaman ini:
1. Baca banner aksi kuning dulu
2. Lirik AHP score dan pill rekomendasi
3. Cek Review checklist — condition mana yang gagal?
4. Verify atau reject dokumen di tabel
5. Pilih tombol keputusan di kanan

Urutan ini bikin Anda tidak pernah miss gating condition.
```

---

# 📌 NOTES UNTUK REKAMAN

1. **Skenario demo**: pakai TESTVENDOR (semua kosong) → demo flow lengkap dari nol. Setelah itu, demo dengan vendor real DLH (PT. ARIE) yang AHP score-nya tinggi → tunjukkan kontras.

2. **Highlight pacing**: step explanation (AHP dimensions) tahan lebih lama (4–6 detik), step navigasi (back, refresh) cukup 2–3 detik.

3. **Cursor pacing**: hover dulu 0.5 detik sebelum tooltip muncul — kasih waktu viewer mata pindah.

4. **Order matters**: Step 1 → 38 sequential. Jangan skip karena alur logical (header → AHP intro → AHP details → summary → decision → profile → docs → recommended workflow).

**Total step**: 38
**Estimasi durasi**: 4–5 menit (lebih lambat dari Vendor Review umum karena banyak explanation steps).

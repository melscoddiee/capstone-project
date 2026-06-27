# Supademo — Ranking & Recommendation Tooltip Copy

> **Cara pakai**: Copy teks tooltip per step → paste ke Supademo tooltip box.
> Format: setiap step punya **Action** (di mana hover/klik di Supademo) + **Tooltip text** (yang di-paste).
> Bahasa default: English (match UI). Indonesia versi di bagian bawah.

---

## STEP 1 — Welcome (intro cover)
**Action**: Cover screen
**Tooltip**:
```
HOW TO USE: RANKING & RECOMMENDATION

Welcome to Stage 2 of the procurement flow. Here you compare vendors that already passed Vendor Review and decide who becomes your operational vendor, who stays as backup, and who is not selected this round.
```

---

## STEP 2 — Open Ranking & Recommendation Menu
**Action**: Hover sidebar item "Ranking & Recommendation"
**Tooltip**:
```
Click Ranking & Recommendation in the sidebar to open the shortlisting workspace.
```

---

## STEP 3 — Land on Page
**Action**: Page loaded
**Tooltip**:
```
This page only shows vendors that already passed the qualification stage. The separation is deliberate — Vendor Review answers "who's eligible?", and this page answers "who do we actually pick?".
```

---

## STEP 4 — Page Description
**Action**: Hover di paragraf di bawah judul
**Tooltip**:
```
Use the Selection Score, Risk level, and Recommendation outputs as decision support. Just like Stage 1, the final action is always yours — the system suggests, you decide.
```

---

## STEP 5 — Qualified Candidates Card
**Action**: Hover di card "Qualified Candidates"
**Tooltip**:
```
Qualified Candidates — the size of your active candidate pool. Every vendor here has already passed qualification and is now eligible for selection.
```

---

## STEP 6 — Selected Vendors Card
**Action**: Hover di card "Selected Vendors"
**Tooltip**:
```
Selected Vendors — how many candidates you have already marked as the operational pick. These vendors will receive job assignments.
```

---

## STEP 7 — Backup Vendors Card
**Action**: Hover di card "Backup Vendors"
**Tooltip**:
```
Backup Vendors — your standby list. These vendors are kept on hold and activated only when a primary selected vendor cannot fulfill the demand.
```

---

## STEP 8 — Top Candidate Card
**Action**: Hover di card "Top Candidate"
**Tooltip**:
```
Top Candidate — the vendor currently leading the Selection Score ranking. Use this as a quick reference for the strongest candidate in your pool.
```

---

## STEP 9 — Search Bar
**Action**: Hover di search input
**Tooltip**:
```
Search by vendor name, contact person, or email. The query is debounced so it filters smoothly without spamming requests.
```

---

## STEP 10 — Type a Search
**Action**: Type "PT" di search
**Tooltip**:
```
Type any keyword — the table filters live. Clear the input with the X icon when you want to see everyone again.
```

---

## STEP 11 — Risk Filter Dropdown
**Action**: Hover di dropdown "All risk levels"
**Tooltip**:
```
Filter by Risk level: Low, Medium, or High. Combine this with the Recommendation filter to drill down — for example, "Low risk + Preferred" to find your safest top picks.
```

---

## STEP 12 — Recommendation Filter Dropdown
**Action**: Hover di dropdown "All recommendations"
**Tooltip**:
```
Filter by Recommendation status: Preferred, Caution, Not recommended, or "Belum diputuskan" for vendors you haven't decided on yet.
```

---

## STEP 13 — Reset Filters Button
**Action**: Set a filter, then hover di "Reset"
**Tooltip**:
```
Click Reset to clear search and all filters at once. A small note also appears under the toolbar showing how many vendors match the current filters.
```

---

## STEP 14 — Table Header
**Action**: Hover di header table
**Tooltip**:
```
The table lists every qualified vendor with the key signals procurement needs to compare them side by side.
```

---

## STEP 15 — Vendor Column
**Action**: Hover di header "Vendor"
**Tooltip**:
```
Vendor shows the company name and contact email. Real DLH vendors appear with their authentic PT/CV name; synthetic supplement vendors use "PT Vendor Logistik NNNN".
```

---

## STEP 16 — Coverage Column
**Action**: Hover di header "Coverage"
**Tooltip**:
```
Coverage shows the geographic area or industrial zone the vendor serves. Long descriptions are truncated for readability — hover the text to see the full coverage.
```

---

## STEP 17 — Capability Column
**Action**: Hover di header "Capability"
**Tooltip**:
```
Capability shows the vendor's vehicle type and service type. Service types like "Municipal waste hauling" indicate a waste-management vendor, which is why their qualification flow required a DLH permit.
```

---

## STEP 18 — Commercial Offer Column
**Action**: Hover di header "Commercial Offer"
**Tooltip**:
```
Commercial Offer shows the vendor's price range and pricing model. The system later compares each price against the market median to compute the cost competitiveness score.
```

---

## STEP 19 — Qualification Column
**Action**: Hover di header "Qualification"
**Tooltip**:
```
Qualification badge confirms the vendor's Stage 1 outcome — either Qualified or Qualified with Note. Vendors with "Not Qualified" never reach this table.
```

---

## STEP 20 — Selection Score Column (Sortable)
**Action**: Hover di header "Selection Score" + arrow indicator
**Tooltip**:
```
Selection Score is the Stage 2 AHP ranking number. Click the column header to sort descending, ascending, or off — the arrow indicates current direction.
```

---

## STEP 21 — Risk Column
**Action**: Hover di header "Risk"
**Tooltip**:
```
Risk shows the ML model's onboarding risk prediction as a percentage plus a label (Low / Medium / High). Low risk on a high score is your strongest combination.
```

---

## STEP 22 — Recommendation Column
**Action**: Hover di header "Recommendation"
**Tooltip**:
```
Recommendation reflects the combined AHP and ML output — Preferred, Caution, or Not recommended. Treat it as a suggestion, not a verdict.
```

---

## STEP 23 — Action Column
**Action**: Hover di header "Action"
**Tooltip**:
```
The Action column holds compact icon buttons for each decision. Hover any icon to see what it does without taking up extra horizontal space.
```

---

## STEP 24 — Row Highlight (Selected)
**Action**: Hover di row dengan background emerald
**Tooltip**:
```
Rows with a soft emerald background mean the vendor is already marked Selected. A green dot next to the vendor name reinforces the visual cue.
```

---

## STEP 25 — Row Highlight (Backup)
**Action**: Hover di row dengan background amber
**Tooltip**:
```
Amber background rows are vendors set as Backup. They stay visible in the list but are visually distinct so you don't accidentally double-pick them.
```

---

## STEP 26 — Sort by Score
**Action**: Click header "Selection Score"
**Tooltip**:
```
Default sort is descending — highest score first. Click again to ascending, click a third time to remove sorting and revert to the natural order.
```

---

## STEP 27 — Hover Select Vendor Icon
**Action**: Hover di icon ✓ (emerald)
**Tooltip**:
```
The check icon marks a vendor as Select Vendor (Preferred). The tooltip above the icon shows the action name on hover, so the table stays compact without losing clarity.
```

---

## STEP 28 — Hover Set as Backup Icon
**Action**: Hover di icon stacked layers (amber)
**Tooltip**:
```
The stacked-layers icon represents Set as Backup. The icon evokes "secondary copy" — kept aside for when the primary cannot deliver.
```

---

## STEP 29 — Hover Not Selected Icon
**Action**: Hover di icon ✕ (rose)
**Tooltip**:
```
The X icon marks the vendor as Not Selected for this round. The vendor stays in the qualified pool and can be re-selected in future rounds.
```

---

## STEP 30 — Hover Buka Review Vendor Icon
**Action**: Hover di icon clipboard (teal)
**Tooltip**:
```
The clipboard icon opens the vendor's full Vendor Review detail page. Use it when you need to re-check documents or AHP score before committing to a selection.
```

---

## STEP 31 — Click Select Vendor
**Action**: Click icon ✓ pada salah satu vendor
**Tooltip**:
```
Click the check icon to mark a vendor as Selected. A confirmation modal opens first — actions are never applied silently.
```

---

## STEP 32 — Confirmation Modal Opens
**Action**: Modal "Konfirmasi Pilih Vendor" muncul
**Tooltip**:
```
The modal summarizes who you are about to select, with their score and risk reminder. Read it before confirming — it's your last chance to back out cleanly.
```

---

## STEP 33 — Note Field (Optional)
**Action**: Hover di textarea "Catatan"
**Tooltip**:
```
The note field is optional but useful for audit trail. Type why you picked this vendor (e.g. "Best fit for Jakarta Selatan operations") and the note travels with the decision record.
```

---

## STEP 34 — Confirm Select Button
**Action**: Hover di tombol "Confirm Select"
**Tooltip**:
```
Click Confirm Select to finalize. The vendor's row will highlight emerald, the Selected Vendors stat card increments by one, and the top stat cards refresh.
```

---

## STEP 35 — After Selection — Visual Feedback
**Action**: Tampilkan row yang baru di-selected (highlighted emerald)
**Tooltip**:
```
The system shows immediate visual confirmation: row tinted emerald, dot indicator, and the action icon stays active to remind you of the current state.
```

---

## STEP 36 — Re-decide / Change Status
**Action**: Click icon lain pada vendor yang sudah Selected
**Tooltip**:
```
You can change a decision any time. Clicking a different action icon (Backup or Not Selected) opens the same confirmation modal — your audit trail logs every change.
```

---

## STEP 37 — Set as Backup Flow
**Action**: Click icon stacked-layers pada vendor lain
**Tooltip**:
```
Setting Backup follows the same modal pattern. Backup vendors stay in your visible list with an amber tint, so you can promote them later if needed.
```

---

## STEP 38 — Not Selected Flow
**Action**: Click icon X pada vendor lain
**Tooltip**:
```
Not Selected does not remove the vendor from the pool — it only marks them as unpicked for this round. They remain searchable and eligible for future selection rounds.
```

---

## STEP 39 — Pagination
**Action**: Scroll ke bawah → pagination component
**Tooltip**:
```
The table paginates qualified vendors only. The page indicator tells you exactly how many vendors fit your filters — much less noise than scrolling through every vendor in the system.
```

---

## STEP 40 — Empty State
**Action**: Apply filter yang tidak match (untuk demo)
**Tooltip**:
```
If filters return no match, the table shows a friendly empty state instead of a blank screen. Click Reset to bring everyone back.
```

---

## STEP 41 — Closing
**Action**: Outro cover
**Tooltip**:
```
You finished the Ranking & Recommendation tutorial. You can now:
search and filter qualified vendors, sort by Selection Score, use the four compact action icons, confirm decisions through the modal with optional notes, and recognize selected/backup vendors instantly by row color.

Next: monthly Vendor Evaluation — Stage 3 of the procurement flow.
```

---

# 🇮🇩 VERSI BAHASA INDONESIA (Step Kunci)

> Pakai versi ini kalau Supademo-mu mau full Bahasa Indonesia.
> Step numbering sama persis; cuma teks tooltip yang diganti.

**Step 1** — Welcome
```
CARA PAKAI: RANKING & RECOMMENDATION

Selamat datang di Stage 2 alur procurement. Di sini Anda membandingkan vendor yang sudah lolos Vendor Review dan menentukan siapa vendor operasional, siapa backup, dan siapa yang tidak terpilih putaran ini.
```

**Step 3** — Land on Page
```
Halaman ini hanya menampilkan vendor yang sudah lolos qualification. Pemisahan ini disengaja — Vendor Review menjawab "siapa yang lolos?", halaman ini menjawab "siapa yang kita pilih?".
```

**Step 5** — Qualified Candidates
```
Qualified Candidates — jumlah pool kandidat aktif. Setiap vendor di sini sudah lolos qualification dan eligible untuk diseleksi.
```

**Step 6** — Selected Vendors
```
Selected Vendors — berapa banyak kandidat yang sudah Anda tandai sebagai pilihan operasional. Vendor ini akan menerima penugasan kerja.
```

**Step 7** — Backup Vendors
```
Backup Vendors — daftar standby Anda. Vendor ini dipertahankan dan diaktifkan hanya ketika vendor utama tidak dapat memenuhi demand.
```

**Step 20** — Selection Score (Sortable)
```
Selection Score adalah skor ranking AHP Stage 2. Klik header column untuk sort descending, ascending, atau off — arrow menunjukkan arah sort.
```

**Step 21** — Risk
```
Risk menampilkan prediksi onboarding risk dari model ML berupa persentase plus label (Low / Medium / High). Low risk pada vendor dengan skor tinggi adalah kombinasi paling kuat.
```

**Step 27** — Select Vendor Icon
```
Icon centang menandai vendor sebagai Select Vendor (Preferred). Tooltip di atas icon muncul saat hover supaya tabel tetap compact tanpa kehilangan kejelasan.
```

**Step 28** — Backup Icon
```
Icon stacked-layers merepresentasikan Set as Backup. Icon ini mengevokasi "salinan sekunder" — disimpan untuk saat primary tidak bisa mengirim.
```

**Step 31** — Click Select
```
Klik icon centang untuk menandai vendor sebagai Selected. Modal konfirmasi terbuka dulu — aksi tidak pernah diaplikasikan diam-diam.
```

**Step 33** — Note Field
```
Field catatan opsional tapi berguna untuk audit trail. Tuliskan alasan memilih vendor ini (misal "Best fit untuk operasi Jakarta Selatan") dan catatan tersebut tersimpan bersama keputusan.
```

**Step 35** — Visual Feedback
```
Sistem memberikan konfirmasi visual seketika: row berwarna emerald, dot indikator, dan icon aksi tetap aktif untuk mengingatkan Anda akan status saat ini.
```

**Step 38** — Not Selected
```
Not Selected tidak menghapus vendor dari pool — hanya menandai mereka sebagai tidak terpilih untuk putaran ini. Mereka tetap searchable dan eligible untuk putaran seleksi berikutnya.
```

**Step 41** — Closing
```
Tutorial Ranking & Recommendation selesai. Sekarang Anda bisa:
search dan filter vendor qualified, sort berdasarkan Selection Score, pakai empat icon aksi compact, konfirmasi keputusan via modal dengan note opsional, dan langsung kenali vendor selected/backup dari warna row.

Selanjutnya: Monthly Vendor Evaluation — Stage 3 alur procurement.
```

---

# 📌 TIPS REKAMAN SUPADEMO

1. **Siapkan data demo**:
   - Minimal 5 vendor qualified (untuk tunjukkan ranking)
   - 1 vendor sudah Selected (untuk highlight emerald)
   - 1 vendor sudah Backup (untuk highlight amber)
   - 1 vendor masih Pending decision (untuk demo modal flow)

2. **Highlight demo dengan vendor DLH real** (misal PT. ARIE KARYA UTAMA) sebagai top candidate — kuat visualnya saat sidang.

3. **Demo filter combo**: pilih Risk "Low" + Recommendation "Preferred" → tunjukkan vendor terbaik.

4. **Selalu rekam modal confirmation**: tunjukkan modal terbuka → ketik note → confirm → row berubah warna.

5. **Hover icon perlahan** (0.5 detik) supaya tooltip muncul jelas di video.

---

**Total step**: 41
**Estimasi durasi video**: 5–6 menit (sekitar 7 detik per step, modal & flow lebih lama).

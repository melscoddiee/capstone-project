# PROCUREMENT : HOW TO USE — VENDOR REVIEW

> Format Supademo recording script.
> Setiap **Step** = 1 screen state + 1 tooltip teal.
> Saat record, klik elemen → tampilkan tooltip → maju ke step berikut.

---

## 🎬 INTRO COVER

### Step 1 — Welcome Slide
**Layar**: Hero cover dengan ilustrasi vendor logistik
**Heading kiri**: `Logistics Management System`
**Tooltip besar (kiri tengah)**:
> **HOW TO USE: VENDOR REVIEW**
> Welcome to the Vendor Review tutorial. Follow this guide to learn how to validate vendor profiles, verify documents, calculate AHP qualification scores, and decide which vendors are ready for the selection shortlist.
**Tombol**: `Get Started`

---

## 🎬 SCENE A — LOGIN

### Step 2 — Login Note
**Layar**: Login page
**Tooltip (kanan, menunjuk ke form)**:
> As a Procurement Staff, your account is pre-created by the System Administrator. You only need to log in with your assigned email and password.

### Step 3 — Type Email
**Layar**: Login page, fokus di input email
**Tooltip (panah ke field Email)**:
> Enter your procurement staff email address here.

### Step 4 — Type Password
**Layar**: input password aktif
**Tooltip (panah ke field Password)**:
> Enter your password. Click the eye icon if you need to reveal what you typed.

### Step 5 — Click Login
**Layar**: Hover di tombol Login
**Tooltip (panah ke tombol Login)**:
> Click **Login** to enter the Procurement workspace.

---

## 🎬 SCENE B — PROCUREMENT HOME (Overview Singkat)

### Step 6 — Land on Home
**Layar**: `/procurement/dashboard`
**Tooltip (header)**:
> You have landed on the Procurement Home — the daily decision center. Before opening Vendor Review, take a quick look at the summary cards to see how many vendors are waiting.

### Step 7 — Highlight "Pending reviews"
**Layar**: Hover di summary card "Pending reviews"
**Tooltip (panah ke card)**:
> **Pending reviews** shows how many vendor profiles still need a qualification decision. This is your top priority queue.

### Step 8 — Click sidebar "Vendor Review"
**Layar**: Hover di sidebar menu "Vendor Review"
**Tooltip (panah ke menu)**:
> Click **Vendor Review** in the sidebar to open the qualification workspace.

---

## 🎬 SCENE C — VENDOR REVIEW QUEUE OVERVIEW

### Step 9 — Land on Vendor Review Queue
**Layar**: `/procurement/vendors` — full queue
**Tooltip (header hero)**:
> Welcome to the **Vendor Review Queue**. This is Stage 1 of the procurement flow — *Qualification*. Here you validate vendor profiles and documents, then decide whether each vendor is qualified for the selection shortlist.

### Step 10 — Total Vendors Card
**Layar**: Hover di card "TOTAL VENDORS"
**Tooltip (panah ke 1008)**:
> **TOTAL VENDORS** — the size of the candidate pool currently visible to procurement. The system holds 65 real vendors from DLH Jakarta plus 935 synthetic supplement vendors.

### Step 11 — Pending Card
**Layar**: Hover di card "PENDING"
**Tooltip (panah ke 5)**:
> **PENDING** — vendors waiting for a qualification decision. Start here to keep the queue moving.

### Step 12 — On Hold Card
**Layar**: Hover di card "ON HOLD"
**Tooltip (panah ke 179)**:
> **ON HOLD** — vendors that need follow-up or revision. Open these later when you have clarification ready.

### Step 13 — Docs Verified Card
**Layar**: Hover di card "DOCS VERIFIED"
**Tooltip (panah ke 62)**:
> **DOCS VERIFIED** — vendors whose required documents have already passed your verification. They are close to a Qualify decision.

### Step 14 — Qualified Pool Card
**Layar**: Hover di card "QUALIFIED POOL"
**Tooltip (panah ke 43)**:
> **QUALIFIED POOL** — vendors that already passed the qualification gate and can proceed to Ranking & Recommendation (Stage 2).

### Step 15 — Rejected Card
**Layar**: Hover di card "REJECTED"
**Tooltip (panah ke 781)**:
> **REJECTED** — vendors that were disqualified. Keep this card visible for audit context; rejected vendors stay searchable for record-keeping.

### Step 16 — Refresh Data Button
**Layar**: Hover di tombol "Refresh Data"
**Tooltip (panah ke tombol)**:
> Click **Refresh Data** any time to pull the latest queue counts. Useful after a colleague qualifies a vendor or a vendor uploads new documents.

---

## 🎬 SCENE D — SEARCH & FILTER QUEUE

### Step 17 — Locate Search Bar
**Layar**: Hover di search input
**Tooltip (panah ke input)**:
> Use the **search bar** to find a specific vendor by name, contact person, or email.

### Step 18 — Type Search Query
**Layar**: ketik "PT. ARIE" di search
**Tooltip (panah ke hasil di tabel)**:
> Type any keyword — the queue filters instantly. Real vendors from the DLH registry appear with their authentic company name (no `SELV-` prefix).

### Step 19 — Click Filter Button
**Layar**: Hover di tombol "Filter"
**Tooltip (panah ke tombol)**:
> Click **Filter** to narrow the queue by status, document state, or qualification result.

### Step 20 — Open Filter Panel
**Layar**: Filter panel terbuka dengan dropdown
**Tooltip**:
> Combine filters: for example, **Status = Pending** + **Document State = Incomplete** to focus only on vendors that still need document review.

---

## 🎬 SCENE E — VENDOR TABLE COLUMNS EXPLAINED

### Step 21 — Vendor Column
**Layar**: Hover di header "Vendor"
**Tooltip (panah ke kolom Vendor)**:
> The **Vendor** column shows the company name. Real DLH vendors appear with their actual PT/CV name; synthetic supplement vendors use the format `PT Vendor Logistik NNNN`.

### Step 22 — Contact Column
**Layar**: Hover di kolom Contact
**Tooltip**:
> **Contact** shows the contact person registered by the vendor — important when you need to reach out about a document issue.

### Step 23 — Capability Column
**Layar**: Hover di kolom Capability
**Tooltip**:
> **Capability** describes the vendor's vehicle type and service type. Service types such as *Municipal waste hauling* indicate a waste-management vendor that triggers the DLH compliance requirement.

### Step 24 — Commercial Column
**Layar**: Hover di kolom Commercial
**Tooltip**:
> **Commercial** shows the vendor's offered price range. The system later compares this against the market median to compute a competitive cost score.

### Step 25 — Required Docs Column
**Layar**: Hover di kolom Required Docs (misal "1/4")
**Tooltip**:
> **Required Docs** shows verified vs total required documents (e.g. `1/4`). All four base documents (NIB, NPWP, Company Profile, Logistics Capability) must be verified before *Qualify* becomes available.

### Step 26 — Document State Column
**Layar**: Hover di kolom Document State (badge "Pending")
**Tooltip**:
> **Document State** rolls up the overall document status: *Pending* (waiting for review), *Verified* (all OK), *Rejected* (one or more documents need fixing).

### Step 27 — Qualification Column
**Layar**: Hover di kolom Qualification (badge "Qualified With Note")
**Tooltip**:
> **Qualification** shows the outcome: *Qualified*, *Qualified With Note*, *Not Qualified*. Only the first two can proceed to Stage 2 (Ranking).

### Step 28 — Created At Column
**Layar**: Hover di kolom Created At
**Tooltip**:
> **Created At** shows when the vendor first submitted their profile. Use this to spot vendors that have been waiting too long.

### Step 29 — Actions Column
**Layar**: Hover di tombol "View Detail"
**Tooltip (panah ke tombol)**:
> Click **View Detail** to open the full vendor profile with documents, AHP score, and decision controls.

---

## 🎬 SCENE F — OPEN VENDOR DETAIL

### Step 30 — Click a Vendor Row
**Layar**: Hover di salah satu vendor (misal "PT. ARIE KARYA UTAMA")
**Tooltip**:
> Click on a vendor row — or its **View Detail** button — to open the full review page.

### Step 31 — Land on Vendor Detail
**Layar**: `/procurement/vendors/{id}` — vendor detail page
**Tooltip (header)**:
> Welcome to the **Vendor Detail** page. Everything you need to decide is on this one screen: status badges, AHP qualification score, profile, documents, and the decision bar.

### Step 32 — Status Badges
**Layar**: Hover di 3 badge di bawah judul (status, qualification, selection)
**Tooltip (panah ke badges)**:
> Three badges show vendor state at a glance:
> • **Status** — Pending / Approved / On Hold / Rejected / Revision Requested
> • **Qualification** — Qualified / Qualified with Note / Not Qualified
> • **Selection** — Preferred / Caution / Not Recommended (only set after Stage 2)

### Step 33 — Revision Counter (jika ada)
**Layar**: Hover di chip "Revision 1/3"
**Tooltip**:
> If the vendor has been sent back before, the **Revision N/3** chip shows how many revision rounds were used. The system caps this at 3 to prevent infinite loops.

### Step 34 — Ready / Waiting Indicator
**Layar**: Hover di chip "Ready to qualify" atau "Waiting for complete package"
**Tooltip**:
> This indicator tells you whether the vendor passes the gating rule. *Ready to qualify* means profile complete AND all required documents verified.

---

## 🎬 SCENE G — AHP QUALIFICATION SCORE CARD

### Step 35 — AHP Score Overview
**Layar**: Hover di card "AHP Qualification Score"
**Tooltip (panah ke total 87)**:
> The **AHP Qualification Score** (0–100) is your decision support. It is a transparent, rule-based score with three weighted dimensions — no machine learning here. The final call still belongs to you.

### Step 36 — Recommendation Pill
**Layar**: Hover di chip "Ready to qualify"
**Tooltip**:
> The recommendation pill summarizes the score:
> • **85+** Ready to qualify
> • **70–84** Qualify with note
> • **50–69** Needs improvement
> • **< 50** Significant gaps — send back or hold

### Step 37 — Document Completeness Bar
**Layar**: Hover di bar "Document completeness"
**Tooltip (panah ke 50/50)**:
> **Document completeness — 50% weight.** Score equals `(verified required docs / total required docs) × 50`. Required docs are adaptive: vendors handling waste must also provide an *Izin Angkut Sampah DLH*.

### Step 38 — Profile Completeness Bar
**Layar**: Hover di bar "Profile completeness"
**Tooltip (panah ke 30/30)**:
> **Profile completeness — 30% weight.** All essential fields (company info, tax number, service coverage, pricing, capability) must be filled.

### Step 39 — Compliance Check Bar
**Layar**: Hover di bar "Compliance check"
**Tooltip (panah ke 7/20)**:
> **Compliance check — 20% weight.** Built from sub-items: Tax number on file (5), NIB verified (5), and a domain check worth 10 points (DLH permit for waste vendors, or track record for general vendors).

### Step 40 — Expand Compliance Items
**Layar**: List compliance items terlihat (Tax ✓, NIB ✓, Track record ○)
**Tooltip**:
> Hover each item to see which compliance signals passed. A ✓ means the item earned its full points; ○ means it is still missing.

---

## 🎬 SCENE H — DOCUMENT REVIEW

### Step 41 — Documents Section
**Layar**: scroll ke section Documents
**Tooltip (header section)**:
> The **Documents** section lists every document type with its upload state. Documents are grouped into three tiers.

### Step 42 — Required Tier
**Layar**: Hover di section "Required"
**Tooltip**:
> **Required documents** are mandatory for every vendor:
> • Business License (NIB / OSS)
> • Tax ID (NPWP)
> • Company Profile
> • Logistics Capability

### Step 43 — Conditional Tier
**Layar**: Hover di section "Conditional"
**Tooltip**:
> **Conditional documents** become mandatory based on service type:
> • **Waste Hauling Permit (DLH)** — required for RWM / waste vendors per UU No. 18/2008
> • **Waste Management Certification** — required when handling B3 hazardous waste

### Step 44 — Optional Tier
**Layar**: Hover di section "Optional"
**Tooltip**:
> **Optional documents** strengthen the profile but are not mandatory: Project Reference, Certification, Supporting Document.

### Step 45 — Document Status Icon
**Layar**: Hover di icon status (pending/verified/rejected)
**Tooltip**:
> Each document has a status: **Pending** (uploaded, waiting review), **Verified** (approved by procurement), **Rejected** (vendor must re-upload).

### Step 46 — Click Verify Button
**Layar**: Hover di tombol "Verify" pada NPWP
**Tooltip (panah ke tombol)**:
> Click **Verify** to approve a document. The AHP score updates instantly because document completeness is one of its dimensions.

### Step 47 — Verified State
**Layar**: dokumen NPWP berubah jadi Verified, score update
**Tooltip**:
> The document badge becomes **Verified** and the AHP card refreshes. Watch the *Document completeness* bar grow.

### Step 48 — Click Reject Button
**Layar**: Hover di tombol "Reject" pada dokumen lain
**Tooltip (panah ke tombol)**:
> Click **Reject** when a document is unreadable, expired, or wrong. A reason field appears — be specific so the vendor knows exactly what to fix.

### Step 49 — Type Reject Reason
**Layar**: dialog reject reason terbuka
**Tooltip**:
> Type a concrete reason, e.g. *"Scan is blurry on the second page; please re-upload a clearer copy"*. This is what the vendor will see in their portal.

### Step 50 — Confirm Reject
**Layar**: Hover di tombol Submit di dialog reject
**Tooltip**:
> Submit. The document status flips to **Rejected** and the *resubmission_count* on that file increments by one.

---

## 🎬 SCENE I — DECISION BAR (4 OPSI)

### Step 51 — Decision Bar Overview
**Layar**: Section Decision Bar di bawah
**Tooltip (header)**:
> The **Decision Bar** has four actions. Pick one based on what you observed and what the AHP score recommends.

### Step 52 — Qualify Button
**Layar**: Hover di tombol "Qualify" (active)
**Tooltip (panah ke tombol)**:
> **Qualify** — the strongest pass. Available only when profile is complete AND all required documents are verified (gated by backend). The vendor proceeds to Stage 2 ranking.

### Step 53 — Qualify with Note Button
**Layar**: Hover di tombol "Qualify with Note"
**Tooltip (panah ke tombol)**:
> **Qualify with Note** — a conditional pass. Use this when documents are uploaded but not all are verified, or when there is a minor concern worth flagging. A reason field is required.

### Step 54 — Send Back Button
**Layar**: Hover di tombol "Send Back"
**Tooltip (panah ke tombol)**:
> **Send Back** — request a revision. Rejected documents reset to Pending; verified ones stay verified, so the vendor only re-uploads what failed. The system caps this at **3 rounds** to prevent endless revision loops.

### Step 55 — Disqualify Button
**Layar**: Hover di tombol "Disqualify"
**Tooltip (panah ke tombol)**:
> **Disqualify** — final reject. The vendor is removed from the candidate pool and cannot proceed to ranking. Any existing selection state is cleared automatically.

---

## 🎬 SCENE J — QUALIFY FLOW

### Step 56 — Click Qualify
**Layar**: Hover di Qualify
**Tooltip**:
> Click **Qualify**.

### Step 57 — Confirmation Dialog (Qualify)
**Layar**: dialog konfirmasi muncul
**Tooltip**:
> Confirm the action. No reason is required for a clean Qualify, but you may add a note for audit trail.

### Step 58 — Status Updated
**Layar**: badge berubah jadi Approved + Qualified
**Tooltip**:
> Status updates: **Approved** + **Qualified**. The vendor now appears on the Ranking & Recommendation page.

---

## 🎬 SCENE K — QUALIFY WITH NOTE FLOW

### Step 59 — Click Qualify with Note
**Layar**: Hover di tombol
**Tooltip**:
> Use **Qualify with Note** for borderline cases — profile complete and documents uploaded, but verification is not 100% finished and procurement wants to flag it.

### Step 60 — Reason Required
**Layar**: dialog terbuka, field "Qualification note" muncul
**Tooltip**:
> A note is mandatory here. Example: *"Monitor first-month operations; vendor is new to RWM service line."* This note travels with the vendor's audit trail.

### Step 61 — Submit
**Layar**: Hover di tombol Submit
**Tooltip**:
> Submit. Qualification becomes **Qualified with Note**; the badge color (amber) signals to other staff that there is a caveat.

---

## 🎬 SCENE L — SEND BACK FLOW

### Step 62 — Click Send Back
**Layar**: Hover di tombol Send Back
**Tooltip**:
> Click **Send Back** when the vendor must fix something before you can qualify them.

### Step 63 — Reason for Send Back
**Layar**: dialog Send Back terbuka
**Tooltip**:
> Type a specific reason — this is the message the vendor will see in their portal. Concrete > vague.

### Step 64 — Submit Send Back
**Layar**: Hover di tombol Submit
**Tooltip**:
> Submit. Status becomes **Revision Requested**, a *Revision 1/3* chip appears, and only the rejected documents reset to Pending. Already-verified documents stay verified — your effort is preserved.

### Step 65 — Max Revisions Reached (edge case)
**Layar**: vendor dengan revision_count = 3
**Tooltip**:
> When the counter hits **3/3**, the Send Back button refuses to proceed. The only remaining decisions are **Qualify** or **Disqualify** — preventing endless review loops.

---

## 🎬 SCENE M — DISQUALIFY FLOW

### Step 66 — Click Disqualify
**Layar**: Hover di tombol Disqualify
**Tooltip**:
> Use **Disqualify** when the vendor truly cannot meet the standard — for example, a vendor handling waste who refuses to upload the mandatory DLH permit.

### Step 67 — Reason Required
**Layar**: dialog terbuka
**Tooltip**:
> A reason is mandatory. The vendor will see this; be respectful and specific.

### Step 68 — Confirm
**Layar**: Hover di Submit
**Tooltip**:
> Confirm. Status becomes **Rejected**. The system automatically clears any selection state and removes the vendor from the active pool.

---

## 🎬 SCENE N — POST-DECISION RECAP

### Step 69 — Back to Queue
**Layar**: Click "Back to List" / breadcrumb
**Tooltip**:
> Click **Back to List** to return to the queue and continue with the next vendor. Stat cards at the top will reflect your last decision.

### Step 70 — Refresh & Verify Counts
**Layar**: hover di Refresh Data
**Tooltip**:
> Click **Refresh Data** to confirm the counts moved as expected: Pending dropped, Qualified Pool grew, etc.

### Step 71 — Open Ranking & Recommendation (handoff)
**Layar**: hover di sidebar Ranking & Recommendation
**Tooltip**:
> When you finish qualifying vendors, click **Ranking & Recommendation** in the sidebar. That is Stage 2 — you will choose the actual operational vendors from the qualified pool.

---

## 🎬 OUTRO

### Step 72 — Closing Slide
**Layar**: Cover screen lagi
**Tooltip (besar di tengah)**:
> **You finished the Vendor Review tutorial.**
> You can now:
> • Search and filter the vendor queue
> • Read the AHP Qualification Score
> • Verify or reject individual documents
> • Use the four decision actions: Qualify, Qualify with Note, Send Back, Disqualify
> • Track revision rounds and prevent loops
>
> Next up: **Ranking & Recommendation** — Stage 2 of the procurement flow.

---

## 📋 RECORDING CHECKLIST

Saat record di Supademo, pastikan:

- [ ] Login dengan account procurement_staff (gunakan staging data)
- [ ] Pastikan ada **minimal 1 vendor di tiap state** (pending, on_hold, qualified, qualified_with_note, revision_requested, rejected) supaya cuplikan visual lengkap
- [ ] Siapkan **1 vendor RWM** untuk demo Izin DLH conditional document
- [ ] Test demo dengan vendor **PT. ARIE KARYA UTAMA** dulu (real DLH, paling impressive untuk dosen)
- [ ] Hide / blur PII (email asli) bila perlu sebelum upload Supademo
- [ ] Audio narasi: kombinasi tooltip Inggris + voice-over Indonesia bila perlu

---

## 🎤 NARASI TEMPLATE (kalau pakai voice-over)

**Intro**:
> *"Halo. Di tutorial ini saya akan menunjukkan bagaimana procurement staff melakukan Vendor Review — tahap pertama dari proses pemilihan vendor. Kita akan lihat dari login sampai memutuskan apakah vendor lolos kualifikasi."*

**Saat membuka detail vendor**:
> *"Di halaman ini ada AHP Qualification Score — sebuah skor objektif yang dihitung otomatis dari kelengkapan dokumen, profil, dan compliance. Procurement tetap pengambil keputusan; sistem hanya menyajikan data."*

**Saat klik Qualify**:
> *"Tombol Qualify hanya aktif kalau semua syarat terpenuhi. Ini gating di backend — mencegah keputusan tanpa data lengkap."*

**Saat Send Back**:
> *"Kalau vendor masih ada kekurangan, gunakan Send Back. Sistem akan memberi vendor kesempatan revisi, dengan batas maksimum tiga kali agar tidak loop tanpa akhir."*

**Outro**:
> *"Setelah Vendor Review selesai, vendor yang lolos akan muncul di halaman Ranking & Recommendation — itu adalah tutorial berikutnya."*

---

**Estimasi total durasi video**: 6–8 menit (≈ 5-7 detik per step, beberapa step bisa diskip kalau redundan).

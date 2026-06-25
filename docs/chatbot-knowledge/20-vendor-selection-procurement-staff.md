# Vendor Selection And Procurement Staff

Keywords: vendor selection, procurement staff, qualified candidates, preferred vendors, selection score, onboarding risk, recommendation, shortlist, procurement dashboard, vendor review queue, procurement evaluation, decision support.

Dokumen ini memperjelas alur vendor selection dan procurement staff berdasarkan UI saat ini. Gunakan saat user bertanya tentang procurement dashboard, vendor review, evaluation, ranking, recommendation, shortlist, atau apakah sistem memilih vendor otomatis.

## Procurement Staff Workspace

Procurement staff workspace berfokus pada decision support untuk vendor logistics.

Main pages:

- Dashboard: pusat prioritas harian procurement.
- Vendor Review: review vendor profile, dokumen, status approval, dan blocker.
- Vendor Detail: review satu vendor sebelum approval/reject/send back.
- Evaluation: evaluasi KPI vendor yang sudah ready.
- Evaluation Criteria: preview bobot AHP dan kriteria.
- Ranking: perbandingan skor KPI dan kategori.
- Recommendations: vendor selection support untuk shortlist.
- Analytics/History/Profile: ringkasan analitik, riwayat, dan identitas akun.

Important: Procurement staff tidak otomatis menggantikan reviewer manusia. Sistem memberi rekomendasi dan ranking, tetapi keputusan final tetap oleh reviewer/procurement.

## Daily Procurement Flow

Recommended order:

1. Open Procurement Dashboard.
2. Check blockers: pending vendors, documents not verified, evaluation due, ready for evaluation.
3. If profile/documents are incomplete, open Vendor Review.
4. If vendor is ready for evaluation, open Evaluation.
5. If evaluation and selection data exist, use Ranking & Recommendation as decision support.
6. Open Vendor Detail before publishing an approval or shortlist decision.

Suggested answer for "Apa yang harus procurement lakukan pertama?":

> Mulai dari dashboard untuk melihat blocker. Jika profil atau dokumen belum lengkap/valid, buka Vendor Review. Jika vendor sudah approved dan ready_for_evaluation, lanjut ke Evaluation. Jika evaluasi sudah ada, gunakan Ranking & Recommendation sebagai decision support, bukan keputusan otomatis.

## Vendor Review Queue

Vendor Review queue is used before selection and evaluation.

It shows:

- total vendors
- pending vendors
- on hold/send back vendors
- docs verified
- approved vendors
- rejected vendors
- search by vendor, contact, or email
- qualification status filter
- document state filter
- vendor table with capability, commercial offer, required docs, document state, qualification, created date, and action

Typical blockers before approval:

- company/profile data incomplete
- service/fleet data incomplete
- commercial data incomplete
- required document missing
- required document pending verification
- required document rejected

Approval is not the same as evaluation. Approval makes a vendor eligible for the next stages; evaluation scores ongoing or monthly performance after readiness is complete.

## Procurement Vendor Detail

Vendor Detail is the focused review page.

It shows:

- vendor status badges
- qualification status
- selection status
- readiness for approval
- profile/document review panel
- document verify/reject/request resubmission actions
- decision bar for approve, send back/on hold, or reject

Approve is available only after profile, required uploads, and verification are complete.

Safe answer for "Kenapa Approve disabled?":

> Approve disabled bukan berarti error. Biasanya vendor belum memenuhi approval readiness: profile belum lengkap, required uploads belum ada, dokumen belum verified/approved, atau ada dokumen rejected/missing.

## Vendor Evaluation

Evaluation page is for KPI scoring of vendors that are ready.

Vendor can be evaluated only when `ready_for_evaluation` is true.

Readiness usually means:

- profile/fleet setup complete
- required logistics documents uploaded
- documents verified/approved
- vendor approval status supports evaluation

Evaluation page supports:

- search logistics vendor
- filter readiness all/ready/incomplete
- open evaluation drawer
- choose evaluation period
- choose documentation basis
- mark incident flag if needed
- score KPI criteria
- submit monthly evaluation
- see previous monthly result

Scoring interpretation:

- 85-100: Strong.
- 70-84: Acceptable, monitor.
- 0-69: Follow-up needed.

If evaluation is disabled, do not say the model is broken. Explain readiness blockers first.

## Vendor Selection And Recommendations

Recommendations page supports vendor selection/shortlist decisions.

It compares qualified candidates using:

- approval status
- evaluation score
- selection score
- onboarding risk
- recommendation output
- service coverage
- capability
- commercial offer

Displayed summary:

- Qualified Candidates
- Preferred Vendors
- Need Caution
- Top Candidate

Recommendation labels:

- Preferred vendor
- Consider with caution
- Not recommended

Important: Recommendation is decision support. It does not automatically choose a vendor, approve a vendor, or create a contract.

Safe answer for "Apakah sistem memilih vendor otomatis?":

> Tidak. Sistem memberi ranking dan recommendation sebagai decision support. Procurement tetap harus membandingkan approval status, evaluation score, onboarding risk, capability, commercial offer, dan catatan reviewer sebelum shortlist atau keputusan resmi.

## Ranking Versus Recommendation

Ranking page focuses on KPI comparison and performance category.

Recommendation page focuses on selection support and shortlist signals.

Simple distinction:

- Ranking: "Siapa performanya paling baik berdasarkan skor/evaluasi?"
- Recommendation: "Siapa yang layak dipertimbangkan untuk selection/shortlist berdasarkan beberapa sinyal?"

Both are support tools. Neither should be explained as automatic final decision.

## Prototype And Production Caveat

Procurement module is still **In development**.

Safe language:

- "Codebase punya struktur evaluasi, ranking, recommendation support, dan field ML/support."
- "Sebagian UI masih prototype atau decision-support."
- "Reviewer procurement tetap final decision maker."

Avoid saying:

- AHP/ML pipeline is fully production-final.
- Recommendation automatically selects a vendor.
- Vendor approval equals vendor evaluation.
- Procurement can see live facts that are not visible in UI/page snapshot.

## Procurement Staff Page Snapshot Guidance

When page snapshot is available, prioritize these fields:

- `readinessBlockers`
- `readyForEvaluation`
- `evaluationDue`
- `qualifiedCandidates`
- `preferredVendors`
- `needCaution`
- `topCandidate`
- `activeVendor`
- `evaluationDrawer`
- `filters`

If snapshot says there are no qualified vendors, answer that vendor approval and evaluation must be completed before recommendation can be useful.

If snapshot says evaluation drawer is open and active vendor is not ready, answer with readiness blockers before describing KPI scoring.

If snapshot shows filters, mention that hidden rows may be due to search/status/document/readiness filters.

# F4 A.6 Section Draft

Catatan ini disiapkan untuk membantu penulisan `A.6 Vendor Module Implementation`.

Fokus utama A.6:

- vendor qualification profile,
- vendor capability and company-information setup,
- document upload and verification state,
- reviewer-side document approval or rejection,
- profile approval decision and audit trail,
- dan vendor journey status after review.

## Suggested Section Title

`A.6 Vendor Module Implementation`

## Suggested Figure

`Figure A.6 Vendor Qualification and Verification Flow`

## Draft Section Content

The Vendor Module is implemented as the qualification and verification workspace used to onboard external vendors into the system. In the final implementation, this module allows vendor users to submit structured company data, logistics capability information, commercial information, and supporting qualification documents through a dedicated vendor portal. At the same time, administrator or procurement reviewers can inspect the submitted profile, verify documents, and issue approval decisions before the vendor is allowed to proceed into the next qualification stage.

This implementation is designed as a controlled review workflow rather than a simple one-time registration form. Vendors first complete their qualification profile, then upload required documents such as legal and operational evidence files, while the backend stores verification status for each document. Reviewers can then approve, reject, or hold the submission based on completeness and document validity. The final review outcome is reflected back into the vendor journey state, profile status, review history, and qualification readiness indicators shown in the vendor workspace. Therefore, the Vendor Module functions as both a vendor-facing onboarding system and a reviewer-facing verification module that supports structured qualification control.

## Vendor Module Flow

1. `Vendor opens the qualification setup page`  
   After authentication, the vendor enters the vendor workspace and opens the qualification setup page to start filling the company profile.

2. `Vendor completes the qualification profile`  
   The vendor fills in company identity, contact information, business type, coverage area, pricing model, fleet capability, and other qualification-related attributes required for review.

3. `Vendor uploads qualification documents`  
   After the profile is saved, the vendor uploads required and supporting documents through the vendor document page. Each uploaded file is stored with a verification status for future review.

4. `Reviewer opens the vendor detail page`  
   An administrator or procurement reviewer opens the dedicated vendor review page to inspect the submitted profile, qualification readiness, and uploaded documents.

5. `Reviewer verifies or rejects individual documents`  
   The reviewer can approve or reject each uploaded document and request resubmission when the uploaded evidence is incomplete or invalid.

6. `Reviewer issues the final vendor decision`  
   After reviewing the complete package, the reviewer can approve, reject, or hold the vendor profile using the decision controls provided in the review interface.

7. `Vendor tracks verification results and journey status`  
   The resulting review status, latest note, audit trail, and current qualification step are shown back to the vendor through the qualification pages.

## Implementation Evidence

| Evidence | File / Component | Purpose |
|---|---|---|
| Vendor profile page | `frontend/src/pages/vendor/VendorProfile.jsx` | Supports qualification profile completion, capability data entry, and combined save flow |
| Vendor documents page | `frontend/src/pages/vendor/VendorDocuments.jsx` | Supports document upload, verification status tracking, and vendor-side audit visibility |
| Vendor review detail page | `frontend/src/pages/admin/account/VendorAccountDetail.jsx` | Supports reviewer-side inspection, document verification, and final vendor decision |
| Vendor API router | `backend/app/api/vendors.py` | Exposes protected endpoints for vendor profile, document upload, document verification, and review decisions |
| Vendor service layer | `backend/app/services/vendor_service.py` | Implements profile creation, update, qualification-state changes, document verification, and review-history logic |
| Vendor API client | `frontend/src/lib/vendorsApi.js` | Connects vendor and reviewer interfaces to the vendor backend endpoints |
| Vendor document definitions | `frontend/src/lib/vendorDocuments.js` | Defines the required document categories and requirement labels shown in the vendor portal |

## Suggested Screenshot Placement

Gunakan `3-4` screenshot di `A.6`.

Recommended screenshots:

1. `Vendor qualification profile page`
   Caption suggestion:
   `Figure A.6.1 Vendor qualification setup page used to submit company profile and capability data`

2. `Vendor documents page`
   Caption suggestion:
   `Figure A.6.2 Vendor document page used to upload qualification files and track verification status`

3. `Vendor review detail page`
   Caption suggestion:
   `Figure A.6.3 Reviewer-side vendor detail page used to inspect and verify submitted qualification data`

4. `Vendor review decision or audit trail state`
   Caption suggestion:
   `Figure A.6.4 Vendor verification result and audit trail shown after review actions`

## Bridge to A.7

Kalimat transisi yang aman:

> The qualification data and verification results stored by the Vendor Module are then persisted and related to the wider system data structure. This persistence and relational storage design are described further in Section A.7.

## Scope Reminder

Hal yang sebaiknya tidak terlalu dalam di A.6:

- route optimization or driver execution logic,
- procurement analytics that still rely on seeded or prototype data,
- detailed database schema explanation,
- system-wide module integration narrative.

Semua itu dibahas di section lain.

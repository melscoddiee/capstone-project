# Driver Onboarding And Review

Use this file when the user asks about driver onboarding, profile completion, required documents, upload rules, approval review, pending driver workspace, or why a driver account is blocked.

## Driver Pending Workspace

Driver accounts may use a pending workspace before they can enter the final driver dashboard.

Pending workspace pages:

- `/onboarding`
- `/waiting-approval`

What the driver does there:

- complete identity data
- complete structured address
- complete vehicle data
- upload required documents
- submit onboarding package for admin review

## Required Driver Profile Fields

Current required profile fields for drivers:

- `full_name`
- `username`
- `phone`
- `date_of_birth`
- `address_province`
- `address_city_regency`
- `address_district`
- `address_detail`
- `emergency_contact_name`
- `emergency_contact_phone`
- `vehicle_name`
- `plate`
- `vehicle_type`
- `fuel_type`
- `capacity_bag`
- `fuel_efficiency_kmpl`

Suggested answer:

> Driver onboarding tidak hanya minta nama dan nomor telepon. Sistem juga meminta alamat terstruktur, kontak darurat, serta detail kendaraan dan efisiensi bahan bakar.

## Required Driver Documents

Current required driver documents:

- KTP
- SIM
- STNK
- vehicle photo
- profile photo

Each document is tracked in the profile state and onboarding progress.

## Upload Rules

Current upload constraints:

- max file size: 2 MB per file
- image accept: `.jpg`, `.jpeg`, `.png`, `.webp`
- document accept: `.jpg`, `.jpeg`, `.png`, `.pdf`

If a file is invalid:

- the UI shows validation feedback
- unsupported extensions are rejected
- oversized files are rejected

Suggested answer:

> Jika upload gagal, cek format file dan ukuran. Batas saat ini 2 MB per file. Dokumen driver menerima gambar atau PDF tertentu, sedangkan foto menerima format image yang didukung.

## Address And Vehicle Structure

Driver onboarding uses structured Bali-focused address input:

- province
- city/regency
- district
- detailed street/address text

The UI also provides driver vehicle and fuel configuration:

- vehicle types:
  - Compactor Truck
  - Dump Truck
  - Pickup
  - Box Truck
  - Motorbike
  - Van
- fuel types:
  - Diesel
  - Gasoline
  - Electric
  - Hybrid

Capacity and fuel-efficiency options depend on vehicle type and fuel type.

## Plate Number Rules

- Plate numbers are normalized to uppercase.
- Extra symbols are stripped.
- Plate format is validated using a relaxed Indonesian-style pattern.
- Example guidance in the UI: `DK 8123 AB`

## Pending Progress Logic

The pending system tracks:

- total required profile fields
- total required documents
- how many are complete
- whether profile is complete
- whether documents are complete
- whether the driver is blocked by site scope

This means the chatbot should be able to explain progress in terms of missing fields or missing documents, not only "belum approve".

## Editing Rules

Driver profile editability depends on status:

- `draft`: editable
- `submitted`: locked for review in pending workspace
- `send_back`: editable again for revision
- `rejected`: editable again so the user can fix data
- `approved`: user is redirected to final approved route

Suggested answer:

> Kalau status sudah `submitted`, profile pending biasanya dikunci untuk review. Kalau status `send_back` atau `rejected`, user bisa edit lagi lalu submit ulang.

## Waiting Approval Behavior

When the driver has already submitted:

- the waiting-approval flow shows a verification notice
- the app can poll for updated user status
- once approved, the user is redirected to the approved route automatically

This is not a manual refresh-only workflow.

## Scope Blocking

Drivers can be blocked even when the profile data is otherwise valid.

Reason:

- driver route workflow currently follows EcoBali pilot scope rules
- a driver outside the active site scope may see blocked messaging instead of route access

Suggested answer:

> Jika akun driver diblok walau profil sudah hampir lengkap, cek juga site assignment. Route workflow saat ini masih dibatasi oleh scope EcoBali pilot.

## Admin Review Actions

Admin review actions relevant to driver approval:

- Approve
- Send Back
- Hold
- Reject

Important behavior:

- `send_back`, `hold`, and `reject` require a reason or review note
- the review workspace includes personal info, vehicle info, documents, review summary, notification, and timeline context

Chatbot guidance:

- Do not say admin only has approve/reject.
- Mention `send_back` and `on_hold` as real review outcomes.

## Driver Profile Data In Backend

The backend driver profile schema includes:

- structured address fields
- emergency contact fields
- vehicle fields
- document/photo URLs

This means the onboarding flow is not cosmetic; it maps to real backend profile structure.

## Chatbot Answering Rules For Driver Onboarding

- Explain concrete required documents when the user asks what is missing.
- Mention `submitted` lock behavior if the user cannot edit.
- Mention `send_back` and `rejected` as revision states.
- Mention file size and supported format rules for upload issues.
- Do not claim live GPS or route execution is available before approval.

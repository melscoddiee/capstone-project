# F4 A.6 Code Snippets

Catatan ini disiapkan untuk membantu penulisan `A.6 Vendor Module Implementation`.

Prinsip pemakaian:

- Gunakan snippet ini di **body laporan utama**.
- Jangan tempel full file source code ke laporan utama.
- Semua snippet di bawah diambil dari **kode asli project** dan dipotong hanya pada bagian yang relevan untuk menjelaskan vendor module.
- Setelah setiap snippet, tambahkan `Purpose`, `Input`, `Process`, dan `Output` di laporan.

## Code Snippet A.6.1 Protected Vendor Profile and Document Endpoints

Source:

- `backend/app/api/vendors.py`

Suggested title in report:

- `Code Snippet A.6.1 Protected Vendor Profile and Document Endpoints`

```python
def vendor_only(user=Depends(get_current_user)):
    if not has_effective_role(user, "vendor"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user

def reviewer_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "procurement_staff"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user

@router.get("/me", response_model=VendorProfileResponse)
def get_my_vendor_profile_route(
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return get_vendor_profile_by_user_id(db, current_user["id"])

@router.patch("/me", response_model=VendorProfileResponse)
def update_my_vendor_profile_route(
    payload: VendorProfileUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    serialized_payload = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return update_vendor_profile(db, current_user, VendorProfileUpdate(**serialized_payload))

@router.post(
    "/{vendor_id}/documents",
    response_model=VendorDocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_vendor_document_route(
    vendor_id: str,
    payload: VendorDocumentCreate,
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return upload_vendor_document(db, vendor_id, current_user, payload)
```

Code Explanation:

- Purpose:
  This code exposes the protected backend endpoints used by the vendor qualification workspace.
- Input:
  Authenticated vendor requests together with qualification profile data and document-upload metadata.
- Process:
  The backend validates the vendor role, loads the current qualification profile, updates the submitted qualification data, and stores uploaded document records for the vendor account.
- Output:
  Structured vendor profile and document data is returned so the vendor workspace can display the latest qualification state.

Why this snippet is enough:

- Menunjukkan vendor-side protected flow.
- Menunjukkan hubungan profile update dan document upload dalam satu modul.
- Menjadi pintu masuk paling jelas untuk A.6.

## Code Snippet A.6.2 Vendor Profile Update Logic

Source:

- `backend/app/services/vendor_service.py`

Suggested title in report:

- `Code Snippet A.6.2 Vendor Profile Update Logic`

```python
def update_vendor_profile(db: Session, current_user: dict, data: VendorProfileUpdate) -> dict:
    vendor = _get_or_create_vendor_for_user(db, current_user)

    vendor.name = data.company_name.strip()
    vendor.company_name = data.company_name.strip()
    vendor.contact_person = data.contact_person.strip()
    vendor.email = data.email.lower()
    vendor.phone = data.phone.strip()
    vendor.address = data.address.strip()
    vendor.business_type = data.business_type.strip()
    vendor.tax_number = data.tax_number.strip()
    vendor.service_coverage = data.service_coverage.strip()
    vendor.price_range_min = data.price_range_min
    vendor.price_range_max = data.price_range_max
    vendor.pricing_model = data.pricing_model.strip()
    vendor.payment_term = data.payment_term.strip()

    if vendor.status != "approved":
        vendor.status = "pending"
        vendor.is_active = False

    if data.vehicle_type or data.service_type or data.capacity_unit:
        capability = vendor.capability or VendorCapability(vendor_id=vendor.id)
        db.add(capability)
        capability.vehicle_type = _clean_optional_text(data.vehicle_type) or "General"
        capability.service_type = _clean_optional_text(data.service_type) or "General"
        capability.capacity_unit = _clean_optional_text(data.capacity_unit)
        capability.fleet_count = data.fleet_count

    db.commit()
    vendor = _get_vendor_by_id(db, str(vendor.id))

    if vendor.user_id:
        _sync_profile_status(vendor.user_id, vendor.status)

    return _serialize_vendor(vendor)
```

Code Explanation:

- Purpose:
  This code stores the main qualification profile submitted by the vendor.
- Input:
  Vendor identity together with company, contact, capability, and pricing-related form data.
- Process:
  The backend creates or loads the vendor record, updates the company profile fields, stores capability information, resets the qualification state to pending when necessary, and synchronizes the profile status with the related user account.
- Output:
  An updated serialized vendor profile is returned and becomes the current qualification record for future review.

Why this snippet is enough:

- Menunjukkan bahwa vendor module menyimpan profile bisnis dan capability, bukan sekadar nama vendor.
- Menunjukkan perubahan status qualification saat profile berubah.
- Sangat cocok untuk menjelaskan inti vendor setup page.

## Code Snippet A.6.3 Vendor Document Upload and Verification Logic

Source:

- `backend/app/services/vendor_service.py`

Suggested title in report:

- `Code Snippet A.6.3 Vendor Document Upload and Verification Logic`

```python
def upload_vendor_document(
    db: Session,
    vendor_id: str,
    current_user: dict,
    payload: VendorDocumentCreate,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    document_type = _normalize_document_type(payload.document_type)
    existing_document = next(
        (document for document in vendor.documents if document.document_type == document_type),
        None,
    )

    if existing_document:
        existing_document.file_url = payload.file_url
        existing_document.status = "pending"
        existing_document.evidence_status = "uploaded"
        existing_document.reject_reason = None
        existing_document.reviewed_by = None
        existing_document.reviewed_at = None
        existing_document.resubmission_count = int(existing_document.resubmission_count or 0) + 1
        document = existing_document
    else:
        document = VendorDocument(
            vendor_id=vendor.id,
            document_type=document_type,
            file_url=payload.file_url,
            status="pending",
            evidence_status="uploaded",
        )
        db.add(document)

    db.commit()
    db.refresh(document)
    return _serialize_document(document)

def approve_vendor_document(db: Session, vendor_id: str, document_id: str, reviewer_user_id: str) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    document = _get_vendor_document_by_id(vendor, document_id)

    document.status = "verified"
    document.evidence_status = "accepted"
    document.reviewed_by = reviewer_user_id
    document.reviewed_at = datetime.utcnow()

    db.commit()
    db.refresh(document)
    return _serialize_document(document)
```

Code Explanation:

- Purpose:
  This code manages the lifecycle of vendor qualification documents from upload to reviewer verification.
- Input:
  Vendor identifier, document type, uploaded file URL, and reviewer identity for document approval.
- Process:
  The backend stores new documents or replaces existing submissions, resets verification state when a file is resubmitted, and marks the document as verified when the reviewer accepts it.
- Output:
  A document record with the latest verification status is returned for use in both the vendor and reviewer interfaces.

Why this snippet is enough:

- Menunjukkan resubmission logic dan verification state.
- Menunjukkan bahwa setiap dokumen punya lifecycle sendiri.
- Sangat mewakili inti document module.

## Code Snippet A.6.4 Vendor Review Decision Logic

Source:

- `backend/app/services/vendor_service.py`

Suggested title in report:

- `Code Snippet A.6.4 Vendor Review Decision Logic`

```python
def review_vendor_profile(
    db: Session,
    vendor_id: str,
    payload: VendorProfileDecisionRequest,
    reviewer_user_id: str,
) -> dict:
    vendor = _get_vendor_by_id(db, vendor_id)
    reason = (payload.reason or "").strip() or None

    if payload.action == "accept":
        validation_state = get_vendor_validation_state(vendor)
        if not validation_state["is_vendor_valid"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Vendor is not valid for approval. " + " ".join(validation_state["validation_issues"]),
            )
        vendor.status = "approved"
        vendor.is_active = True
        vendor.qualification_status = validation_state["qualification_status"]
        vendor.review_note = "Vendor approved from unified review flow."
    elif payload.action == "hold":
        vendor.status = "on_hold"
        vendor.is_active = False
        vendor.qualification_status = "qualified_with_note"
        vendor.review_note = reason
    else:
        vendor.status = "rejected"
        vendor.is_active = False
        vendor.qualification_status = "not_qualified"
        vendor.operational_status = "inactive"
        vendor.review_note = reason

    vendor.reviewed_by = reviewer_user_id
    vendor.reviewed_at = datetime.utcnow()
    db.commit()
    vendor = _get_vendor_by_id(db, vendor_id)

    if vendor.user_id:
        _sync_vendor_review_state(vendor.user_id, vendor.status, reviewer_user_id, reason)

    return _serialize_vendor(vendor)
```

Code Explanation:

- Purpose:
  This code implements the final qualification decision issued by the reviewer.
- Input:
  Vendor identifier, decision action, optional reason, and reviewer identity.
- Process:
  The backend validates approval readiness, then updates the vendor status into approved, on-hold, or rejected state while storing the review note, qualification status, and review metadata.
- Output:
  The final serialized vendor profile is returned together with the latest qualification decision state.

Why this snippet is enough:

- Menunjukkan final reviewer control di vendor module.
- Menunjukkan bahwa status vendor tidak hanya binary, tetapi bisa hold atau reject.
- Sangat kuat untuk menjelaskan reviewer-side workflow.

## Code Snippet A.6.5 Vendor Qualification Actions in the Frontend

Source:

- `frontend/src/pages/vendor/VendorProfile.jsx`
- `frontend/src/pages/vendor/VendorDocuments.jsx`
- `frontend/src/pages/admin/account/VendorAccountDetail.jsx`

Suggested title in report:

- `Code Snippet A.6.5 Vendor Qualification Actions in the Frontend`

```jsx
async function handleSave(event) {
  event.preventDefault()

  const payload = {
    company_name: form.company_name.trim(),
    contact_person: form.contact_person.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    address: form.address.trim(),
    business_type: form.business_type.trim(),
    tax_number: form.tax_number.trim(),
    service_coverage: form.service_coverage.trim(),
    pricing_model: form.pricing_model.trim(),
    payment_term: form.payment_term.trim(),
    vehicle_type: serializeMultiValue(form.vehicle_type),
    service_type: serializeMultiValue(form.service_type),
    capacity_unit: form.capacity_unit.trim() || null,
  }

  const updatedVendor = await updateMyVendorProfile(payload)
  const nextVendorId = updatedVendor?.id || vendor?.id

  for (const documentType of ALL_VENDOR_DOCUMENTS.filter((item) => selectedFiles[item])) {
    const file = selectedFiles[documentType]
    const fileUrl = await uploadVendorDocumentFile(file, nextVendorId, documentType)
    await uploadVendorDocumentRecord(nextVendorId, {
      document_type: documentType,
      file_url: fileUrl,
    })
  }
}

async function handleSaveAll() {
  const selectedDocumentTypes = ALL_VENDOR_DOCUMENTS.filter((documentType) => selectedFiles[documentType])

  for (const documentType of selectedDocumentTypes) {
    await uploadDocument(documentType, true)
  }
}

async function handleReviewVendor(payload) {
  if (!vendorId) return

  await reviewVendor(vendorId, payload)
  await loadVendor()
}
```

Code Explanation:

- Purpose:
  This code represents the main vendor-side and reviewer-side actions performed in the frontend interfaces.
- Input:
  Vendor qualification form data, selected document files, and reviewer decision payloads.
- Process:
  The vendor interface saves the qualification profile, uploads selected document files, stores document records, and refreshes the profile state. The reviewer interface submits the final qualification decision and reloads the review detail page.
- Output:
  The vendor and reviewer pages remain synchronized with the latest qualification profile, document status, and review decision.

Why this snippet is enough:

- Menunjukkan end-to-end frontend actions dari vendor dan reviewer.
- Menunjukkan upload file + save metadata + review decision dalam satu flow.
- Sangat cocok untuk menutup A.6 dengan bukti UI logic yang nyata.

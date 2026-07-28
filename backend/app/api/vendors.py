from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.auth import get_current_user
from app.core.rbac import has_assigned_role, has_effective_role
from app.dependencies.auth import get_db
from app.schemas.vendor_evaluation import (
    EvaluationCriteriaResponse,
    VendorEvaluationCreate,
    VendorPublicEvaluationResponse,
    VendorEvaluationRankingResponse,
    VendorEvaluationResponse,
)
from app.schemas.vendor import (
    VendorDocumentCreate,
    VendorDocumentReviewRequest,
    VendorDocumentResponse,
    VendorProfileCreate,
    VendorProfileDecisionRequest,
    VendorProfileDecisionResponse,
    VendorProfileListResponse,
    VendorProfileResponse,
    VendorSelectionDecisionRequest,
    VendorProfileUpdate,
)
from app.services.vendor_evaluation_service import (
    create_vendor_evaluation,
    get_vendor_public_evaluation_for_user,
    get_vendor_evaluation_rankings,
    list_evaluation_criteria,
)
from app.services.vendor_service import (
    approve_vendor_profile,
    approve_vendor_document,
    create_vendor_profile,
    decide_vendor_selection,
    get_vendor_profile_by_id,
    get_vendor_profile_by_user_id,
    get_vendor_dashboard_summary,
    list_vendor_documents,
    list_vendor_profiles,
    reject_vendor_profile,
    reject_vendor_document,
    request_vendor_document_revision,
    review_vendor_profile,
    update_vendor_profile,
    submit_vendor_for_review,
    upload_vendor_document,
)


router = APIRouter()

def vendor_only(user=Depends(get_current_user)):
    if not has_effective_role(user, "vendor"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user


def admin_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user


def procurement_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "procurement_staff", "super_admin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user


def admin_or_procurement(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "procurement_staff"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user


def reviewer_only(user=Depends(get_current_user)):
    if not has_assigned_role(user, "super_admin", "procurement_staff"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return user


@router.post("", response_model=VendorProfileResponse, status_code=status.HTTP_201_CREATED)
def create_vendor_profile_route(
    payload: VendorProfileCreate,
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return create_vendor_profile(db, current_user, payload)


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
    serialized_payload = payload.model_dump(exclude_unset=True) if hasattr(payload, "model_dump") else payload.dict(exclude_unset=True)
    return update_vendor_profile(db, current_user, VendorProfileUpdate(**serialized_payload))


@router.post("/me/submit-for-review", response_model=VendorProfileResponse)
def submit_vendor_for_review_route(
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return submit_vendor_for_review(db, current_user)


@router.get("/me/evaluation-result", response_model=VendorPublicEvaluationResponse)
def get_my_vendor_evaluation_result_route(
    db: Session = Depends(get_db),
    current_user=Depends(vendor_only),
):
    return get_vendor_public_evaluation_for_user(db, current_user["id"])


@router.get(
    "/evaluation-criteria",
    response_model=list[EvaluationCriteriaResponse],
)
def list_evaluation_criteria_route(
    db: Session = Depends(get_db),
    current_user=Depends(procurement_only),
):
    return list_evaluation_criteria(db)


@router.get(
    "/evaluations/ranking",
    response_model=list[VendorEvaluationRankingResponse],
)
def get_vendor_evaluation_ranking_route(
    db: Session = Depends(get_db),
    current_user=Depends(procurement_only),
):
    return get_vendor_evaluation_rankings(db)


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


@router.get(
    "/{vendor_id}/documents",
    response_model=list[VendorDocumentResponse],
)
def list_vendor_documents_route(
    vendor_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(admin_or_procurement),
):
    return list_vendor_documents(db, vendor_id)


@router.patch(
    "/{vendor_id}/documents/{document_id}/approve",
    response_model=VendorDocumentResponse,
)
def approve_vendor_document_route(
    vendor_id: str,
    document_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    return approve_vendor_document(db, vendor_id, document_id, current_user["id"])


@router.patch(
    "/{vendor_id}/documents/{document_id}/reject",
    response_model=VendorDocumentResponse,
)
def reject_vendor_document_route(
    vendor_id: str,
    document_id: str,
    payload: VendorDocumentReviewRequest,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    return reject_vendor_document(db, vendor_id, document_id, current_user["id"], payload.reason)


@router.patch(
    "/{vendor_id}/documents/{document_type}/request-revision",
    response_model=VendorProfileResponse,
)
def request_vendor_document_revision_route(
    vendor_id: str,
    document_type: str,
    payload: VendorDocumentReviewRequest,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    return request_vendor_document_revision(
        db,
        vendor_id,
        document_type,
        payload,
        current_user["id"],
    )


@router.post(
    "/{vendor_id}/evaluations",
    response_model=VendorEvaluationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_vendor_evaluation_route(
    vendor_id: str,
    payload: VendorEvaluationCreate,
    db: Session = Depends(get_db),
    current_user=Depends(procurement_only),
):
    serialized_payload = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return create_vendor_evaluation(db, vendor_id, current_user["id"], serialized_payload)


@router.get("", response_model=VendorProfileListResponse)
def list_vendor_profiles_route(
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, alias="q"),
    ready: bool | None = Query(default=None),
    qualified_only: bool = Query(default=False, alias="qualified_only"),
    selected_only: bool = Query(default=False, alias="selected_only"),
    review_queue: bool = Query(default=False, alias="review_queue"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user=Depends(admin_or_procurement),
):
    return list_vendor_profiles(
        db,
        status_filter,
        search,
        ready,
        page,
        page_size,
        qualified_only=qualified_only,
        selected_only=selected_only,
        review_queue=review_queue,
    )


@router.get("/dashboard-summary")
def get_vendor_dashboard_summary_route(
    db: Session = Depends(get_db),
    current_user=Depends(admin_or_procurement),
):
    return get_vendor_dashboard_summary(db)


@router.get("/{vendor_id}", response_model=VendorProfileResponse)
def get_vendor_profile_route(
    vendor_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(admin_or_procurement),
):
    return get_vendor_profile_by_id(db, vendor_id)


@router.patch("/{vendor_id}/approve", response_model=VendorProfileDecisionResponse)
def approve_vendor_route(
    vendor_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    return approve_vendor_profile(db, vendor_id, current_user["id"])


@router.patch("/{vendor_id}/reject", response_model=VendorProfileDecisionResponse)
def reject_vendor_route(
    vendor_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    return reject_vendor_profile(db, vendor_id, current_user["id"])


@router.patch("/{vendor_id}/decision", response_model=VendorProfileDecisionResponse)
def review_vendor_route(
    vendor_id: str,
    payload: VendorProfileDecisionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    serialized_payload = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return review_vendor_profile(
        db,
        vendor_id,
        VendorProfileDecisionRequest(**serialized_payload),
        current_user["id"],
    )


@router.patch("/{vendor_id}/selection", response_model=VendorProfileResponse)
def decide_vendor_selection_route(
    vendor_id: str,
    payload: VendorSelectionDecisionRequest,
    db: Session = Depends(get_db),
    current_user=Depends(reviewer_only),
):
    serialized_payload = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
    return decide_vendor_selection(
        db,
        vendor_id,
        VendorSelectionDecisionRequest(**serialized_payload),
        current_user["id"],
    )

from fastapi import APIRouter, Depends, HTTPException

from app.api.auth import get_current_user
from app.services.admin_service import list_accounts


router = APIRouter()


def procurement_only(user=Depends(get_current_user)):
    if user.get("role") not in {"procurement", "admin"}:
        raise HTTPException(status_code=403, detail="Forbidden")
    return user


@router.get("/vendors")
def get_vendor_accounts(user=Depends(procurement_only)):
    return {"data": list_accounts("vendor")}

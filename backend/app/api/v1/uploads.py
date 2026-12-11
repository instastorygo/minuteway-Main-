from fastapi import APIRouter, Depends, File, Query, UploadFile

from app.core.deps import CurrentUser
from app.core.errors import ValidationError
from app.services.storage import save_image

router = APIRouter(tags=["uploads"])

ALLOWED_FOLDERS = {"products", "logos", "banners", "proofs", "apps"}


@router.post("/uploads", status_code=201)
def upload(
    _user: CurrentUser,
    file: UploadFile = File(...),
    folder: str = Query(default="products"),
):
    if folder not in ALLOWED_FOLDERS:
        raise ValidationError(f"folder must be one of {sorted(ALLOWED_FOLDERS)}")
    path = save_image(file, folder)
    return {"path": path}

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.auth import get_current_user
from app.schemas.receipt import ReceiptExtractionResponse
from app.services.receipt_ocr import upload_and_extract_receipt


router = APIRouter(prefix="/receipts", tags=["receipts"])
logger = logging.getLogger(__name__)


@router.post("/scan", response_model=ReceiptExtractionResponse)
async def scan_receipt(
    user_id: str = Form(...),
    file: UploadFile = File(...),
    current_user_id: str = Depends(get_current_user),
):
    if user_id != current_user_id:
        raise HTTPException(
            status_code=403,
            detail="You cannot upload receipts for another user.",
        )

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Missing uploaded file.",
        )

    file_bytes = await file.read()

    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    try:
        result = await upload_and_extract_receipt(
            user_id=current_user_id,
            filename=file.filename,
            content_type=file.content_type or "image/jpeg",
            file_bytes=file_bytes,
        )

        return ReceiptExtractionResponse(**result)

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("Receipt scan failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Unable to scan your receipt. Please try again.",
        )

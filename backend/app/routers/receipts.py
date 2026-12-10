from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.schemas.receipt import ReceiptExtractionResponse
from app.services.receipt_ocr import upload_and_extract_receipt

router = APIRouter(prefix="/receipts", tags=["receipts"])


@router.post("/scan", response_model=ReceiptExtractionResponse)
async def scan_receipt(
    user_id: str = Form(...),
    file: UploadFile = File(...),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing uploaded file.")
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        result = await upload_and_extract_receipt(
            user_id=user_id,
            filename=file.filename,
            content_type=file.content_type or "image/jpeg",
            file_bytes=file_bytes,
        )
        return ReceiptExtractionResponse(**result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

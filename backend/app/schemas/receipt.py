from pydantic import BaseModel


class ReceiptExtractionResponse(BaseModel):
    receipt_path: str
    merchant: str
    amount: float
    category: str
    tx_date: str
    confidence: str
    notes: str | None = None

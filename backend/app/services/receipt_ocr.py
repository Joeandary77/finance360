import base64
import json
import re
from datetime import date, datetime
import httpx
from app.config import settings
from app.services.orchestrator import get_supabase_admin


def _fallback_parse(filename: str) -> dict:
    stem = re.sub(r"\.[^.]+$", "", filename)
    clean_name = re.sub(r"[_-]+", " ", stem).strip()

    amount_match = re.search(r"(\d+(?:\.\d{1,2})?)", clean_name)
    amount = float(amount_match.group(1)) if amount_match else 24.50

    merchant_part = re.sub(r"\d+(?:\.\d{1,2})?", "", clean_name).strip()
    merchant = merchant_part.title() if len(merchant_part) >= 2 else "Scanned Receipt"

    lower = merchant.lower()
    if any(w in lower for w in ["coffee", "cafe", "burger", "pizza", "restaurant", "dining"]):
        category = "Food & Dining"
    elif any(w in lower for w in ["market", "grocery", "whole foods", "trader", "walmart"]):
        category = "Groceries"
    elif any(w in lower for w in ["uber", "lyft", "gas", "shell", "metro", "fuel"]):
        category = "Transport"
    else:
        category = "Shopping"

    return {
        "merchant": merchant,
        "amount": round(amount, 2),
        "category": category,
        "tx_date": date.today().isoformat(),
        "confidence": "fallback-parser",
        "notes": f"Uploaded receipt: {filename}",
    }


async def _vision_extract(image_bytes: bytes, content_type: str, filename: str) -> dict:
    if not settings.llm_api_key or not settings.llm_base_url or not settings.llm_model:
        return _fallback_parse(filename)

    b64 = base64.b64encode(image_bytes).decode("utf-8")
    data_url = f"data:{content_type};base64,{b64}"

    prompt = (
        "Extract receipt fields and return ONLY valid JSON with keys: "
        '{"merchant": string, "amount": number, "category": string, "tx_date": "YYYY-MM-DD", "notes": string}. '
        "Categories: Food & Dining, Groceries, Transport, Subscriptions, Shopping, General."
    )

    payload = {
        "model": settings.llm_model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        ],
        "temperature": 0.1,
    }

    url = settings.llm_base_url.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"}

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            raw = resp.json()["choices"][0]["message"]["content"]
            json_str = re.search(r"\{.*\}", raw, re.S).group(0)
            parsed = json.loads(json_str)
            return {
                "merchant": str(parsed.get("merchant") or "Scanned Receipt"),
                "amount": abs(float(parsed.get("amount") or 0)),
                "category": str(parsed.get("category") or "General"),
                "tx_date": str(parsed.get("tx_date") or date.today().isoformat()),
                "confidence": "multimodal-llm",
                "notes": str(parsed.get("notes") or f"Receipt: {filename}"),
            }
    except Exception:
        return _fallback_parse(filename)


async def upload_and_extract_receipt(
    user_id: str, filename: str, content_type: str, file_bytes: bytes
) -> dict:
    sb = get_supabase_admin()
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)
    storage_path = f"{user_id}/{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{safe_name}"

    sb.storage.from_("receipts").upload(
        path=storage_path,
        file=file_bytes,
        file_options={"content-type": content_type or "application/octet-stream"},
    )

    extracted = await _vision_extract(file_bytes, content_type, filename)
    return {"receipt_path": storage_path, **extracted}

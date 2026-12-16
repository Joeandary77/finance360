from datetime import datetime, timedelta, timezone
import httpx
from fastapi import APIRouter, Query

router = APIRouter(prefix="/fx", tags=["fx"])

# Units of currency per 1 USD (approximate market reference)
_UNITS_PER_USD: dict[str, float] = {
    "USD": 1.0,
    "EUR": 0.92,
    "GBP": 0.79,
    "CAD": 1.38,
    "AED": 3.6725,
    "LBP": 89500.0,
}

_CACHE_TTL = timedelta(hours=1)
_cache: dict[str, tuple[datetime, dict[str, float]]] = {}


def _fallback_rates_from(base: str) -> dict[str, float]:
    base_per_usd = _UNITS_PER_USD.get(base, 1.0)
    rates: dict[str, float] = {}
    for code, per_usd in _UNITS_PER_USD.items():
        if code == base:
            continue
        rates[code] = round(per_usd / base_per_usd, 6)
    return rates


@router.get("/rates")
def get_fx_rates(base: str = Query(default="USD", min_length=3, max_length=3)):
    normalized_base = base.strip().upper()
    if normalized_base not in _UNITS_PER_USD:
        normalized_base = "USD"

    now = datetime.now(timezone.utc)
    cached = _cache.get(normalized_base)
    if cached and (now - cached[0]) < _CACHE_TTL:
        return {
            "base": normalized_base,
            "rates": cached[1],
            "cached": True,
            "as_of": cached[0].isoformat(),
        }

    targets = [c for c in _UNITS_PER_USD.keys() if c != normalized_base]
    rates = _fallback_rates_from(normalized_base)
    source = "fallback"

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                "https://api.frankfurter.dev/v1/latest",
                params={"base": normalized_base, "symbols": ",".join(targets)},
            )
            if resp.status_code == 200:
                payload = resp.json()
                remote_rates = payload.get("rates") or {}
                for code, val in remote_rates.items():
                    upper = code.upper()
                    if upper in rates and isinstance(val, (int, float)) and val > 0:
                        rates[upper] = float(val)
                source = "frankfurter"
    except httpx.HTTPError:
        pass

    _cache[normalized_base] = (now, rates)
    return {
        "base": normalized_base,
        "rates": rates,
        "source": source,
        "cached": False,
        "as_of": now.isoformat(),
    }

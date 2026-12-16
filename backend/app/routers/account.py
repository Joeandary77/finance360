import httpx
from fastapi import APIRouter, Depends, HTTPException

from app.auth import get_current_user
from app.config import settings

router = APIRouter(tags=["account"])


def _cleanup_user_tables_via_rest(user_id: str) -> None:
    """Best-effort cleanup of user-owned rows via Supabase REST API before auth deletion."""
    base_url = settings.supabase_url.rstrip("/")
    service_key = settings.supabase_service_role_key
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Prefer": "return=minimal",
    }

    user_scoped_tables = [
        "transactions",
        "savings_goals",
        "category_budgets",
        "user_memory_rules",
        "recurring_bills",
    ]

    with httpx.Client(timeout=15.0) as client:
        for table in user_scoped_tables:
            try:
                resp = client.delete(
                    f"{base_url}/rest/v1/{table}",
                    params={"user_id": f"eq.{user_id}"},
                    headers=headers,
                )
                # Ignore 404 if an optional table does not exist in this environment
                if resp.status_code not in (200, 204, 404):
                    resp.raise_for_status()
            except httpx.HTTPError:
                # Continue so auth user deletion isn't blocked if a non-critical table errors
                pass


@router.delete("/account")
def delete_account(user_id: str = Depends(get_current_user)):
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise HTTPException(
            status_code=503,
            detail="Account deletion is not configured on the server.",
        )

    _cleanup_user_tables_via_rest(user_id)

    admin_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users/{user_id}"
    headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
    }

    try:
        response = httpx.delete(admin_url, headers=headers, timeout=15.0)
    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Unable to reach authentication service.",
        )

    if response.status_code == 404:
        return {"status": "deleted", "user_id": user_id}

    if response.status_code not in (200, 204):
        raise HTTPException(
            status_code=502,
            detail="Failed to delete account in authentication provider.",
        )

    return {"status": "deleted", "user_id": user_id}

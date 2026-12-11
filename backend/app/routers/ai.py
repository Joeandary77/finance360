import logging

from fastapi import APIRouter, Depends, HTTPException

from fastapi.security import HTTPAuthorizationCredentials
from app.auth import get_current_user, bearer_scheme
from app.schemas.ai import ChatRequest, ChatResponse
from app.services.orchestrator import process_chat_message


router = APIRouter(prefix="/ai", tags=["ai"])
logger = logging.getLogger(__name__)


@router.post("/chat", response_model=ChatResponse)
def chat_with_agents(
    payload: ChatRequest,
    current_user_id: str = Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if payload.user_id != current_user_id:
        raise HTTPException(
            status_code=403,
            detail="You cannot access another user's data.",
        )

    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
        )

    try:
        result = process_chat_message(
            user_id=current_user_id,
            message=payload.message,
            access_token=credentials.credentials,
        )
        return ChatResponse(**result)

    except HTTPException:
        raise

    except Exception as exc:
        logger.error("AI chat failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Unable to process your message. Please try again.",
        )

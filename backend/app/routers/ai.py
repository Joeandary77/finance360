from fastapi import APIRouter, HTTPException
from app.schemas.ai import ChatRequest, ChatResponse
from app.services.orchestrator import process_chat_message

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/chat", response_model=ChatResponse)
def chat_with_agents(payload: ChatRequest):
    try:
        result = process_chat_message(user_id=payload.user_id, message=payload.message)
        return ChatResponse(**result)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

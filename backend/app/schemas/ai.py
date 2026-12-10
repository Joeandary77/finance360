from typing import Any, Literal
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    user_id: str = Field(..., min_length=1)
    message: str = Field(..., min_length=1)


class ChatResponse(BaseModel):
    agent_used: Literal["sql_analytics", "action_tool", "rag_memory", "general_finance"]
    reply: str
    sql_query: str | None = None
    data: list[dict[str, Any]] | dict[str, Any] | None = None

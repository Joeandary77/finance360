from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.routers.ai import router as ai_router
from app.routers.account import router as account_router
from app.routers.fx import router as fx_router
from app.routers.receipts import router as receipts_router

app = FastAPI(title="Finance360 AI API", version="0.1.0")

origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)
app.include_router(account_router)
app.include_router(fx_router)
app.include_router(receipts_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "finance360-backend",
        "supabase_configured": bool(settings.supabase_url and settings.supabase_service_role_key),
    }

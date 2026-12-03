"""System readiness endpoint — tells deployers/judges which free-tier services are wired up.

Never returns secrets: only booleans and public identifiers.
"""
import time

from fastapi import APIRouter

from app.config import settings

router = APIRouter(prefix="/system", tags=["System"])
_STARTED = time.time()


@router.get("/status")
async def system_status():
    return {
        "service": "veritas-global-backend",
        "version": "6.0.0",
        "environment": settings.ENVIRONMENT,
        "uptime_seconds": int(time.time() - _STARTED),
        "capabilities": {
            "ai_text_vision": bool(settings.OPENROUTER_API_KEY or settings.GROQ_API_KEY),
            "embeddings": bool(settings.GEMINI_API_KEY),
            "file_storage": bool(settings.CLOUDINARY_URL),
            "email_https": bool(settings.RESEND_API_KEY),
            "email_smtp": bool(settings.SMTP_ENABLED and settings.SMTP_USER),
            "rfc3161_timestamping": True,
            "ed25519_signed_bundles": True,
            "append_only_custody": True,
        },
        "degraded_mode": not (settings.OPENROUTER_API_KEY or settings.GROQ_API_KEY),
    }

"""
Evidence file storage — Cloudinary primary + safe local fallback when unconfigured.

Render's free-tier web service has no persistent disk, so production uploads
go straight to Cloudinary. We parse `settings.CLOUDINARY_URL` explicitly
(`cloudinary://<api_key>:<api_secret>@<cloud_name>`) because the Python
`cloudinary` SDK ignores a `cloudinary_url=` keyword to `cloudinary.config()`
when `CLOUDINARY_URL` isn't already exported into `os.environ`.
"""
import asyncio
import logging
import uuid
from pathlib import Path
from urllib.parse import urlparse

import cloudinary
import cloudinary.uploader
import httpx

from app.config import settings

log = logging.getLogger(__name__)

_configured = False
_LOCAL_STORAGE_DIR = Path(__file__).resolve().parent.parent.parent / "storage"


def _ensure_configured() -> bool:
    global _configured
    if _configured:
        return True
    url = (settings.CLOUDINARY_URL or "").strip()
    if not url:
        return False
    parsed = urlparse(url)
    if parsed.scheme != "cloudinary" or not parsed.username or not parsed.password or not parsed.hostname:
        log.warning("Invalid CLOUDINARY_URL format")
        return False
    cloudinary.config(
        cloud_name=parsed.hostname,
        api_key=parsed.username,
        api_secret=parsed.password,
        secure=True,
    )
    _configured = True
    return True


def _resource_type(mime_type: str) -> str:
    if mime_type.startswith("image/"):
        return "image"
    if mime_type.startswith("video/"):
        return "video"
    return "raw"


async def upload_bytes(content: bytes, filename: str, mime_type: str, folder: str) -> dict:
    """Uploads to Cloudinary (with safe local disk fallback in dev if Cloudinary is unset/offline)."""
    safe_name = Path(filename or "artifact").name
    public_id = f"{folder}/{uuid.uuid4().hex}_{safe_name}"

    if _ensure_configured():
        def _do_upload():
            return cloudinary.uploader.upload(
                content,
                public_id=public_id,
                resource_type=_resource_type(mime_type),
                folder=None,
                overwrite=False,
                unique_filename=False,
                use_filename=False,
            )

        try:
            result = await asyncio.to_thread(_do_upload)
            return {"url": result["secure_url"], "public_id": result["public_id"]}
        except Exception as e:
            if settings.ENVIRONMENT == "production":
                raise
            log.warning(f"Cloudinary upload failed in {settings.ENVIRONMENT}, using local storage fallback: {e}")

    # Local dev fallback
    target = (_LOCAL_STORAGE_DIR / public_id).resolve()
    if not str(target).startswith(str(_LOCAL_STORAGE_DIR.resolve())):
        raise ValueError("Invalid storage path")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return {"url": f"local://{public_id}", "public_id": public_id}


async def fetch_bytes(url: str) -> bytes:
    if url.startswith("local://"):
        rel = url[len("local://"):]
        target = (_LOCAL_STORAGE_DIR / rel).resolve()
        if not str(target).startswith(str(_LOCAL_STORAGE_DIR.resolve())):
            raise ValueError("Invalid local storage path")
        return target.read_bytes()

    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not host or host in ("localhost", "127.0.0.1", "0.0.0.0", "169.254.169.254"):
        raise ValueError("Blocked unsafe storage URL")
    if not host.endswith(".cloudinary.com") and host != "res.cloudinary.com":
        raise ValueError("Storage URL must be hosted on Cloudinary")

    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.get(url)
        r.raise_for_status()
        return r.content

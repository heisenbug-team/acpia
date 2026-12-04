"""
Artifact Agent — per-file processing.
EXIF/GPS/Software extraction, Pillow ELA + resolution forensics, OCR,
vision description (OpenRouter), embeddings (Gemini), relevance scoring.
"""
import io
import logging
import os
import shutil
from pathlib import Path
from typing import Optional

import piexif
from PIL import Image

from app.agents import openrouter
from app.agents import embeddings as embed_agent
from app.agents.audio import analyze_audio_metadata, is_audio_artifact, transcribe_audio
from app.agents.authenticity import analyze_image_forensics
from app.agents.doc_forensics import analyze_document_forensics, is_document_artifact
from app.services import storage

log = logging.getLogger(__name__)

_VISION_PROMPT = (
    "Describe what is in this image in one concise sentence. Focus on UI elements, "
    "objects, payment/receipt details if visible, and visible text context. "
    "Do not reproduce or describe any illegal content."
)


async def _describe(image_bytes: bytes) -> str:
    """Vision description via OpenRouter's fallback model chain."""
    try:
        return await openrouter.vision_describe(image_bytes, _VISION_PROMPT)
    except Exception as e:
        log.warning(f"vision_describe failed: {e}")
        return ""


async def _embed(text: str) -> Optional[list]:
    """Embed text via Gemini's gemini-embedding-001."""
    if not text.strip():
        return None
    return await embed_agent.embed(text[:2000])


def _extract_exif(content: bytes) -> dict:
    """Extract EXIF/GPS/Software metadata from image bytes."""
    result: dict = {}
    try:
        with Image.open(io.BytesIO(content)) as im:
            result["width"] = im.width
            result["height"] = im.height
            result["format"] = im.format
            for k, v in (im.info or {}).items():
                if k.lower() in ("software", "creator", "author", "comment") and isinstance(v, str):
                    result[k.lower()] = v[:120]
    except Exception:
        pass

    try:
        exif_data = piexif.load(content)
        if "GPS" in exif_data and exif_data["GPS"]:
            gps = exif_data["GPS"]
            def to_deg(val):
                d, m, s = val
                return d[0] / d[1] + (m[0] / m[1]) / 60 + (s[0] / s[1]) / 3600
            if piexif.GPSIFD.GPSLatitude in gps and piexif.GPSIFD.GPSLongitude in gps:
                lat = to_deg(gps[piexif.GPSIFD.GPSLatitude])
                lon = to_deg(gps[piexif.GPSIFD.GPSLongitude])
                if gps.get(piexif.GPSIFD.GPSLatitudeRef) == b"S":
                    lat = -lat
                if gps.get(piexif.GPSIFD.GPSLongitudeRef) == b"W":
                    lon = -lon
                result["gps_lat"] = round(lat, 6)
                result["gps_lon"] = round(lon, 6)
        if "0th" in exif_data:
            raw = exif_data["0th"]
            if piexif.ImageIFD.Make in raw:
                result["make"] = raw[piexif.ImageIFD.Make].decode("utf-8", errors="ignore").strip("\x00 ")
            if piexif.ImageIFD.Model in raw:
                result["model"] = raw[piexif.ImageIFD.Model].decode("utf-8", errors="ignore").strip("\x00 ")
            if piexif.ImageIFD.DateTime in raw:
                result["datetime"] = raw[piexif.ImageIFD.DateTime].decode("utf-8", errors="ignore").strip("\x00 ")
            if piexif.ImageIFD.Software in raw:
                result["software"] = raw[piexif.ImageIFD.Software].decode("utf-8", errors="ignore").strip("\x00 ")
            if piexif.ImageIFD.ProcessingSoftware in raw:
                result["processing_software"] = raw[piexif.ImageIFD.ProcessingSoftware].decode("utf-8", errors="ignore").strip("\x00 ")
            if piexif.ImageIFD.Artist in raw:
                result["artist"] = raw[piexif.ImageIFD.Artist].decode("utf-8", errors="ignore").strip("\x00 ")
    except Exception:
        pass
    return result


def _ocr_text(content: bytes, mime_type: str, filename: str = "") -> str:
    """Extract text — from image via pytesseract, or decode plaintext/JSON/EML/CSV files."""
    try:
        lower_name = (filename or "").lower()
        if (
            mime_type.startswith("text/")
            or mime_type in ("application/json", "message/rfc822", "application/csv")
            or lower_name.endswith((".txt", ".json", ".eml", ".csv"))
        ):
            return content.decode("utf-8", errors="ignore")[:10000]
        if mime_type.startswith("image/"):
            try:
                import pytesseract
                from PIL import ImageEnhance

                if os.name == "nt" and not shutil.which("tesseract"):
                    for candidate in (
                        Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"),
                        Path(r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe"),
                        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Tesseract-OCR" / "tesseract.exe",
                    ):
                        if candidate.is_file():
                            pytesseract.pytesseract.tesseract_cmd = str(candidate)
                            break

                img = Image.open(io.BytesIO(content))
                img = img.convert("L")
                img = img.resize((img.width * 2, img.height * 2), Image.Resampling.LANCZOS)
                enhancer = ImageEnhance.Contrast(img)
                img = enhancer.enhance(2.0)
                return pytesseract.image_to_string(img)[:5000]
            except (ImportError, OSError):
                pass
    except Exception as e:
        log.warning(f"ocr failed: {e}")
    return ""


def _relevance_score(description: str, ocr: str, exif: dict) -> float:
    """Heuristic relevance score 0–1."""
    score = 0.3
    if exif.get("gps_lat"):
        score += 0.2
    if len(ocr) > 100:
        score += 0.2
    if len(description) > 50:
        score += 0.15
    concerning_terms = [
        "meet", "secret", "delete", "don't tell", "just us",
        "paynow", "transfer", "urgent", "deposit", "refund", "escrow",
        "account", "sgd", "usd", "otp", "police", "court",
    ]
    if any(t in ocr.lower() for t in concerning_terms):
        score += 0.15
    return round(min(score, 0.99), 3)


async def artifact_agent(evidence_record) -> dict:
    """Process one evidence record and return enriched metadata + forensics."""
    mime = evidence_record.mime_type or "application/octet-stream"

    content = b""
    if evidence_record.storage_path:
        try:
            content = await storage.fetch_bytes(evidence_record.storage_path)
        except Exception as e:
            log.warning(f"could not fetch evidence bytes from storage: {e}")

    exif = _extract_exif(content) if mime.startswith("image/") and content else {}
    forensics = analyze_image_forensics(content, exif) if mime.startswith("image/") and content else {}
    ocr = _ocr_text(content, mime, evidence_record.filename) if content else ""
    description = await _describe(content) if mime.startswith("image/") and content else ""

    if content and is_document_artifact(mime, evidence_record.filename):
        doc_res = analyze_document_forensics(content, mime, evidence_record.filename)
        extracted = doc_res.pop("extracted_text", "")
        forensics["document"] = doc_res
        if extracted and not ocr:
            ocr = extracted

    if content and is_audio_artifact(mime, evidence_record.filename):
        audio_meta = analyze_audio_metadata(content, mime, evidence_record.filename)
        tx = await transcribe_audio(content, evidence_record.filename, mime)
        audio_meta["transcription_status"] = tx.get("status")
        audio_meta["transcription_provider"] = tx.get("provider")
        audio_meta["transcript"] = tx.get("transcript") or ""
        audio_meta["caveat"] = tx.get("caveat")
        forensics["audio"] = audio_meta
        if audio_meta["transcript"] and not ocr:
            ocr = audio_meta["transcript"]
        if not description:
            dur = f"{audio_meta['duration_sec']}s " if audio_meta.get("duration_sec") else ""
            description = f"Voice/audio recording ({dur}{audio_meta.get('format', 'audio').upper()})."

    embed_text = description or ocr[:2000]
    embedding = await _embed(embed_text)
    relevance = _relevance_score(description, ocr, exif)

    return {
        "evidence_id": str(evidence_record.id),
        "filename": evidence_record.filename,
        "mime_type": mime,
        "sha256": evidence_record.sha256,
        "exif": exif,
        "forensics": forensics,
        "content_bytes": content,
        "description": description,
        "ocr_preview": ocr[:2000] if ocr else None,
        "embedding": embedding,
        "relevance": relevance,
        "integrity_ok": evidence_record.integrity_ok,
    }

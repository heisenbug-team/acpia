"""Voice & Audio Evidence — metadata inspection + free speech model transcription.

Supports:
1. Local CPU audio container & metadata inspection (WAV via stdlib `wave`, plus MP3/OGG/M4A/WebM/FLAC
   header & AI-voice synthesizer tag scan such as ElevenLabs / Descript / CapCut).
2. Free speech-to-text transcription chain:
   - Groq Free Whisper (`whisper-large-v3-turbo`) when `GROQ_API_KEY` is configured
   - Google Gemini Free Tier (`gemini-2.5-flash`) inline audio transcription when `GEMINI_API_KEY` is set
   - Graceful metadata-only fallback (never fabricates transcripts)
"""
from __future__ import annotations

import base64
import io
import logging
import os
import wave

import httpx

from app.config import settings

log = logging.getLogger(__name__)

_AUDIO_EXTENSIONS = (".wav", ".mp3", ".m4a", ".ogg", ".opus", ".webm", ".aac", ".flac")
_AUDIO_SYNTH_TAGS = (
    ("elevenlabs", "ElevenLabs Voice AI"),
    ("descript", "Descript Overdub"),
    ("murf", "Murf AI"),
    ("resemble", "Resemble AI"),
    ("audacity", "Audacity"),
    ("adobe audition", "Adobe Audition"),
    ("capcut", "CapCut"),
    ("lavf", "FFmpeg / Lavf Encoder"),
)


def is_audio_artifact(mime_type: str, filename: str) -> bool:
    m = (mime_type or "").lower()
    f = (filename or "").lower()
    return m.startswith("audio/") or f.endswith(_AUDIO_EXTENSIONS)


def analyze_audio_metadata(content: bytes, mime_type: str, filename: str) -> dict:
    """Extract technical audio properties & scan header bytes for editor/synthesizer tags."""
    if not content:
        return {}

    info: dict = {
        "format": (filename.rsplit(".", 1)[-1].lower() if "." in filename else "audio"),
        "mime_type": mime_type,
        "size_bytes": len(content),
        "duration_sec": None,
        "sample_rate_hz": None,
        "channels": None,
        "editor_or_synth_tags": [],
    }

    # Exact WAV inspection using Python stdlib
    if content[:4] == b"RIFF" and content[8:12] == b"WAVE":
        info["format"] = "wav"
        try:
            with wave.open(io.BytesIO(content), "rb") as w:
                sr = w.getframerate()
                frames = w.getnframes()
                info["channels"] = w.getnchannels()
                info["sample_rate_hz"] = sr
                info["sample_width_bytes"] = w.getsampwidth()
                info["duration_sec"] = round(frames / float(sr), 2) if sr else None
        except Exception as e:
            log.debug(f"WAV parse skipped: {e}")
    elif content[:3] == b"ID3" or (len(content) > 2 and content[0] == 0xFF and (content[1] & 0xE0) == 0xE0):
        info["format"] = "mp3"
    elif content[:4] == b"OggS":
        info["format"] = "ogg"
    elif content[:4] == b"fLaC":
        info["format"] = "flac"
    elif b"ftyp" in content[:16]:
        info["format"] = "m4a"
    elif content[:4] == b"\x1a\x45\xdf\xa3":
        info["format"] = "webm"

    head_tail = (content[:32768] + (content[-16384:] if len(content) > 32768 else b"")).decode("latin-1", errors="ignore").lower()
    tags: list[str] = []
    for needle, label in _AUDIO_SYNTH_TAGS:
        if needle in head_tail and label not in tags:
            tags.append(label)
    info["editor_or_synth_tags"] = tags
    return info


async def transcribe_audio(content: bytes, filename: str, mime_type: str) -> dict:
    """Transcribe voice/audio evidence using free speech models (Groq Whisper -> Gemini Flash)."""
    if not content:
        return {"status": "empty", "transcript": "", "provider": None}

    if len(content) > 24 * 1024 * 1024:
        return {
            "status": "too_large_for_free_tier",
            "transcript": "",
            "provider": None,
            "caveat": "Audio exceeds 24MB free-tier speech limit; SHA-256 and RFC 3161 seal remain valid.",
        }

    # 1. Groq Free Whisper API
    groq_key = (settings.GROQ_API_KEY or os.environ.get("GROQ_API_KEY", "")).strip()
    if groq_key:
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {groq_key}"},
                    files={"file": (filename or "audio.wav", content, mime_type or "audio/wav")},
                    data={"model": "whisper-large-v3-turbo", "response_format": "json"},
                )
                resp.raise_for_status()
                text = (resp.json().get("text") or "").strip()
                if text:
                    return {
                        "status": "transcribed",
                        "transcript": text[:10000],
                        "provider": "groq/whisper-large-v3-turbo",
                        "caveat": "Automated speech-to-text may mishear accents, Singlish/code-switching, or background noise; verify against the original audio.",
                    }
        except Exception as e:
            log.warning(f"Groq Whisper transcription failed: {e}")

    # 2. Google Gemini Free Tier audio transcription
    gemini_key = (settings.GEMINI_API_KEY or os.environ.get("GEMINI_API_KEY", "")).strip()
    if gemini_key:
        try:
            b64 = base64.b64encode(content).decode("ascii")
            effective_mime = mime_type if (mime_type or "").startswith("audio/") else "audio/wav"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
            payload = {
                "contents": [{
                    "parts": [
                        {"text": "Transcribe this audio recording accurately and verbatim. Return only the transcript text."},
                        {"inline_data": {"mime_type": effective_mime, "data": b64}},
                    ]
                }],
                "generationConfig": {"temperature": 0.0},
            }
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
                parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
                text = " ".join(p.get("text", "") for p in parts).strip()
                if text:
                    return {
                        "status": "transcribed",
                        "transcript": text[:10000],
                        "provider": "gemini/gemini-2.5-flash",
                        "caveat": "Automated speech-to-text may mishear accents, Singlish/code-switching, or background noise; verify against the original audio.",
                    }
        except Exception as e:
            log.warning(f"Gemini audio transcription failed: {e}")

    # 3. Optional Hugging Face free inference API if HF_TOKEN is set
    hf_token = os.environ.get("HF_TOKEN", "").strip()
    if hf_token:
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(
                    "https://api-inference.huggingface.co/models/openai/whisper-large-v3-turbo",
                    headers={"Authorization": f"Bearer {hf_token}"},
                    content=content,
                )
                resp.raise_for_status()
                text = (resp.json().get("text") or "").strip()
                if text:
                    return {
                        "status": "transcribed",
                        "transcript": text[:10000],
                        "provider": "huggingface/whisper-large-v3-turbo",
                        "caveat": "Automated speech-to-text may mishear accents or background noise; verify against the original audio.",
                    }
        except Exception as e:
            log.warning(f"HuggingFace Whisper failed: {e}")

    return {
        "status": "metadata_only",
        "transcript": "",
        "provider": None,
        "caveat": (
            "Audio file was cryptographically hashed and inspected locally. "
            "Set GROQ_API_KEY (free Whisper tier) or GEMINI_API_KEY to enable automated speech-to-text."
        ),
    }

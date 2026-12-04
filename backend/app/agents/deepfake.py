"""Deepfake and AI-Image Indicator — a signal with a caveat, NEVER a verdict.

Combines free local CPU forensic signals:
1. Generative AI / C2PA / Prompt-chunk metadata scan (Midjourney, Stable Diffusion,
   ComfyUI, AUTOMATIC1111, DALL-E, Firefly, Flux, C2PA JUMBF, HeyGen, Synthesia)
2. 2D FFT spectral upsampling & local noise-residual uniformity analysis (NumPy + Pillow)
3. Explicit caveat explaining legitimate causes (computational photography, WhatsApp
   recompression, beauty filters) so human investigators never treat it as proof.
"""
from __future__ import annotations

import io
import logging
import re

import numpy as np
from PIL import Image

log = logging.getLogger(__name__)

_AI_GENERATOR_SIGNATURES: list[tuple[str, str]] = [
    ("midjourney", "Midjourney"),
    ("dall-e", "DALL-E"),
    ("openai", "OpenAI Image Generator"),
    ("stable diffusion", "Stable Diffusion"),
    ("automatic1111", "AUTOMATIC1111 WebUI"),
    ("comfyui", "ComfyUI Workflow"),
    ("invokeai", "InvokeAI"),
    ("adobe firefly", "Adobe Firefly"),
    ("firefly", "Adobe Firefly"),
    ("ideogram", "Ideogram"),
    ("leonardo.ai", "Leonardo AI"),
    ("flux.1", "Flux Diffusion"),
    ("sdxl", "SDXL"),
    ("trainedalgorithmicmedia", "C2PA Trained Algorithmic Media"),
    ("c2pa", "C2PA Content Credentials"),
    ("synthesia", "Synthesia"),
    ("heygen", "HeyGen"),
    ("deepfacelab", "DeepFaceLab"),
    ("d-id", "D-ID"),
]

_DEFAULT_CAVEAT = (
    "This is a probabilistic forensic signal, NOT a verdict. Smartphone computational "
    "photography (Deep Fusion, Night Mode, beauty/HDR filters), screenshots, and social-media "
    "recompression routinely alter noise smoothness and frequency spectra in genuine photos."
)


def _scan_ai_metadata(content: bytes, exif: dict) -> list[str]:
    found: list[str] = []
    haystacks: list[str] = [str(v) for v in (exif or {}).values() if v]

    try:
        with Image.open(io.BytesIO(content)) as im:
            for k, v in (im.info or {}).items():
                if k.lower() in ("parameters", "prompt", "workflow") and v:
                    if "ComfyUI/A1111 Generation Chunk" not in found:
                        found.append(f"PNG '{k}' Generation Metadata Chunk")
                if isinstance(v, (str, bytes)):
                    txt = v.decode("utf-8", errors="ignore") if isinstance(v, bytes) else v
                    haystacks.append(f"{k}:{txt[:2000]}")
    except Exception:
        pass

    head_tail = content[:65536] + (content[-32768:] if len(content) > 65536 else b"")
    haystacks.append(head_tail.decode("latin-1", errors="ignore"))
    joined = " ".join(haystacks).lower()

    for needle, label in _AI_GENERATOR_SIGNATURES:
        if re.search(rf"\b{re.escape(needle)}\b", joined) or needle in joined:
            if label not in found:
                found.append(label)
    return found


def _compute_spectral_and_noise_metrics(content: bytes) -> dict:
    """Measure FFT periodic peaks and local noise-variance uniformity via Pillow + NumPy."""
    try:
        with Image.open(io.BytesIO(content)) as im:
            gray = im.convert("L")
            if max(gray.size) > 512:
                gray.thumbnail((512, 512), Image.Resampling.BILINEAR)
            arr = np.asarray(gray, dtype=np.float32)
    except Exception:
        return {}

    h, w = arr.shape
    if h < 64 or w < 64:
        return {}

    # High-pass noise residual (pixel minus 3x3 local mean)
    padded = np.pad(arr, 1, mode="edge")
    local_mean = (
        padded[:-2, :-2] + padded[:-2, 1:-1] + padded[:-2, 2:]
        + padded[1:-1, :-2] + padded[1:-1, 1:-1] + padded[1:-1, 2:]
        + padded[2:, :-2] + padded[2:, 1:-1] + padded[2:, 2:]
    ) / 9.0
    residual = arr - local_mean

    # Block-wise residual std dev (16x16 blocks)
    bh, bw = h // 16, w // 16
    block_stds: list[float] = []
    if bh >= 2 and bw >= 2:
        for i in range(bh):
            for j in range(bw):
                blk = residual[i * 16:(i + 1) * 16, j * 16:(j + 1) * 16]
                block_stds.append(float(blk.std()))
    noise_mean = float(np.mean(block_stds)) if block_stds else 0.0
    noise_cv = float(np.std(block_stds) / max(noise_mean, 1e-4)) if block_stds else 0.0

    # Center vs outer border residual ratio (face-swap / composite smoothness contrast)
    cy0, cy1 = h // 4, (3 * h) // 4
    cx0, cx1 = w // 4, (3 * w) // 4
    center_std = float(residual[cy0:cy1, cx0:cx1].std())
    outer_mask = np.ones((h, w), dtype=bool)
    outer_mask[cy0:cy1, cx0:cx1] = False
    outer_std = float(residual[outer_mask].std()) if outer_mask.any() else center_std
    center_outer_ratio = round(center_std / max(outer_std, 1e-4), 3)

    # 2D FFT high-frequency periodic spike ratio (GAN/diffusion upsampling grid check)
    fft = np.fft.fftshift(np.fft.fft2(residual))
    mag = np.abs(fft)
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt((yy - h / 2.0) ** 2 + (xx - w / 2.0) ** 2)
    outer_ring = mag[dist > min(h, w) * 0.18]
    fft_peak_ratio = round(float(outer_ring.max() / max(np.median(outer_ring), 1e-4)), 2) if outer_ring.size else 0.0

    return {
        "noise_residual_mean": round(noise_mean, 3),
        "noise_uniformity_cv": round(noise_cv, 3),
        "center_outer_noise_ratio": center_outer_ratio,
        "fft_peak_ratio": fft_peak_ratio,
    }


def analyze_deepfake_signals(content: bytes, exif: dict, editor_tags: list[str] | None = None) -> dict:
    """Return non-binary deepfake / AI-image forensic signals with explicit caveat."""
    if not content:
        return {
            "signal_level": "none",
            "signals_observed": [],
            "ai_metadata_markers": [],
            "spectral_metrics": {},
            "is_verdict": False,
            "caveat": _DEFAULT_CAVEAT,
        }

    ai_markers = _scan_ai_metadata(content, exif)
    metrics = _compute_spectral_and_noise_metrics(content)
    signals: list[str] = []

    if ai_markers:
        signals.append(f"Generative AI / content-credential markers in metadata: {', '.join(ai_markers)}.")

    fft_ratio = metrics.get("fft_peak_ratio", 0.0)
    if fft_ratio > 28.0:
        signals.append(f"Elevated high-frequency periodic FFT peak ratio ({fft_ratio}x median), sometimes seen in upsampled/synthetic imagery.")

    center_ratio = metrics.get("center_outer_noise_ratio", 1.0)
    if center_ratio < 0.48 or center_ratio > 2.2:
        signals.append(f"Center-vs-border sensor noise divergence (ratio {center_ratio}), consistent with localized smoothing, beauty filter, or compositing.")

    if ai_markers:
        level = "elevated"
    elif len(signals) >= 2:
        level = "moderate"
    elif len(signals) == 1:
        level = "low"
    else:
        level = "none"

    return {
        "signal_level": level,
        "signals_observed": signals,
        "ai_metadata_markers": ai_markers,
        "spectral_metrics": metrics,
        "is_verdict": False,
        "caveat": _DEFAULT_CAVEAT,
    }

"""Authenticity Agent — the second half of the two-score model (VERITAS §7).

Integrity (SHA-256 chain) and authenticity are never the same number.
Integrity is binary and certain. Authenticity is an indicator count, never
a score, and every indicator ships with its innocent explanation — because
no detector, ours included, can tell a fabricated screenshot from a real
one with forensic reliability. We surface signals; a human weighs them.

Forensics included (100% free local CPU):
1. Pillow Error Level Analysis (ELA) heatmap + residual anomaly metrics
2. Software & Editor signature scan (EXIF Software, PNG tEXt/iTXt, XMP headers)
3. Resolution & Aspect-Ratio profiling (standard mobile/desktop vs cropped/stretched)
"""
from __future__ import annotations

import base64
import io
import logging
import re
from datetime import datetime, timedelta

import numpy as np
from PIL import Image, ImageChops
from app.agents.deepfake import analyze_deepfake_signals

log = logging.getLogger(__name__)

EDITOR_SIGNATURES: list[tuple[str, str]] = [
    ("photoshop", "Adobe Photoshop"),
    ("adobe lightroom", "Adobe Lightroom"),
    ("canva", "Canva"),
    ("gimp", "GIMP"),
    ("snapseed", "Snapseed"),
    ("picsart", "PicsArt"),
    ("figma", "Figma"),
    ("pixelmator", "Pixelmator"),
    ("fotor", "Fotor"),
    ("affinity", "Affinity Photo"),
    ("corel", "CorelDRAW/Photo-Paint"),
    ("capcut", "CapCut"),
    ("inshot", "InShot"),
    ("fakechat", "FakeChat Generator"),
    ("whatsappfake", "WhatsAppFake"),
    ("photoscape", "PhotoScape"),
    ("paint.net", "Paint.NET"),
    ("imagemagick", "ImageMagick"),
]

# Common device screenshot / camera aspect ratios (width/height or height/width)
_STANDARD_RATIOS: list[tuple[str, float]] = [
    ("16:9", 16 / 9),
    ("16:10", 16 / 10),
    ("4:3", 4 / 3),
    ("3:2", 3 / 2),
    ("19.5:9 (Modern Smartphone)", 19.5 / 9),
    ("20:9 (Android Smartphone)", 20 / 9),
    ("21:9", 21 / 9),
    ("1:1 (Square)", 1.0),
]


def scan_editor_signatures(content: bytes, exif: dict) -> list[str]:
    """Scan EXIF Software tags, PNG text chunks, and raw XMP/header bytes for editor tools."""
    found: list[str] = []
    haystacks: list[str] = []

    for k in ("software", "processing_software", "artist", "creator_tool"):
        val = exif.get(k)
        if val:
            haystacks.append(str(val))

    if content:
        # Check PNG text chunks via Pillow info dict
        try:
            with Image.open(io.BytesIO(content)) as im:
                for k, v in (im.info or {}).items():
                    if isinstance(v, (str, bytes)):
                        txt = v.decode("utf-8", errors="ignore") if isinstance(v, bytes) else v
                        haystacks.append(f"{k}:{txt}")
        except Exception:
            pass

        # Scan first/last 64KB for XMP / ICC / software strings
        head_tail = content[:65536] + (content[-32768:] if len(content) > 65536 else b"")
        haystacks.append(head_tail.decode("latin-1", errors="ignore"))

    joined = " ".join(haystacks).lower()
    for needle, label in EDITOR_SIGNATURES:
        if re.search(rf"\b{re.escape(needle)}\b", joined) or needle in joined:
            if label not in found:
                found.append(label)

    return found


def profile_resolution(content: bytes, exif: dict) -> dict:
    """Inspect image dimensions, format, DPI, and aspect ratio for non-standard cropping."""
    if not content:
        return {"width": None, "height": None, "aspect_ratio": None, "resolution_mismatch": False}

    try:
        with Image.open(io.BytesIO(content)) as im:
            w, h = im.size
            fmt = im.format or "UNKNOWN"
            dpi = im.info.get("dpi")
    except Exception:
        return {"width": None, "height": None, "aspect_ratio": None, "resolution_mismatch": False}

    if not w or not h:
        return {"width": w, "height": h, "aspect_ratio": None, "resolution_mismatch": False}

    ratio = max(w, h) / min(w, h)
    closest_name = None
    min_delta = 999.0
    for name, target in _STANDARD_RATIOS:
        delta = abs(ratio - target) / target
        if delta < min_delta:
            min_delta = delta
            closest_name = name

    mismatch = False
    reason = None
    if w < 160 or h < 160:
        mismatch = True
        reason = f"Very small dimensions ({w}x{h}px) consistent with heavy cropping or thumbnail extraction."
    elif ratio > 3.2:
        mismatch = True
        reason = f"Extreme aspect ratio ({w}x{h}px, {ratio:.2f}:1) unlike standard camera or mobile screen exports."
    elif min_delta > 0.14:
        mismatch = True
        reason = (
            f"Non-standard aspect ratio ({w}x{h}px, {ratio:.2f}:1); deviates {min_delta*100:.1f}% "
            f"from nearest standard viewport ({closest_name})."
        )

    return {
        "width": w,
        "height": h,
        "format": fmt,
        "dpi": [round(float(x), 1) for x in dpi] if isinstance(dpi, tuple) and len(dpi) >= 2 else None,
        "aspect_ratio": round(ratio, 3),
        "closest_standard": closest_name,
        "resolution_mismatch": mismatch,
        "reason": reason,
    }


def compute_ela_heatmap(content: bytes, quality: int = 90) -> dict:
    """
    Perform Error Level Analysis (ELA) via Pillow + NumPy.
    Re-saves at 90% JPEG quality in memory, measures pixel-wise residuals, and
    returns a colorized PNG heatmap data URL + quantitative stats.
    """
    if not content:
        return {"ela_heatmap_data_url": None, "ela_stats": None}

    try:
        with Image.open(io.BytesIO(content)) as orig:
            rgb = orig.convert("RGB")
            # Cap processing dimension for bounded memory on Render Free 512MB
            max_proc = 1024
            if max(rgb.size) > max_proc:
                rgb.thumbnail((max_proc, max_proc), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=quality)
            buf.seek(0)
            with Image.open(buf) as resaved:
                diff = ImageChops.difference(rgb, resaved)

            arr = np.asarray(diff, dtype=np.float32)
            # Channel-averaged residual intensity (0..255)
            intensity = arr.mean(axis=2)
            max_diff = float(intensity.max()) if intensity.size else 0.0
            mean_diff = float(intensity.mean()) if intensity.size else 0.0
            p95_diff = float(np.percentile(intensity, 95)) if intensity.size else 0.0
            std_diff = float(intensity.std()) if intensity.size else 0.0

            # Amplified difference map for visual inspection
            scale = 15.0 if max_diff * 15.0 <= 255.0 else (255.0 / max(max_diff, 1.0))
            norm = np.clip(intensity * scale, 0.0, 255.0)
            hotspot_ratio = float((norm > 95.0).mean()) if norm.size else 0.0

            # Colorize heatmap: deep navy (low residual) -> cyan -> amber -> crimson (high residual)
            t = norm / 255.0
            r_ch = np.clip(np.where(t < 0.5, t * 140.0, 70.0 + (t - 0.5) * 370.0), 0, 255).astype(np.uint8)
            g_ch = np.clip(np.where(t < 0.5, 25.0 + t * 380.0, 215.0 - (t - 0.5) * 330.0), 0, 255).astype(np.uint8)
            b_ch = np.clip(np.where(t < 0.4, 80.0 + t * 280.0, 192.0 - (t - 0.4) * 300.0), 0, 255).astype(np.uint8)

            heat_rgb = np.stack([r_ch, g_ch, b_ch], axis=2)
            heat_img = Image.fromarray(heat_rgb, mode="RGB")
            if max(heat_img.size) > 480:
                heat_img.thumbnail((480, 480), Image.Resampling.BILINEAR)

            out_buf = io.BytesIO()
            heat_img.save(out_buf, format="PNG", optimize=True)
            b64 = base64.b64encode(out_buf.getvalue()).decode("ascii")

            return {
                "ela_heatmap_data_url": f"data:image/png;base64,{b64}",
                "ela_stats": {
                    "max_diff": round(max_diff, 2),
                    "mean_diff": round(mean_diff, 2),
                    "p95_diff": round(p95_diff, 2),
                    "std_diff": round(std_diff, 2),
                    "hotspot_ratio": round(hotspot_ratio, 4),
                    "jpeg_quality": quality,
                    "caveat": (
                        "ELA highlights compression differences across an image. Localized high-energy "
                        "regions can reflect splicing or text edits, but can also result from social-media "
                        "recompression, sharp UI edges, or high-contrast screenshots."
                    ),
                },
            }
    except Exception as e:
        log.debug(f"ELA computation skipped for artifact: {e}")
        return {"ela_heatmap_data_url": None, "ela_stats": None}


def analyze_image_forensics(content: bytes, exif: dict) -> dict:
    """Compute complete free local CPU image forensics payload."""
    editor_tags = scan_editor_signatures(content, exif)
    resolution_profile = profile_resolution(content, exif)
    ela = compute_ela_heatmap(content)
    deepfake_signal = analyze_deepfake_signals(content, exif, editor_tags)
    return {
        "ela_heatmap_data_url": ela.get("ela_heatmap_data_url"),
        "ela_stats": ela.get("ela_stats"),
        "editor_tags": editor_tags,
        "resolution_profile": resolution_profile,
        "deepfake_signal": deepfake_signal,
    }


def assess_authenticity(evidence_record, content: bytes = b"") -> list[dict]:
    """Returns a list of {kind, detail, caveat, severity} indicators for one
    Evidence row. Never returns a verdict, a score, or a boolean."""
    indicators: list[dict] = []
    mime = evidence_record.mime_type or ""
    exif = evidence_record.exif or {}
    forensics = getattr(evidence_record, "forensics", None) or {}

    if mime.startswith("image/"):
        if not exif.get("gps_lat") and not exif.get("make") and not exif.get("model"):
            indicators.append({
                "kind": "no_camera_metadata",
                "detail": "No camera make, model, or GPS metadata is present in this image.",
                "caveat": "Messaging platforms routinely strip EXIF data on upload - "
                          "this is common for genuine screenshots too, not just fabricated ones.",
                "severity": "low",
            })

        # Editor software signatures
        editor_tags = forensics.get("editor_tags") or (scan_editor_signatures(content, exif) if content else [])
        if editor_tags:
            indicators.append({
                "kind": "editor_software_signature",
                "detail": f"Image metadata/chunks reference editing software: {', '.join(editor_tags)}.",
                "caveat": "Genuine complainants frequently crop, blur sensitive details, or annotate "
                          "screenshots in Canva/Snapseed/Photoshop before submitting.",
                "severity": "high" if any("Fake" in t for t in editor_tags) else "medium",
            })

        # Resolution & aspect-ratio profiling
        res_prof = forensics.get("resolution_profile") or (profile_resolution(content, exif) if content else {})
        if res_prof.get("resolution_mismatch"):
            indicators.append({
                "kind": "resolution_aspect_anomaly",
                "detail": res_prof.get("reason") or "Image dimensions deviate from standard screen/camera aspect ratios.",
                "caveat": "Manual region screenshots or cropping out unrelated messages routinely produce "
                          "non-standard resolutions without any fabrication.",
                "severity": "low",
            })

        # ELA localized residual check
        ela_stats = forensics.get("ela_stats") or {}
        if ela_stats:
            hotspot = ela_stats.get("hotspot_ratio", 0.0)
            p95 = ela_stats.get("p95_diff", 0.0)
            mean_d = ela_stats.get("mean_diff", 0.0)
            # Flag localized high-variance compression spike (high p95 relative to low mean)
            if (hotspot > 0.08 and mean_d < 8.0) or (p95 > 12.0 and p95 > mean_d * 4.0):
                indicators.append({
                    "kind": "ela_localized_anomaly",
                    "detail": (
                        f"ELA detected localized compression variance (p95={p95:.1f}, mean={mean_d:.1f}, "
                        f"hotspot={hotspot * 100:.1f}%)."
                    ),
                    "caveat": "Social media recompression (WhatsApp/Telegram), dark-mode UI text borders, "
                              "and PNG-to-JPEG conversion commonly trigger localized ELA residuals.",
                    "severity": "medium",
                })

        # Deepfake / AI-Image indicator (signal with caveat, never a verdict)
        df_sig = forensics.get("deepfake_signal") or (
            analyze_deepfake_signals(content, exif, editor_tags) if content else {}
        )
        if df_sig.get("signals_observed"):
            indicators.append({
                "kind": "ai_generated_or_deepfake_signal",
                "detail": (
                    f"AI-image / deepfake signal ({df_sig.get('signal_level', 'low')}): "
                    + " ".join(df_sig["signals_observed"])
                ),
                "caveat": df_sig.get("caveat") or (
                    "This is a forensic signal, not a verdict. Computational smartphone photography "
                    "and messaging compression can produce similar artifacts."
                ),
                "severity": "high" if df_sig.get("signal_level") == "elevated" else "medium",
            })

    # PDF / Word Document Forensics indicators
    doc_f = forensics.get("document") or {}
    if doc_f:
        sus_tools = doc_f.get("suspicious_tools") or []
        eh = doc_f.get("edit_history") or {}
        if sus_tools:
            indicators.append({
                "kind": "doc_metadata_tool_signature",
                "detail": f"Document metadata references editing/re-export tool(s): {', '.join(sus_tools)}.",
                "caveat": "Legitimate senders frequently convert invoices or statements using PDF utilities or office suites.",
                "severity": "medium",
            })
        if eh.get("incremental_updates", 0) > 0 or (eh.get("mod_after_create_seconds") or 0) > 300:
            indicators.append({
                "kind": "pdf_incremental_edits",
                "detail": (
                    f"PDF contains {eh.get('incremental_updates', 0)} incremental update(s) after initial creation"
                    + (f" (modified {eh['mod_after_create_seconds']}s after creation)." if eh.get("mod_after_create_seconds") else ".")
                ),
                "caveat": "Adding a digital signature, filling a form, or saving annotations legitimately appends incremental PDF updates.",
                "severity": "medium",
            })
        if eh.get("creator_modifier_mismatch") or eh.get("tracked_insertions", 0) > 0 or eh.get("tracked_deletions", 0) > 0:
            indicators.append({
                "kind": "docx_revision_history",
                "detail": (
                    f"Word document revision history shows creator/modifier mismatch={bool(eh.get('creator_modifier_mismatch'))}, "
                    f"tracked changes (+{eh.get('tracked_insertions', 0)}/-{eh.get('tracked_deletions', 0)}), "
                    f"RSID sessions={eh.get('rsid_session_count', 0)}."
                ),
                "caveat": "Collaborative drafting or template reuse commonly leaves multiple RSIDs and a different lastModifiedBy author.",
                "severity": "medium",
            })
        font_anomalies = (doc_f.get("fonts") or {}).get("anomalies") or []
        if font_anomalies:
            indicators.append({
                "kind": "doc_font_anomaly",
                "detail": " ".join(font_anomalies),
                "caveat": "Embedded regional language glyphs or copy-pasted boilerplate can introduce extra font subsets without tampering.",
                "severity": "high" if (doc_f.get("fonts") or {}).get("duplicate_subset_fonts") else "medium",
            })

    # Audio / Voice Forensics indicators
    audio_f = forensics.get("audio") or {}
    if audio_f and audio_f.get("editor_or_synth_tags"):
        indicators.append({
            "kind": "audio_editor_or_synth_tag",
            "detail": f"Audio header/container references encoder or voice tool(s): {', '.join(audio_f['editor_or_synth_tags'])}.",
            "caveat": "Noise-reduction exports, format transcoding, or screen-recorder muxing can embed encoder tags in genuine recordings.",
            "severity": "medium",
        })

    claimed_at = getattr(evidence_record, "claimed_at", None)
    sealed_at = getattr(evidence_record, "created_at", None)
    if claimed_at and sealed_at:
        gap = abs((sealed_at - claimed_at).total_seconds())
        if gap > timedelta(days=1).total_seconds():
            days = round(gap / 86400, 1)
            indicators.append({
                "kind": "sealed_long_after_claimed",
                "detail": f"Sealed {days} days after the claimed date of the underlying event.",
                "caveat": "Delayed reporting is extremely common for genuine victims and does "
                          "not, by itself, indicate fabrication.",
                "severity": "medium" if days > 14 else "low",
            })

    exif_dt = exif.get("datetime")
    if exif_dt and claimed_at:
        try:
            embedded = datetime.strptime(exif_dt, "%Y:%m:%d %H:%M:%S").replace(
                tzinfo=claimed_at.tzinfo
            )
            gap = abs((embedded - claimed_at).total_seconds())
            if gap > timedelta(days=1).total_seconds():
                indicators.append({
                    "kind": "metadata_claim_mismatch",
                    "detail": "The file's own embedded date differs from the claimed date by "
                              f"more than a day ({round(gap / 86400, 1)} days).",
                    "caveat": "Re-saving, forwarding, or transferring a file can rewrite its "
                              "embedded timestamp without any intent to deceive.",
                    "severity": "high",
                })
        except (ValueError, TypeError):
            pass

    return indicators

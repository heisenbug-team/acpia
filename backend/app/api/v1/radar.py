"""Public Scam-Pattern Radar API — anonymised, country-level trends from sealed reports.

Privacy guarantee:
- Queries ONLY aggregate counts, country codes, modules, path_taken, timestamps,
  and artifact MIME categories.
- Never returns statements, emails, phone numbers, filenames, SHA-256 hashes, or
  VER-XXXX reference codes.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.jurisdictions import get_jurisdiction
from app.database import get_db
from app.models.seal import SealedArtifact, SealedReport

router = APIRouter(prefix="/radar", tags=["Radar"])

_MODULE_LABELS = {
    "guard": "Coercion & Impersonation Scam (GUARD)",
    "fair": "Two-Party Blind Dispute (FAIR)",
    "trace": "Payment & Financial Fraud (TRACE)",
    "civic": "Housing, Rental & Civic Scam (CIVIC)",
}


def _classify_modality(mime_type: str | None, filename: str | None) -> str:
    m = (mime_type or "").lower()
    f = (filename or "").lower()
    if m.startswith("audio/") or f.endswith((".wav", ".mp3", ".m4a", ".ogg", ".opus", ".webm", ".aac", ".flac")):
        return "Voice & Audio Recordings"
    if m == "application/pdf" or f.endswith((".pdf", ".docx", ".doc")):
        return "PDF & Word Documents"
    if m.startswith("image/") or f.endswith((".png", ".jpg", ".jpeg", ".webp", ".gif")):
        return "Screenshots & Images"
    if m == "text/csv" or m == "application/csv" or f.endswith(".csv"):
        return "Bank / PayNow CSV Ledgers"
    if m == "message/rfc822" or f.endswith(".eml"):
        return "Signed Emails (.eml)"
    if m.startswith("text/") or m == "application/json" or f.endswith((".txt", ".json")):
        return "Full Chat Exports (.txt / .json)"
    return "Other Digital Artifacts"


@router.get("/summary")
async def get_scam_radar_summary(
    country: Optional[str] = Query(None, description="Optional ISO country filter (e.g. SG, GB)"),
    days: int = Query(90, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
):
    """Return anonymised, country-level scam-pattern radar metrics built from sealed reports."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    q = select(SealedReport).where(SealedReport.sealed_at >= cutoff)
    country_filter = country.strip().upper() if country and country.strip().upper() not in ("ALL", "GLOBAL", "") else None
    if country_filter:
        q = q.where(SealedReport.jurisdiction_code == country_filter)

    reports = (await db.execute(q.order_by(SealedReport.sealed_at.asc()))).scalars().all()
    report_ids = [r.id for r in reports]
    artifacts = []
    if report_ids:
        artifacts = (await db.execute(
            select(SealedArtifact.report_id, SealedArtifact.mime_type, SealedArtifact.filename)
            .where(SealedArtifact.report_id.in_(report_ids))
        )).all()

    by_country_map: dict[str, dict] = {}
    by_pattern_counts: dict[str, int] = defaultdict(int)
    daily_map: dict[str, dict] = {}
    modality_counts: dict[str, int] = defaultdict(int)

    for r in reports:
        code = (getattr(r, "jurisdiction_code", None) or "GLOBAL").upper()
        mod = (getattr(r, "module", None) or "guard").lower()
        if mod not in _MODULE_LABELS:
            mod = "guard"

        if code not in by_country_map:
            juris = get_jurisdiction(code)
            by_country_map[code] = {
                "code": code,
                "country_name": juris.country_name,
                "count": 0,
                "modules": {"guard": 0, "fair": 0, "trace": 0, "civic": 0},
            }
        by_country_map[code]["count"] += 1
        by_country_map[code]["modules"][mod] += 1

        if r.path_taken == "illegal_material":
            by_pattern_counts["Zero-Storage Sensitive Material Escalation"] += 1
        else:
            by_pattern_counts[_MODULE_LABELS[mod]] += 1

        day_key = r.sealed_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        if day_key not in daily_map:
            daily_map[day_key] = {"date": day_key, "total": 0, "guard": 0, "fair": 0, "trace": 0, "civic": 0}
        daily_map[day_key]["total"] += 1
        daily_map[day_key][mod] += 1

    for _rid, mime, fname in artifacts:
        modality_counts[_classify_modality(mime, fname)] += 1

    by_country = sorted(by_country_map.values(), key=lambda x: x["count"], reverse=True)
    by_scam_pattern = [
        {"pattern": k, "count": v, "share_pct": round((v / len(reports)) * 100, 1) if reports else 0.0}
        for k, v in sorted(by_pattern_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]
    by_modality = [
        {"modality": k, "count": v}
        for k, v in sorted(modality_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]
    daily_trend = [daily_map[k] for k in sorted(daily_map.keys())]

    return {
        "window_days": days,
        "country_filter": country_filter or "ALL",
        "total_sealed_reports": len(reports),
        "total_sealed_artifacts": len(artifacts),
        "active_countries": len([c for c in by_country if c["code"] != "GLOBAL"]),
        "by_country": by_country,
        "by_scam_pattern": by_scam_pattern,
        "by_artifact_modality": by_modality,
        "daily_trend": daily_trend,
        "privacy_notice": (
            "Anonymised country-level telemetry aggregated strictly from sealed report metadata. "
            "Zero file contents, zero PII, and zero reference codes are exposed."
        ),
    }

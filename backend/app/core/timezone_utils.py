"""
Cross-Border IANA Timezone & Clock-Skew Engine.

Every timestamp is stored in UTC (TIMESTAMPTZ). When parsing local chat exports or
receiving evidence from any country, `source_timezone` (IANA e.g. 'Asia/Singapore')
is validated via Python's built-in `zoneinfo.ZoneInfo`, converted to UTC, and formatted
with dual representations (local + UTC) for investigators and contradiction checks.
"""
from __future__ import annotations

from datetime import datetime, timezone, timedelta
from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def normalize_timezone(tz_name: Optional[str]) -> str:
    """Validate an IANA timezone name; fallback safely to 'UTC'."""
    if not tz_name or not isinstance(tz_name, str):
        return "UTC"
    cleaned = tz_name.strip()
    if not cleaned:
        return "UTC"
    try:
        ZoneInfo(cleaned)
        return cleaned
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return "UTC"


def localize_to_utc(dt: datetime, source_tz: Optional[str] = None) -> datetime:
    """Attach source_tz if dt is naive, then convert to canonical UTC."""
    tz_key = normalize_timezone(source_tz)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=ZoneInfo(tz_key))
    return dt.astimezone(timezone.utc)


def format_dual_timestamp(
    dt: datetime,
    source_tz: Optional[str] = None,
    viewer_tz: Optional[str] = None,
) -> dict:
    """Return canonical UTC plus source/viewer localized representations."""
    utc_dt = localize_to_utc(dt, source_tz)
    src_key = normalize_timezone(source_tz)
    view_key = normalize_timezone(viewer_tz or src_key)

    src_dt = utc_dt.astimezone(ZoneInfo(src_key))
    view_dt = utc_dt.astimezone(ZoneInfo(view_key))

    return {
        "utc": utc_dt.isoformat(),
        "utc_display": utc_dt.strftime("%Y-%m-%d %H:%M UTC"),
        "source_tz": src_key,
        "source_local": src_dt.isoformat(),
        "source_display": src_dt.strftime("%Y-%m-%d %H:%M %Z"),
        "viewer_tz": view_key,
        "viewer_local": view_dt.isoformat(),
        "viewer_display": view_dt.strftime("%Y-%m-%d %H:%M %Z"),
    }


def detect_timezone_offset_candidate(
    claimed_utc: datetime,
    windows_utc: list[tuple[datetime, datetime]],
    margin: timedelta = timedelta(hours=2),
) -> Optional[dict]:
    """
    Check if shifting `claimed_utc` by any common global UTC offset (-12h .. +14h
    including half/quarter offsets like +5.5, +8, +9.5) places it inside a recorded
    activity window. Helps flag innocent timezone confusion instead of false high-severity conflict.
    """
    if not windows_utc:
        return None

    c_utc = localize_to_utc(claimed_utc)
    candidate_offsets_hours = [
        -12, -11, -10, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1,
        1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 9, 9.5, 10, 11, 12, 13, 14,
    ]

    best_match = None
    best_score: tuple[int, float, float] | None = None
    for offset_h in candidate_offsets_hours:
        shifted = c_utc + timedelta(hours=offset_h)
        for w0, w1 in windows_utc:
            w0_u = localize_to_utc(w0)
            w1_u = localize_to_utc(w1)
            in_strict = w0_u <= shifted <= w1_u
            in_margin = (w0_u - margin) <= shifted <= (w1_u + margin)
            if in_margin:
                midpoint = w0_u + (w1_u - w0_u) / 2
                dist_from_mid = abs((shifted - midpoint).total_seconds())
                # Prefer strict interior match first, then closest to window midpoint, then smallest offset
                score = (0 if in_strict else 1, dist_from_mid, abs(offset_h))
                if best_score is None or score < best_score:
                    best_score = score
                    best_match = {
                        "offset_hours": offset_h,
                        "shifted_utc": shifted.isoformat(),
                        "window_start_utc": w0_u.isoformat(),
                        "window_end_utc": w1_u.isoformat(),
                    }
    return best_match

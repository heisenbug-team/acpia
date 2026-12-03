"""Code-switch drift: change in non-English / code-mixed language share across a conversation."""
from dataclasses import dataclass, field
from datetime import datetime
from statistics import mean

from app.lang.detect import detect


@dataclass
class CodeSwitchDrift:
    windows: list[float]        # Code-mix / non-English share per time window
    slope: float                # change in share per window
    delta: float                # last window minus first
    direction: str              # toward_code_mix | toward_english | stable
    confidence: float
    language_tags: list[str] = field(default_factory=list)


def compute_drift(
    messages: list[tuple[datetime, str]],
    window_count: int = 6,
) -> CodeSwitchDrift:
    tag_counts: dict[str, int] = {}
    for _, text in messages:
        for t in detect(text).language_tags:
            tag_counts[t] = tag_counts.get(t, 0) + 1
    top_tags = [k for k, _ in sorted(tag_counts.items(), key=lambda kv: -kv[1])[:5]]

    if len(messages) < window_count * 2:
        return CodeSwitchDrift([], 0.0, 0.0, "stable", 0.0, top_tags)

    ordered = sorted(messages, key=lambda m: m[0])
    size = len(ordered) // window_count

    windows: list[float] = []
    for i in range(window_count):
        chunk = ordered[i * size : (i + 1) * size]
        shares = [detect(text).code_mix_share for _, text in chunk]
        windows.append(round(mean(shares), 4) if shares else 0.0)

    n = len(windows)
    xbar, ybar = (n - 1) / 2, mean(windows)
    num = sum((i - xbar) * (y - ybar) for i, y in enumerate(windows))
    den = sum((i - xbar) ** 2 for i in range(n))
    slope = num / den if den else 0.0
    slope = max(-99.0, min(99.0, slope))
    delta = max(-99.0, min(99.0, windows[-1] - windows[0]))

    direction = (
        "toward_code_mix"
        if delta > 0.12
        else "toward_english"
        if delta < -0.12
        else "stable"
    )

    confidence = min(0.85, abs(delta) * 1.6 + min(len(ordered) / 200, 0.30))
    return CodeSwitchDrift(
        windows=windows,
        slope=round(slope, 3),
        delta=round(delta, 3),
        direction=direction,
        confidence=round(confidence, 3),
        language_tags=top_tags,
    )

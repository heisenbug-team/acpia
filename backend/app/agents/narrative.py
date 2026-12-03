"""
Narrative Agent — Multi-Format Ingestion, Global Timezone Normalization,
4-Module Behavioural Stage Classification (GUARD, FAIR, TRACE, CIVIC), and
Global Code-Mixed Language Drift.
"""
from __future__ import annotations

import csv
import email as py_email
from email import policy as email_policy
from email.utils import parsedate_to_datetime
import io
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Callable, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.link import IdentityBuilder
from app.agents.openrouter import chat_json
from app.core.timezone_utils import localize_to_utc, normalize_timezone
from app.lang.detect import detect
from app.lang.drift import compute_drift
from app.models.conversation import Message
from app.models.lead import Lead
from app.services import storage

log = logging.getLogger(__name__)

# ── 4-Module Stage Taxonomies ─────────────────────────────────────────────────

MODULE_STAGES: dict[str, list[str]] = {
    "guard": [
        "none", "rapport_building", "trust_exclusivity", "dependency",
        "isolation", "desensitization", "solicitation",
    ],
    "fair": [
        "none", "boundary_testing", "gaslighting", "intimidation",
        "defamation_claim", "retaliation", "coercion",
    ],
    "trace": [
        "none", "trust_hook", "authority_impersonation", "urgency_pressure",
        "credential_harvest", "payment_diversion", "extortion_demand",
    ],
    "civic": [
        "none", "listing_representation", "off_platform_move", "deposit_request",
        "delivery_delay", "evasion_ghosting", "breach_notice",
    ],
}

_STAGE_KEYWORDS: dict[str, dict[str, tuple[str, ...]]] = {
    "guard": {
        "rapport_building": ("how are you", "friend", "special", "cool", "cute", "nice"),
        "trust_exclusivity": ("trust me", "only us", "just between us", "our secret", "special bond"),
        "dependency": ("rely on me", "only one who cares", "gift", "top up", "buy you"),
        "isolation": ("don't tell", "dont tell", "parents", "delete this", "hide", "block them"),
        "desensitization": ("normal", "everyone does", "show me", "pic", "photo", "video call"),
        "solicitation": ("meet alone", "come over", "send pic", "address", "hotel", "tonight"),
    },
    "fair": {
        "boundary_testing": ("late night", "personal", "why ignore", "alone"),
        "gaslighting": ("you imagined", "crazy", "never happened", "your fault", "making it up"),
        "intimidation": ("regret", "watch out", "ruin your", "career", "report you", "warning"),
        "defamation_claim": ("posted", "rumor", "screenshot", "everyone knows", "lies"),
        "retaliation": ("fired", "terminated", "demoted", "blacklist", "punish"),
        "coercion": ("unless you", "if you don't", "do this or", "comply", "force"),
    },
    "trace": {
        "trust_hook": ("investment", "guaranteed", "returns", "verified", "official", "profit"),
        "authority_impersonation": ("mas", "police", "spf", "bank", "court", "customs", "officer", "officer id"),
        "urgency_pressure": ("urgent", "immediately", "within 1 hour", "expire", "frozen", "suspended"),
        "credential_harvest": ("otp", "pin", "password", "singpass", "login", "verify link"),
        "payment_diversion": ("paynow", "transfer", "wire", "upi", "usdt", "btc", "account number", "iban"),
        "extortion_demand": ("pay or", "release", "leak", "ransom", "bail", "fine"),
    },
    "civic": {
        "listing_representation": ("available", "brand new", "mint", "receipt", "viewing", "unit"),
        "off_platform_move": ("whatsapp me", "telegram", "outside carousell", "direct transfer"),
        "deposit_request": ("deposit", "booking fee", "reserve", "advance", "chope"),
        "delivery_delay": ("tomorrow", "courier", "stuck", "customs", "next week", "delay"),
        "evasion_ghosting": ("busy", "no refund", "stop messaging", "blocked"),
        "breach_notice": ("police report", "tribunal", "small claims", "breach", "refund now"),
    },
}


def build_stage_schema(module: str) -> dict:
    stages = MODULE_STAGES.get(module, MODULE_STAGES["guard"])
    return {
        "type": "object",
        "properties": {
            "stage": {"type": "string", "enum": stages},
            "confidence": {"type": "number", "minimum": 0, "maximum": 1},
            "evidence_span": {"type": "string"},
        },
        "required": ["stage", "confidence", "evidence_span"],
    }


def build_stage_prompt(module: str) -> str:
    stages = ", ".join(MODULE_STAGES.get(module, MODULE_STAGES["guard"]))
    return f"""You classify messages in a VERITAS Global ({module.upper()} module) investigation into behavioural stages.
You are an assistive triage tool; your output is a lead for a human investigator, never a finding.

Input may be in ANY global language or code-mixed dialect — including English, Singlish (lah/leh/lor/meh/sia/walao),
Mandarin Chinese (ZH), Malay (MS), Tamil / Tanglish (TA), Hindi / Hinglish (HI), Spanish (ES), or Arabic (AR).

Allowed stage labels for this module: [{stages}].
Classify the FINAL message using the surrounding messages as context.
Return the stage label, a confidence between 0 and 1, and a line-range pointer (e.g. L12) to the span.
Do not quote, translate, paraphrase, or reproduce message content in any field."""


def _heuristic_stage(text: str, module: str) -> tuple[str, float]:
    lower = (text or "").lower()
    mapping = _STAGE_KEYWORDS.get(module, _STAGE_KEYWORDS["guard"])
    for stage in reversed(MODULE_STAGES.get(module, MODULE_STAGES["guard"])):
        if stage == "none":
            continue
        kws = mapping.get(stage, ())
        if any(k in lower for k in kws):
            return stage, 0.62
    return "none", 0.55


class ParsedMessage:
    def __init__(self, idx: int, sender: str, sent_at: datetime, text: str, line_num: int):
        self.idx = idx
        self.sender = sender
        self.sent_at = sent_at
        self.text = text
        self.line_num = line_num
        self.language = "en"
        self.tamil_share = 0.0
        self.language_tags: list[str] = ["EN"]
        self.stage = "none"
        self.stage_conf = 0.0
        self.evidence_span = f"L{line_num}"


def _parse_dt_flexible(date_str: str, time_str: str, source_timezone: str) -> datetime:
    dt_str = f"{date_str.strip()} {time_str.strip()}".replace(",", "")
    dt_str = re.sub(r"\s+", " ", dt_str)
    # Normalize lowercase am/pm
    dt_str = re.sub(r"\b(am|pm)\b", lambda m: m.group(1).upper(), dt_str, flags=re.IGNORECASE)
    formats = [
        "%d/%m/%Y %H:%M",
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%y %H:%M",
        "%d/%m/%y %H:%M:%S",
        "%d/%m/%Y %I:%M %p",
        "%d/%m/%Y %I:%M:%S %p",
        "%d/%m/%y %I:%M %p",
        "%d/%m/%y %I:%M:%S %p",
        "%m/%d/%Y %I:%M %p",
        "%m/%d/%y %I:%M %p",
        "%m/%d/%Y %H:%M",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d %H:%M:%S",
    ]
    for fmt in formats:
        try:
            naive = datetime.strptime(dt_str, fmt)
            return localize_to_utc(naive, source_timezone)
        except ValueError:
            continue
    return datetime.now(timezone.utc)


def _parse_iso_dt(raw: str, source_timezone: str) -> datetime:
    try:
        cleaned = raw.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        return localize_to_utc(dt, source_timezone)
    except Exception:
        return datetime.now(timezone.utc)


def _parse_whatsapp_export(text: str, source_timezone: str = "UTC") -> list[ParsedMessage]:
    # Supports iOS `[DD/MM/YY, HH:MM:SS AM] Sender: msg`, Android `DD/MM/YYYY, HH:MM - Sender: msg`, ISO `YYYY-MM-DD HH:MM - Sender: msg`
    pattern = re.compile(
        r"^[\u200e\u200f]*\[?(\d{1,4}[-/]\d{1,2}[-/]\d{2,4})[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)\]?(?:\s*[-–]\s*|\s+)([^:]+?):\s*(.*)$"
    )
    messages: list[ParsedMessage] = []
    for i, raw_line in enumerate(text.splitlines()):
        line = raw_line.strip()
        m = pattern.match(line)
        if m:
            date_str, time_str, sender, content = m.groups()
            dt = _parse_dt_flexible(date_str, time_str, source_timezone)
            messages.append(ParsedMessage(len(messages), sender.strip(), dt, content.strip(), i + 1))
    return messages


def _parse_telegram_json(data: dict, source_timezone: str = "UTC") -> list[ParsedMessage]:
    raw_msgs = data.get("messages") or []
    messages: list[ParsedMessage] = []
    for i, item in enumerate(raw_msgs):
        if not isinstance(item, dict) or item.get("type") not in (None, "message"):
            continue
        sender = item.get("from") or item.get("actor") or "Unknown"
        raw_text = item.get("text", "")
        if isinstance(raw_text, list):
            parts = [p.get("text", "") if isinstance(p, dict) else str(p) for p in raw_text]
            txt = "".join(parts)
        else:
            txt = str(raw_text or "")
        if not txt.strip():
            continue
        dt_raw = item.get("date") or ""
        dt = _parse_iso_dt(dt_raw, source_timezone) if dt_raw else datetime.now(timezone.utc)
        messages.append(ParsedMessage(len(messages), str(sender).strip(), dt, txt.strip(), i + 1))
    return messages


def _parse_discord_json(data, source_timezone: str = "UTC") -> list[ParsedMessage]:
    raw_msgs = data.get("messages") if isinstance(data, dict) else (data if isinstance(data, list) else [])
    messages: list[ParsedMessage] = []
    for i, item in enumerate(raw_msgs or []):
        if not isinstance(item, dict):
            continue
        author = item.get("author")
        if isinstance(author, dict):
            sender = author.get("nickname") or author.get("name") or author.get("username") or "Unknown"
        else:
            sender = str(author or item.get("username") or "Unknown")
        txt = str(item.get("content") or "").strip()
        if not txt:
            continue
        dt_raw = item.get("timestamp") or item.get("created_at") or ""
        dt = _parse_iso_dt(dt_raw, source_timezone) if dt_raw else datetime.now(timezone.utc)
        messages.append(ParsedMessage(len(messages), sender.strip(), dt, txt, i + 1))
    return messages


def _parse_eml_bytes(content: bytes, source_timezone: str = "UTC") -> tuple[list[ParsedMessage], dict]:
    msg = py_email.message_from_bytes(content, policy=email_policy.default)
    sender = str(msg.get("From") or "Unknown Sender")
    recipient = str(msg.get("To") or "Unknown Recipient")
    subject = str(msg.get("Subject") or "")
    date_hdr = msg.get("Date")
    try:
        dt = parsedate_to_datetime(date_hdr) if date_hdr else datetime.now(timezone.utc)
        dt = localize_to_utc(dt, source_timezone)
    except Exception:
        dt = datetime.now(timezone.utc)

    body_parts: list[str] = []
    if msg.is_multipart():
        for part in msg.walk():
            if part.get_content_type() == "text/plain":
                try:
                    body_parts.append(part.get_content())
                except Exception:
                    pass
    else:
        try:
            body_parts.append(msg.get_content())
        except Exception:
            pass
    body = f"Subject: {subject}\n" + "\n".join(str(b) for b in body_parts)
    dkim_present = bool(msg.get("DKIM-Signature"))
    auth_results = str(msg.get("Authentication-Results") or "")
    meta = {
        "from": sender,
        "to": recipient,
        "subject": subject,
        "message_id": str(msg.get("Message-ID") or ""),
        "dkim_present": dkim_present,
        "spf_pass": "spf=pass" in auth_results.lower(),
    }
    return [ParsedMessage(0, sender, dt, body.strip()[:4000], 1)], meta


def _parse_payment_csv(text: str, source_timezone: str = "UTC") -> tuple[list[ParsedMessage], list[dict]]:
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        return [], []
    fields = {f.lower().strip(): f for f in reader.fieldnames}

    def _pick(*candidates: str) -> Optional[str]:
        for c in candidates:
            for k, orig in fields.items():
                if c in k:
                    return orig
        return None

    date_col = _pick("date", "time", "timestamp", "created")
    amt_col = _pick("amount", "amt", "value", "debit", "credit", "total")
    curr_col = _pick("currency", "curr", "ccy")
    party_col = _pick("counterparty", "recipient", "sender", "merchant", "party", "name", "description", "reference")

    messages: list[ParsedMessage] = []
    transactions: list[dict] = []

    for i, row in enumerate(reader):
        raw_amt = str(row.get(amt_col, "") if amt_col else "").replace(",", "").replace("$", "").strip()
        try:
            amt = abs(float(re.sub(r"[^\d.-]", "", raw_amt))) if raw_amt else 0.0
        except ValueError:
            amt = 0.0
        curr = str(row.get(curr_col, "SGD") if curr_col else "SGD").strip().upper() or "SGD"
        party = str(row.get(party_col, "Payment Record") if party_col else "Payment Record").strip()
        raw_date = str(row.get(date_col, "") if date_col else "").strip()

        dt = datetime.now(timezone.utc)
        if raw_date:
            if "T" in raw_date or re.match(r"\d{4}-\d{2}-\d{2}", raw_date):
                dt = _parse_iso_dt(raw_date, source_timezone) if "T" in raw_date else _parse_dt_flexible(raw_date.split()[0], raw_date.split()[1] if " " in raw_date else "00:00", source_timezone)
            else:
                parts = raw_date.split()
                dt = _parse_dt_flexible(parts[0], parts[1] if len(parts) > 1 else "00:00", source_timezone)

        summary_line = f"Transaction {curr} {amt:,.2f} — {party}"
        transactions.append({
            "date_utc": dt.isoformat(),
            "amount": amt,
            "currency": curr,
            "counterparty": party,
            "raw_row": {k: v for k, v in row.items() if k},
        })
        messages.append(ParsedMessage(len(messages), party or "Bank Ledger", dt, summary_line, i + 2))

    return messages, transactions


def parse_evidence_messages(
    content: bytes,
    filename: str = "",
    mime_type: str = "",
    source_timezone: str = "UTC",
) -> tuple[str, list[ParsedMessage], list[dict], dict]:
    """
    Auto-detect and parse WhatsApp, Telegram JSON, Discord JSON, .eml, or Payment CSV.
    Returns (platform, parsed_messages, parsed_transactions, extra_metadata).
    """
    tz = normalize_timezone(source_timezone)
    lower = (filename or "").lower()
    text = content.decode("utf-8", errors="ignore")

    if lower.endswith(".eml") or mime_type == "message/rfc822":
        msgs, meta = _parse_eml_bytes(content, tz)
        return "email_eml", msgs, [], meta

    if lower.endswith(".csv") or mime_type in ("text/csv", "application/csv"):
        msgs, txns = _parse_payment_csv(text, tz)
        if msgs:
            return "payment_csv", msgs, txns, {"transaction_count": len(txns)}

    if lower.endswith(".json") or mime_type == "application/json" or text.lstrip().startswith(("{", "[")):
        try:
            data = json.loads(text)
            if isinstance(data, dict) and ("messages" in data) and (
                "name" in data or "type" in data or any(isinstance(m.get("text"), (str, list)) and "date" in m for m in (data.get("messages") or [])[:3] if isinstance(m, dict))
            ):
                msgs = _parse_telegram_json(data, tz)
                if msgs:
                    return "telegram_json", msgs, [], {}
            msgs = _parse_discord_json(data, tz)
            if msgs:
                return "discord_json", msgs, [], {}
        except Exception:
            pass

    wa_msgs = _parse_whatsapp_export(text, tz)
    if wa_msgs:
        return "whatsapp", wa_msgs, [], {}

    return "unknown", [], [], {}


def format_window(messages: list[ParsedMessage], current_idx: int, back: int = 5) -> str:
    start = max(0, current_idx - back)
    window = messages[start : current_idx + 1]
    lines = [f"Line {m.line_num}: [{m.sender}] {m.text}" for m in window]
    return "\n".join(lines)


class Trajectory:
    def __init__(self, slope: float, drift_ratio: float):
        self.slope = slope
        self.drift_ratio = drift_ratio


def compute_trajectory(messages: list[ParsedMessage], module: str = "guard") -> Trajectory:
    stages = MODULE_STAGES.get(module, MODULE_STAGES["guard"])
    weight_map = {s: idx for idx, s in enumerate(stages)}
    weighted = [(m.sent_at, weight_map.get(getattr(m, "stage", "none"), 0)) for m in messages]
    if len(weighted) < 2:
        return Trajectory(0.0, 0.0)

    t0 = weighted[0][0]
    xs = [(t - t0).total_seconds() / 86400 for t, _ in weighted]
    ys = [w for _, w in weighted]
    n = len(xs)
    xbar, ybar = sum(xs) / n, sum(ys) / n
    num = sum((x - xbar) * (y - ybar) for x, y in zip(xs, ys))
    den = sum((x - xbar) ** 2 for x in xs)
    slope = num / den if den else 0.0
    slope = max(-99.0, min(99.0, slope))

    early = ys[: max(1, n // 3)]
    late = ys[-max(1, n // 3) :]
    early_avg = sum(early) / len(early)
    late_avg = sum(late) / len(late)
    drift_ratio = (late_avg / early_avg) if early_avg > 0 else (1.0 if late_avg == 0 else 2.0)

    return Trajectory(round(slope, 3), round(min(drift_ratio, 9.99), 3))


async def create_lead(
    db: AsyncSession, case_id: uuid.UUID, kind: str, summary: str,
    confidence: float, confidence_ci: float, signals: dict, source_ids: list,
):
    lead = Lead(
        case_id=case_id, kind=kind, summary=summary,
        confidence=confidence, confidence_ci=confidence_ci,
        signals=signals, source_ids=source_ids, status="proposed",
    )
    db.add(lead)


async def narrative_agent(
    convo,
    emit: Callable,
    storage_path: str,
    db: AsyncSession,
    identity_builder: Optional[IdentityBuilder] = None,
    device_tag: Optional[str] = None,
    source_timezone: str = "UTC",
    module: str = "guard",
    filename: str = "",
    mime_type: str = "",
) -> None:
    try:
        content = await storage.fetch_bytes(storage_path)
    except Exception as e:
        log.error(f"Could not read conversation file: {e}")
        return

    tz = normalize_timezone(getattr(convo, "source_timezone", None) or source_timezone)
    mod = (getattr(convo, "module", None) or module or "guard").lower()
    if mod not in MODULE_STAGES:
        mod = "guard"

    platform, messages, transactions, extra_meta = parse_evidence_messages(
        content, filename=filename, mime_type=mime_type, source_timezone=tz
    )
    if not messages:
        return

    convo.platform = platform
    convo.source_timezone = tz
    convo.module = mod

    stage_schema = build_stage_schema(mod)
    stage_prompt = build_stage_prompt(mod)

    for i, msg in enumerate(messages):
        prof = detect(msg.text)
        msg.language = prof.language.value
        msg.tamil_share = prof.code_mix_share
        msg.language_tags = list(prof.language_tags)

        window = format_window(messages, i, back=5)
        try:
            result = await chat_json(stage_prompt, window, stage_schema)
            msg.stage = result.get("stage", "none")
            msg.stage_conf = float(result.get("confidence", 0.0))
            msg.evidence_span = result.get("evidence_span", f"L{msg.line_num}")
        except Exception as e:
            log.debug(f"LLM stage classification unavailable, using heuristic fallback: {e}")
            msg.stage, msg.stage_conf = _heuristic_stage(msg.text, mod)
            msg.evidence_span = f"L{msg.line_num}"

        db.add(Message(
            conversation_id=convo.id, idx=msg.idx, sender=msg.sender, sent_at=msg.sent_at,
            char_count=len(msg.text), stage=msg.stage, stage_conf=msg.stage_conf,
            evidence_span=msg.evidence_span, language=msg.language, tamil_share=msg.tamil_share,
            source_timezone=tz, language_tags=msg.language_tags,
        ))

        if identity_builder is not None:
            identity_builder.add_message(msg.sender, msg.text, msg.sent_at, convo.evidence_id, device_tag)

        await emit("narrative.stage_classified", {
            "conversation_id": str(convo.id),
            "module": mod,
            "idx": i,
            "stage": msg.stage,
            "confidence": msg.stage_conf,
            "language": msg.language,
            "language_tags": msg.language_tags,
            "tamil_share": round(prof.code_mix_share, 3),
            "sent_at": msg.sent_at.isoformat(),
            "source_timezone": tz,
        })

    trajectory = compute_trajectory(messages, mod)
    drift = compute_drift([(m.sent_at, m.text) for m in messages])

    convo.message_count = len(messages)
    convo.first_at = messages[0].sent_at
    convo.last_at = messages[-1].sent_at
    convo.trajectory = trajectory.slope
    convo.drift_ratio = trajectory.drift_ratio
    convo.code_switch_slope = drift.slope
    convo.code_switch_delta = drift.delta
    convo.code_switch_direction = drift.direction
    convo.dominant_language = drift.language_tags[0] if drift.language_tags else "EN"
    convo.language_profile = {
        "windows": drift.windows,
        "confidence": drift.confidence,
        "language_tags": drift.language_tags,
        "source_timezone": tz,
        "module": mod,
        "platform": platform,
        "transactions": transactions[:50],
        "extra_meta": extra_meta,
    }
    convo.participants = sorted({m.sender for m in messages})

    await emit("narrative.trajectory_computed", {
        "conversation_id": str(convo.id),
        "module": mod,
        "platform": platform,
        "source_timezone": tz,
        "slope": trajectory.slope,
        "drift_ratio": trajectory.drift_ratio,
        "code_switch": {
            "windows": drift.windows, "slope": drift.slope,
            "delta": drift.delta, "direction": drift.direction,
            "confidence": drift.confidence,
            "language_tags": drift.language_tags,
        },
    })

    if drift.direction in ("toward_code_mix", "toward_tamil") and drift.delta > 0.20:
        await create_lead(
            db=db, case_id=convo.case_id, kind="code_switch_drift",
            summary=(
                f"Code-mixed / local language share ({', '.join(drift.language_tags) or 'multilingual'}) "
                f"shifted by {drift.delta:+.2f} across {platform} thread"
            ),
            confidence=drift.confidence, confidence_ci=0.12,
            signals={
                "code_switch_delta": drift.delta,
                "windows": drift.windows,
                "language_tags": drift.language_tags,
            },
            source_ids=[convo.evidence_id],
        )

    if trajectory.slope > 0.4 and len(messages) >= 6:
        await create_lead(
            db=db, case_id=convo.case_id, kind=f"{mod}_escalation",
            summary=(
                f"[{mod.upper()}] Behavioural escalation trajectory rises at {trajectory.slope:.2f} "
                f"stage-points/day across {len(messages)} messages ({platform})"
            ),
            confidence=min(0.85, round(trajectory.slope / 3, 3)), confidence_ci=0.15,
            signals={
                "module": mod, "slope": trajectory.slope,
                "drift_ratio": trajectory.drift_ratio, "message_count": len(messages),
            },
            source_ids=[convo.evidence_id],
        )

"""Contradiction Agent — impartial cross-submission conflict detection (VERITAS §8).

Implements all 5 impartial contradiction detectors across Complainant and Respondent
submissions (no concept of "sides", every conflict ships with an explicit caveat):
1. `device_activity_conflict`: Timezone-normalized activity window conflict +
   timezone-mismatch candidate flagging + dual UTC/local timestamps.
2. `cross_party_sequence_diff`: Side-by-side comparison of chat exports from
   opposite sides to detect missing, inserted, or edited messages.
3. `financial_claim_mismatch`: Multi-currency FX-normalized comparison between
   financial claims in statements/OCR and submitted PayNow/Bank CSV records.
4. `shared_artifact_across_sides`: Byte-identical SHA-256 submitted by opposite sides.
5. `ai_semantic_contradiction`: PII-scrubbed LLM semantic contradiction comparison
   with deterministic heuristic fallback if LLM is offline/rate-limited.
"""
from __future__ import annotations

import logging
import re
from datetime import timedelta
from difflib import SequenceMatcher
from itertools import combinations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.narrative import parse_evidence_messages
from app.agents.openrouter import chat_json, redact_pii
from app.core.currency import convert_amount, extract_monetary_claims, get_fx_rates
from app.core.jurisdictions import get_jurisdiction
from app.core.timezone_utils import (
    detect_timezone_offset_candidate,
    format_dual_timestamp,
    localize_to_utc,
    normalize_timezone,
)
from app.models.case import Case
from app.models.contradiction import Contradiction
from app.models.conversation import Conversation
from app.models.dispute import DisputeCode
from app.models.evidence import Evidence
from app.models.seal import SealedReport
from app.services import storage

log = logging.getLogger(__name__)

_ACTIVITY_MARGIN = timedelta(hours=12)

_SEMANTIC_SCHEMA = {
    "type": "object",
    "properties": {
        "has_conflict": {"type": "boolean"},
        "summary": {"type": "string"},
        "complainant_claim": {"type": "string"},
        "respondent_claim": {"type": "string"},
        "severity": {"type": "string", "enum": ["high", "medium", "low"]},
        "confidence": {"type": "number", "minimum": 0, "maximum": 1},
        "caveat": {"type": "string"},
    },
    "required": [
        "has_conflict", "summary", "complainant_claim",
        "respondent_claim", "severity", "confidence", "caveat",
    ],
}


def _normalize_msg_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


async def _detect_cross_party_sequence_diff(
    case_id,
    by_role: dict[str, list[Evidence]],
) -> list[Contradiction]:
    """Detector 2: Compare parsed conversation exports from complainant vs respondent."""
    out: list[Contradiction] = []
    comp_chats = [e for e in by_role["complainant"] if e.storage_path and (
        (e.mime_type or "").startswith("text/") or e.filename.lower().endswith((".txt", ".json"))
    )]
    resp_chats = [e for e in by_role["respondent"] if e.storage_path and (
        (e.mime_type or "").startswith("text/") or e.filename.lower().endswith((".txt", ".json"))
    )]
    if not comp_chats or not resp_chats:
        return out

    async def _load_msgs(ev: Evidence):
        try:
            raw = await storage.fetch_bytes(ev.storage_path)
            tz = normalize_timezone(getattr(ev, "source_timezone", None))
            platform, msgs, _, _ = parse_evidence_messages(raw, ev.filename, ev.mime_type or "", tz)
            return platform, msgs
        except Exception:
            return "unknown", []

    for c_ev in comp_chats:
        c_plat, c_msgs = await _load_msgs(c_ev)
        if not c_msgs:
            continue
        for r_ev in resp_chats:
            r_plat, r_msgs = await _load_msgs(r_ev)
            if not r_msgs:
                continue

            c_norm = [f"{m.sender.lower()}:{_normalize_msg_text(m.text)}" for m in c_msgs]
            r_norm = [f"{m.sender.lower()}:{_normalize_msg_text(m.text)}" for m in r_msgs]

            sm = SequenceMatcher(None, c_norm, r_norm)
            if sm.ratio() < 0.25 or sm.ratio() > 0.999:
                # Either completely unrelated chats or byte-for-byte identical message sequences
                continue

            diff_items: list[dict] = []
            missing_in_resp = 0
            missing_in_comp = 0
            edited_count = 0

            for tag, i1, i2, j1, j2 in sm.get_opcodes():
                if tag == "equal":
                    continue
                elif tag == "delete":
                    for k in range(i1, i2):
                        missing_in_resp += 1
                        m = c_msgs[k]
                        scrubbed, _ = redact_pii(m.text[:140])
                        diff_items.append({
                            "status": "missing_in_respondent",
                            "sender": m.sender,
                            "timestamp_utc": m.sent_at.isoformat(),
                            "complainant_preview": scrubbed,
                            "respondent_preview": None,
                        })
                elif tag == "insert":
                    for k in range(j1, j2):
                        missing_in_comp += 1
                        m = r_msgs[k]
                        scrubbed, _ = redact_pii(m.text[:140])
                        diff_items.append({
                            "status": "missing_in_complainant",
                            "sender": m.sender,
                            "timestamp_utc": m.sent_at.isoformat(),
                            "complainant_preview": None,
                            "respondent_preview": scrubbed,
                        })
                elif tag == "replace":
                    span_len = max(i2 - i1, j2 - j1)
                    for off in range(span_len):
                        cm = c_msgs[i1 + off] if i1 + off < i2 else None
                        rm = r_msgs[j1 + off] if j1 + off < j2 else None
                        c_prev, _ = redact_pii(cm.text[:140]) if cm else ("", {})
                        r_prev, _ = redact_pii(rm.text[:140]) if rm else ("", {})
                        edited_count += 1
                        diff_items.append({
                            "status": "edited_or_divergent",
                            "sender": (cm or rm).sender,
                            "timestamp_utc": (cm or rm).sent_at.isoformat(),
                            "complainant_preview": c_prev if cm else None,
                            "respondent_preview": r_prev if rm else None,
                        })

            if diff_items:
                out.append(Contradiction(
                    case_id=case_id,
                    kind="cross_party_sequence_diff",
                    summary=(
                        f"Message sequence divergence between {c_ev.filename} (Complainant) and "
                        f"{r_ev.filename} (Respondent): {missing_in_resp} absent from Respondent export, "
                        f"{missing_in_comp} absent from Complainant export, {edited_count} divergent/edited."
                    ),
                    severity="high" if (edited_count > 0 or missing_in_resp + missing_in_comp >= 2) else "medium",
                    confidence=round(min(0.95, 0.65 + (1.0 - sm.ratio()) * 0.3), 3),
                    caveat=(
                        "Participants frequently delete individual messages ('Delete for me'), export "
                        "overlapping date ranges, or capture edits/forwarding before export."
                    ),
                    source_ids=[c_ev.id, r_ev.id],
                    signals={
                        "similarity_ratio": round(sm.ratio(), 3),
                        "complainant_file": c_ev.filename,
                        "respondent_file": r_ev.filename,
                        "complainant_platform": c_plat,
                        "respondent_platform": r_plat,
                        "counts": {
                            "missing_in_respondent": missing_in_resp,
                            "missing_in_complainant": missing_in_comp,
                            "edited": edited_count,
                        },
                        "diff_items": diff_items[:25],
                    },
                ))
    return out


async def _detect_financial_claim_mismatch(
    db: AsyncSession,
    case_id,
    by_role: dict[str, list[Evidence]],
    reports_by_role: dict[str, SealedReport],
    default_currency: str = "USD",
) -> list[Contradiction]:
    """Detector 3: Compare FX-normalized financial claims vs recorded payment logs."""
    out: list[Contradiction] = []
    rates, rate_source = await get_fx_rates()

    async def _collect_side_financials(role: str):
        text_claims = []
        csv_txns = []
        source_ids = []
        report = reports_by_role.get(role)
        if report and report.statement:
            for c in extract_monetary_claims(report.statement, default_currency, rates):
                d = c.to_dict()
                d["source"] = f"statement:{role}"
                text_claims.append(d)

        for ev in by_role[role]:
            source_ids.append(ev.id)
            if ev.ocr_text:
                for c in extract_monetary_claims(ev.ocr_text, default_currency, rates):
                    d = c.to_dict()
                    d["source"] = ev.filename
                    text_claims.append(d)
            if ev.storage_path and (ev.filename.lower().endswith(".csv") or ev.mime_type in ("text/csv", "application/csv")):
                try:
                    raw = await storage.fetch_bytes(ev.storage_path)
                    tz = normalize_timezone(getattr(ev, "source_timezone", None))
                    _, _, txns, _ = parse_evidence_messages(raw, ev.filename, ev.mime_type or "", tz)
                    for t in txns:
                        t["usd_equivalent"] = convert_amount(t["amount"], t["currency"], "USD", rates)
                        t["source"] = ev.filename
                        csv_txns.append(t)
                except Exception:
                    pass
        return text_claims, csv_txns, source_ids

    c_claims, c_txns, c_ids = await _collect_side_financials("complainant")
    r_claims, r_txns, r_ids = await _collect_side_financials("respondent")

    # Prefer authoritative CSV transactions when present on a side; exclude negated prose mentions ("never received S$4500")
    c_positive = [x for x in c_claims if not x.get("negated")]
    r_positive = [x for x in r_claims if not x.get("negated")]

    c_ledger = (
        [{"amount": t["amount"], "currency": t["currency"], "usd_equivalent": t["usd_equivalent"], "source": t["source"], "raw": f"{t['currency']} {t['amount']}"} for t in c_txns]
        if c_txns else c_positive
    )
    r_ledger = (
        [{"amount": t["amount"], "currency": t["currency"], "usd_equivalent": t["usd_equivalent"], "source": t["source"], "raw": f"{t['currency']} {t['amount']}"} for t in r_txns]
        if r_txns else r_positive
    )

    all_c = c_ledger
    all_r = r_ledger

    if not all_c and not all_r:
        return out

    # Compare Complainant's claims/ledger vs Respondent's ledger/claims after FX normalization
    if (c_claims and r_txns) or (r_claims and c_txns) or (all_c and all_r):
        c_max = max((x["usd_equivalent"] for x in all_c), default=0.0)
        r_max = max((x["usd_equivalent"] for x in all_r), default=0.0)

        matched = False
        for ca in all_c:
            for ra in all_r:
                hi = max(ca["usd_equivalent"], ra["usd_equivalent"], 0.01)
                if abs(ca["usd_equivalent"] - ra["usd_equivalent"]) / hi <= 0.05:
                    matched = True
                    break

        if (all_c and all_r and not matched) or (c_claims and not all_r and r_ids) or (r_claims and not all_c and c_ids):
            c_top = max(all_c, key=lambda x: x["usd_equivalent"], default=None)
            r_top = max(all_r, key=lambda x: x["usd_equivalent"], default=None)
            target_curr = default_currency if default_currency in rates else "SGD"

            fx_norm = {
                "base_currency": "USD",
                "target_currency": target_curr,
                "fx_source": rate_source,
                "complainant_max_usd": c_max,
                "complainant_max_target": convert_amount(c_max, "USD", target_curr, rates),
                "respondent_max_usd": r_max,
                "respondent_max_target": convert_amount(r_max, "USD", target_curr, rates),
            }

            c_desc = f"{c_top['currency']} {c_top['amount']:,.2f} (~USD {c_top['usd_equivalent']:,.2f})" if c_top else "no monetary transfer recorded"
            r_desc = f"{r_top['currency']} {r_top['amount']:,.2f} (~USD {r_top['usd_equivalent']:,.2f})" if r_top else "no matching monetary record"

            src_ids = (c_ids[:2] + r_ids[:2]) or (c_ids + r_ids)
            if src_ids:
                out.append(Contradiction(
                    case_id=case_id,
                    kind="financial_claim_mismatch",
                    summary=(
                        f"FX-normalized financial discrepancy: Complainant records cite {c_desc}, "
                        f"whereas Respondent records show {r_desc}."
                    ),
                    severity="high" if abs(c_max - r_max) > 100 else "medium",
                    confidence=0.82 if (c_txns or r_txns) else 0.66,
                    caveat=(
                        "Split installment payments, bank FX conversion spreads, intermediary fees, "
                        "or partial bank CSV date filters can create apparent mismatches without fabrication."
                    ),
                    source_ids=src_ids,
                    signals={
                        "fx_normalized": fx_norm,
                        "claimed_amounts": all_c[:10],
                        "recorded_transactions": all_r[:10],
                    },
                ))
    return out


async def _detect_ai_semantic_contradiction(
    case_id,
    by_role: dict[str, list[Evidence]],
    reports_by_role: dict[str, SealedReport],
) -> list[Contradiction]:
    """Detector 5: Compare narrative statements & OCR claims via PII-scrubbed LLM (with heuristic fallback)."""
    out: list[Contradiction] = []
    c_parts = []
    r_parts = []
    if reports_by_role.get("complainant") and reports_by_role["complainant"].statement:
        c_parts.append(reports_by_role["complainant"].statement)
    if reports_by_role.get("respondent") and reports_by_role["respondent"].statement:
        r_parts.append(reports_by_role["respondent"].statement)

    for e in by_role["complainant"]:
        if e.ocr_text:
            c_parts.append(e.ocr_text[:800])
        elif e.description:
            c_parts.append(e.description[:400])
    for e in by_role["respondent"]:
        if e.ocr_text:
            r_parts.append(e.ocr_text[:800])
        elif e.description:
            r_parts.append(e.description[:400])

    c_text = "\n".join(c_parts).strip()
    r_text = "\n".join(r_parts).strip()
    if not c_text or not r_text:
        return out

    c_scrub, _ = redact_pii(c_text[:2500])
    r_scrub, _ = redact_pii(r_text[:2500])
    src_ids = [e.id for e in (by_role["complainant"][:1] + by_role["respondent"][:1])]
    if not src_ids:
        return out

    prompt = (
        "Compare the Complainant's narrative/records and the Respondent's narrative/records impartially. "
        "Identify if there is a concrete factual contradiction (e.g. location, payment sent vs never received, "
        "in-person meeting vs abroad, consent/authorization). Always include a realistic innocent caveat."
    )
    user_payload = f"COMPLAINANT ACCOUNT:\n{c_scrub}\n\nRESPONDENT ACCOUNT:\n{r_scrub}"

    try:
        res = await chat_json(prompt, user_payload, _SEMANTIC_SCHEMA)
        if res.get("has_conflict"):
            out.append(Contradiction(
                case_id=case_id,
                kind="ai_semantic_contradiction",
                summary=res["summary"],
                severity=res.get("severity", "medium"),
                confidence=round(float(res.get("confidence", 0.65)), 3),
                caveat=res.get("caveat") or "Differing recollections or incomplete context can explain conflicting statements.",
                source_ids=src_ids,
                signals={
                    "complainant_claim": res.get("complainant_claim"),
                    "respondent_claim": res.get("respondent_claim"),
                    "detector": "llm_json_pii_scrubbed",
                },
            ))
            return out
    except Exception as e:
        log.debug(f"AI semantic contradiction LLM unavailable, running deterministic check: {e}")

    # Deterministic semantic contradiction fallback (negation / location / transfer polarity)
    c_low = c_scrub.lower()
    r_low = r_scrub.lower()
    conflict_pairs = [
        (("transferred", "sent money", "paid", "deposit"), ("never received", "no transfer", "did not receive", "refunded", "not paid")),
        (("met in person", "in singapore", "in person"), ("never met", "abroad", "in kuala lumpur", "in london", "out of country")),
        (("deleted", "threatened", "blackmail"), ("never threatened", "did not send", "fabricated", "edited")),
    ]
    for pos_kws, neg_kws in conflict_pairs:
        c_pos = any(k in c_low for k in pos_kws)
        r_neg = any(k in r_low for k in neg_kws)
        r_pos = any(k in r_low for k in pos_kws)
        c_neg = any(k in c_low for k in neg_kws)
        if (c_pos and r_neg) or (r_pos and c_neg):
            out.append(Contradiction(
                case_id=case_id,
                kind="ai_semantic_contradiction",
                summary="Factual claim polarity conflict between Complainant and Respondent statements/OCR records.",
                severity="medium",
                confidence=0.62,
                caveat="Keywords or summarized statements may omit timing nuances, intermediaries, or pending settlements.",
                source_ids=src_ids,
                signals={
                    "complainant_claim": c_scrub[:220],
                    "respondent_claim": r_scrub[:220],
                    "detector": "deterministic_polarity_fallback",
                },
            ))
            break

    return out


async def find_contradictions(db: AsyncSession, case_id) -> list[Contradiction]:
    case = (await db.execute(select(Case).where(Case.id == case_id))).scalar_one_or_none()
    juris = get_jurisdiction(getattr(case, "jurisdiction_code", "GLOBAL") if case else "GLOBAL")

    evidence = (await db.execute(
        select(Evidence).where(Evidence.case_id == case_id)
    )).scalars().all()

    by_role: dict[str, list[Evidence]] = {"complainant": [], "respondent": []}
    for e in evidence:
        if e.submitter_role in by_role:
            by_role[e.submitter_role].append(e)

    out: list[Contradiction] = []
    if not by_role["complainant"] or not by_role["respondent"]:
        return out  # needs both sides present

    # Load linked SealedReports for complainant/respondent statements & source_timezones
    dc_rows = (await db.execute(select(DisputeCode).where(DisputeCode.case_id == case_id))).scalars().all()
    reports_by_role: dict[str, SealedReport] = {}
    for dc in dc_rows:
        if dc.report_id:
            rep = (await db.execute(select(SealedReport).where(SealedReport.id == dc.report_id))).scalar_one_or_none()
            if rep:
                reports_by_role[dc.role] = rep

    # ── Detector 1: Timezone-Aware Device Activity Window Conflict ────────────
    convos = (await db.execute(
        select(Conversation).where(Conversation.case_id == case_id)
    )).scalars().all()
    respondent_evidence_ids = {e.id for e in by_role["respondent"]}
    respondent_windows = [
        (localize_to_utc(c.first_at), localize_to_utc(c.last_at))
        for c in convos
        if c.evidence_id in respondent_evidence_ids and c.first_at and c.last_at
    ]

    for e in by_role["complainant"]:
        if not e.claimed_at or not respondent_windows:
            continue
        claimed_utc = localize_to_utc(e.claimed_at, getattr(e, "source_timezone", None))
        covered = any(
            (w0 - _ACTIVITY_MARGIN) <= claimed_utc <= (w1 + _ACTIVITY_MARGIN)
            for w0, w1 in respondent_windows
        )
        if not covered:
            tz_candidate = detect_timezone_offset_candidate(claimed_utc, respondent_windows)
            src_tz = normalize_timezone(getattr(e, "source_timezone", None))
            dual_claimed = format_dual_timestamp(claimed_utc, src_tz, juris.default_timezone)
            dual_windows = [
                {
                    "start": format_dual_timestamp(w0, "UTC", juris.default_timezone),
                    "end": format_dual_timestamp(w1, "UTC", juris.default_timezone),
                }
                for w0, w1 in respondent_windows
            ]

            if tz_candidate:
                out.append(Contradiction(
                    case_id=case_id,
                    kind="device_activity_conflict",
                    summary=(
                        f"{e.filename}: claimed time ({dual_claimed['utc_display']} / {dual_claimed['source_display']}) "
                        f"falls outside Respondent windows, but matches if shifted by {tz_candidate['offset_hours']:+}h "
                        f"(timezone-mismatch candidate)."
                    ),
                    severity="low",
                    confidence=0.45,
                    caveat=(
                        "Cross-border timezone confusion (e.g., SGT UTC+8 vs IST UTC+5:30 or UTC+0) "
                        "readily explains this discrepancy without fabrication."
                    ),
                    source_ids=[e.id],
                    signals={
                        "timezone_mismatch_candidate": True,
                        "suggested_offset_hours": tz_candidate["offset_hours"],
                        "dual_timestamps": {
                            "claimed": dual_claimed,
                            "respondent_windows": dual_windows,
                        },
                        "claimed_at": claimed_utc.isoformat(),
                    },
                ))
            else:
                out.append(Contradiction(
                    case_id=case_id,
                    kind="device_activity_conflict",
                    summary=(
                        f"{e.filename}: claimed time ({dual_claimed['utc_display']}) falls outside every "
                        f"activity window covered by the respondent's submitted records."
                    ),
                    severity="high",
                    confidence=0.68,
                    caveat="An incomplete export, a timezone mismatch, or a gap in the "
                          "respondent's own submission can produce this without any "
                          "fabrication on either side.",
                    source_ids=[e.id],
                    signals={
                        "timezone_mismatch_candidate": False,
                        "dual_timestamps": {
                            "claimed": dual_claimed,
                            "respondent_windows": dual_windows,
                        },
                        "claimed_at": claimed_utc.isoformat(),
                        "respondent_windows": [[w0.isoformat(), w1.isoformat()] for w0, w1 in respondent_windows],
                    },
                ))

    # ── Detector 2: Cross-Party Message Sequence Diff ─────────────────────────
    out.extend(await _detect_cross_party_sequence_diff(case_id, by_role))

    # ── Detector 3: Multi-Currency TRACE Financial Claim Mismatch ─────────────
    out.extend(await _detect_financial_claim_mismatch(db, case_id, by_role, reports_by_role, juris.default_currency))

    # ── Detector 4: Shared Artifact Across Sides (SHA-256 collision) ──────────
    for a, b in combinations(evidence, 2):
        if (
            a.submitter_role in ("complainant", "respondent")
            and b.submitter_role in ("complainant", "respondent")
            and a.submitter_role != b.submitter_role
            and a.sha256 == b.sha256
        ):
            out.append(Contradiction(
                case_id=case_id,
                kind="shared_artifact_across_sides",
                summary=(
                    f"{a.filename} and {b.filename} are byte-identical "
                    f"(same SHA-256) but were submitted by opposite parties."
                ),
                severity="medium",
                confidence=0.9,
                caveat="Both parties may legitimately possess the same file - a shared "
                      "group chat export, for instance - without either fabricating anything.",
                source_ids=[a.id, b.id],
                signals={"sha256": a.sha256},
            ))

    # ── Detector 5: AI Semantic Contradiction (PII-scrubbed) ──────────────────
    out.extend(await _detect_ai_semantic_contradiction(case_id, by_role, reports_by_role))

    return out

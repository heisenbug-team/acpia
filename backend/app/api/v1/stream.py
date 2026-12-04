"""WebSocket stream — live pipeline events for the Console."""
from uuid import UUID
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.core.events import bus
from app.core.security import get_current_user, decode_token, require_role
from app.core.tenancy import require_case_access
from app.models.case import Case
from app.models.user import User
from app.pipeline import run_pipeline

router = APIRouter(tags=["Stream"])


@router.websocket("/cases/{case_id}/stream")
async def stream_case(case_id: str, websocket: WebSocket, token: str = ""):
    """WebSocket endpoint — subscribe to all pipeline events for a case.

    Browsers can't set an Authorization header on a WebSocket handshake, so
    the JWT travels as a query param instead. Without this, anyone who can
    reach the backend and guess a case UUID could watch live investigator
    activity (usernames, lead/contradiction/dispute events) for any case.
    """
    try:
        payload = decode_token(token)
        from app.database import AsyncSessionLocal
        from app.core.tenancy import can_access_case
        async with AsyncSessionLocal() as sdb:
            user = (await sdb.execute(select(User).where(User.id == UUID(payload["sub"])))).scalar_one_or_none()
            case = (await sdb.execute(select(Case).where(Case.id == UUID(case_id)))).scalar_one_or_none()
            if not user or case is None or not can_access_case(user, case):
                await websocket.close(code=4403 if (user and case is not None) else 4401)
                return
    except Exception:
        await websocket.close(code=4401)
        return

    await bus.subscribe(case_id, websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await bus.unsubscribe(case_id, websocket)


@router.post("/cases/{case_id}/analyze")
async def start_pipeline(
    case_id: UUID,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Start the analysis pipeline as a background asyncio task."""
    await require_case_access(db, current_user, case_id)

    background_tasks.add_task(run_pipeline, str(case_id))
    return {"status": "pipeline_started", "case_id": str(case_id)}


@router.get("/cases/{case_id}/conversations")
async def get_conversations(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("investigator", "supervisor", "admin")),
):
    from app.models.conversation import Conversation
    await require_case_access(db, current_user, case_id)
    result = await db.execute(
        select(Conversation).where(Conversation.case_id == case_id)
    )
    convos = result.scalars().all()
    return [{
        "id": str(c.id),
        "platform": c.platform,
        "module": getattr(c, "module", None) or "guard",
        "source_timezone": getattr(c, "source_timezone", None) or "UTC",
        "dominant_language": getattr(c, "dominant_language", None),
        "language_tags": (c.language_profile or {}).get("language_tags", []),
        "participants": c.participants,
        "message_count": c.message_count,
        "trajectory": float(c.trajectory) if c.trajectory is not None else None,
        "drift_ratio": float(c.drift_ratio) if c.drift_ratio is not None else None,
        "first_at": c.first_at.isoformat() if c.first_at else None,
        "last_at": c.last_at.isoformat() if c.last_at else None,
        "code_switch_delta": float(c.code_switch_delta) if c.code_switch_delta is not None else None,
        "code_switch_direction": c.code_switch_direction,
    } for c in convos]


@router.get("/conversations/{convo_id}/timeline")
async def get_escalation_timeline(
    convo_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("investigator", "supervisor", "admin")),
):
    """Escalation Timeline data — the signature feature. Includes the
    Tanglish language band (VERITAS §3.8): per-window Tamil share and the
    code-switch drift callout, alongside the behavioural stage trajectory."""
    from app.models.conversation import Conversation, Message
    result = await db.execute(
        select(Conversation).where(Conversation.id == convo_id)
    )
    convo = result.scalar_one_or_none()
    if not convo:
        raise HTTPException(404, "Conversation not found")
    await require_case_access(db, current_user, convo.case_id)

    msgs_result = await db.execute(
        select(Message).where(Message.conversation_id == convo_id)
        .order_by(Message.idx)
    )
    messages = msgs_result.scalars().all()

    return {
        "conversation_id": str(convo_id),
        "platform": convo.platform,
        "module": getattr(convo, "module", None) or "guard",
        "source_timezone": getattr(convo, "source_timezone", None) or "UTC",
        "dominant_language": getattr(convo, "dominant_language", None),
        "participants": convo.participants,
        "message_count": convo.message_count or len(messages),
        "trajectory": float(convo.trajectory) if convo.trajectory is not None else None,
        "drift_ratio": float(convo.drift_ratio) if convo.drift_ratio is not None else None,
        "code_switch": {
            "slope": float(convo.code_switch_slope) if convo.code_switch_slope is not None else None,
            "delta": float(convo.code_switch_delta) if convo.code_switch_delta is not None else None,
            "direction": convo.code_switch_direction,
            "windows": (convo.language_profile or {}).get("windows", []),
            "confidence": (convo.language_profile or {}).get("confidence"),
            "language_tags": (convo.language_profile or {}).get("language_tags", []),
        },
        "messages": [{
            "idx": m.idx,
            "sender": m.sender,
            "sent_at": m.sent_at.isoformat(),
            "source_timezone": getattr(m, "source_timezone", None) or getattr(convo, "source_timezone", None) or "UTC",
            "stage": m.stage,
            "stage_conf": float(m.stage_conf) if m.stage_conf is not None else None,
            "evidence_span": m.evidence_span,
            "language": m.language,
            "language_tags": getattr(m, "language_tags", None) or [],
            "tamil_share": float(m.tamil_share) if m.tamil_share is not None else None,
        } for m in messages],
    }


@router.get("/cases/{case_id}/graph")
async def get_graph(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cytoscape-shaped nodes + edges for the knowledge graph."""
    from app.models.graph import Node, Edge
    await require_case_access(db, current_user, case_id)

    nodes_r = await db.execute(select(Node).where(Node.case_id == case_id))
    nodes = nodes_r.scalars().all()

    edges_r = await db.execute(select(Edge).where(Edge.case_id == case_id))
    edges = edges_r.scalars().all()

    return {
        "nodes": [{"data": {"id": str(n.id), "label": n.label, "kind": n.kind, **n.props}} for n in nodes],
        "edges": [{"data": {
            "id": str(e.id),
            "source": str(e.src_id),
            "target": str(e.dst_id),
            "kind": e.kind,
            "confidence": float(e.confidence),
            "confidence_ci": float(e.confidence_ci),
        }} for e in edges],
    }


@router.get("/cases/{case_id}/impact")
async def get_impact(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Live Impact Ledger counters."""
    from sqlalchemy import func
    from app.models.evidence import Evidence
    from app.models.lead import Lead
    await require_case_access(db, current_user, case_id)

    total = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case_id)
    )).scalar() or 0

    processed = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case_id, Evidence.processed == True)  # noqa: E712
    )).scalar() or 0

    viewed = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case_id, Evidence.revealed_count > 0)
    )).scalar() or 0

    leads_total = (await db.execute(
        select(func.count(Lead.id)).where(Lead.case_id == case_id)
    )).scalar() or 0

    leads_confirmed = (await db.execute(
        select(func.count(Lead.id)).where(Lead.case_id == case_id, Lead.status == "confirmed")
    )).scalar() or 0

    avoided_pct = round((1 - viewed / processed) * 100, 1) if processed > 0 else 0.0

    return {
        "artifacts_total": total,
        "artifacts_processed": processed,
        "artifacts_viewed": viewed,
        "exposure_avoided_pct": avoided_pct,
        "leads_pending": leads_total - leads_confirmed,
        "leads_confirmed": leads_confirmed,
        "note": "Measured this session. Not a benchmark.",
    }


@router.get("/cases/{case_id}/custody")
async def get_custody_log(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Full custody log, in chain order — what the Auditor view re-verifies."""
    from app.models.evidence import CustodyLog
    await require_case_access(db, current_user, case_id)
    result = await db.execute(
        select(CustodyLog).where(CustodyLog.case_id == case_id)
        .order_by(CustodyLog.id)
    )
    entries = result.scalars().all()
    return [{
        "id": e.id,
        "actor_id": str(e.actor_id) if e.actor_id else None,
        "action": e.action,
        "target_type": e.target_type,
        "target_id": str(e.target_id) if e.target_id else None,
        "detail": e.detail,
        "at": e.at.isoformat(),
        "prev_hash": e.prev_hash,
        "entry_hash": e.entry_hash,
    } for e in entries]


@router.get("/cases/{case_id}/timeline")
async def get_cross_border_timeline(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("investigator", "supervisor", "admin")),
):
    """Unified Cross-Border Case Timeline: merges both parties' events (evidence,
    chat messages, and custody/referral milestones) sorted in canonical UTC while
    formatting each event in its own party's local timezone."""
    from app.core.jurisdictions import get_jurisdiction
    from app.core.timezone_utils import format_dual_timestamp, normalize_timezone
    from app.models.conversation import Conversation, Message
    from app.models.evidence import CustodyLog, Evidence

    case = await require_case_access(db, current_user, case_id)
    juris = get_jurisdiction(getattr(case, "jurisdiction_code", "GLOBAL") or "GLOBAL")

    ev_rows = (await db.execute(select(Evidence).where(Evidence.case_id == case_id))).scalars().all()
    ev_by_id = {e.id: e for e in ev_rows}
    convo_rows = (await db.execute(select(Conversation).where(Conversation.case_id == case_id))).scalars().all()
    custody_rows = (await db.execute(
        select(CustodyLog).where(CustodyLog.case_id == case_id).order_by(CustodyLog.at)
    )).scalars().all()

    events: list[dict] = []
    party_timezones: dict[str, set[str]] = {}

    def _track_tz(party: str, tz: str):
        party_timezones.setdefault(party, set()).add(tz)

    # 1. Party Evidence Submissions (claimed_at & sealed/created_at)
    for ev in ev_rows:
        party = ev.submitter_role or "officer"
        src_tz = normalize_timezone(getattr(ev, "source_timezone", None) or juris.default_timezone)
        _track_tz(party, src_tz)
        ev_dt = ev.claimed_at or ev.created_at
        dual = format_dual_timestamp(ev_dt, src_tz, juris.default_timezone)
        events.append({
            "id": f"ev:{ev.id}",
            "utc_iso": dual["utc"],
            "utc_display": dual["utc_display"],
            "local_display": dual["source_display"],
            "source_timezone": dual["source_tz"],
            "party": party,
            "kind": "evidence_claimed" if ev.claimed_at else "evidence_sealed",
            "title": ev.filename,
            "detail": f"{ev.mime_type} · {ev.size_bytes} bytes · SHA-256 {ev.sha256[:12]}...",
            "stage": None,
            "language_tags": [],
        })

    # 2. Conversation messages across all party exports
    for convo in convo_rows:
        parent_ev = ev_by_id.get(convo.evidence_id)
        party = (parent_ev.submitter_role if parent_ev else None) or "party"
        convo_tz = normalize_timezone(getattr(convo, "source_timezone", None) or (parent_ev.source_timezone if parent_ev else None) or juris.default_timezone)
        msgs = (await db.execute(
            select(Message).where(Message.conversation_id == convo.id).order_by(Message.idx)
        )).scalars().all()
        for m in msgs:
            msg_tz = normalize_timezone(getattr(m, "source_timezone", None) or convo_tz)
            _track_tz(party, msg_tz)
            dual = format_dual_timestamp(m.sent_at, msg_tz, juris.default_timezone)
            events.append({
                "id": f"msg:{m.id}",
                "utc_iso": dual["utc"],
                "utc_display": dual["utc_display"],
                "local_display": dual["source_display"],
                "source_timezone": dual["source_tz"],
                "party": party,
                "kind": "chat_message",
                "title": f"{m.sender}" + (f" [{m.stage}]" if m.stage and m.stage != "none" else ""),
                "detail": m.evidence_span or f"{convo.platform} message #{m.idx + 1}",
                "stage": m.stage,
                "language_tags": getattr(m, "language_tags", None) or [],
            })

    # 3. Key Cross-Border & Custody Milestones
    _MILESTONE_ACTIONS = {
        "DISPUTE_OPENED",
        "CASE_REFERRED_CROSS_BORDER",
        "CONTRADICTION_CONFIRMED",
        "LEAD_CONFIRMED",
        "CITIZEN_STAGE_NOTIFIED",
    }
    for c in custody_rows:
        if c.action not in _MILESTONE_ACTIONS:
            continue
        dual = format_dual_timestamp(c.at, juris.default_timezone, juris.default_timezone)
        detail_bits = []
        d = c.detail or {}
        if c.action == "CASE_REFERRED_CROSS_BORDER":
            detail_bits.append(f"{d.get('from', '?')} → {d.get('to', '?')}: {d.get('reason', '')}")
        elif d.get("summary"):
            detail_bits.append(str(d["summary"])[:160])
        elif d.get("stage_label"):
            detail_bits.append(str(d["stage_label"]))
        elif d.get("scope_summary"):
            detail_bits.append(str(d["scope_summary"])[:160])
        events.append({
            "id": f"custody:{c.id}",
            "utc_iso": dual["utc"],
            "utc_display": dual["utc_display"],
            "local_display": dual["source_display"],
            "source_timezone": dual["source_tz"],
            "party": "system",
            "kind": "custody_milestone",
            "title": c.action.replace("_", " ").title(),
            "detail": " ".join(detail_bits) or "Recorded in append-only custody ledger",
            "stage": None,
            "language_tags": [],
        })

    events.sort(key=lambda item: item["utc_iso"])

    return {
        "case_id": str(case.id),
        "case_reference": case.reference,
        "jurisdiction_code": case.jurisdiction_code,
        "shared_with": list(case.shared_with or []),
        "parties": [
            {"party": p, "timezones": sorted(tzs)}
            for p, tzs in sorted(party_timezones.items())
        ],
        "event_count": len(events),
        "events": events,
    }

"""VERITAS pipeline orchestrator — runs all five agents against real DB
state for one case, emitting every step over the WebSocket as it happens.
`Semaphore(3)` bounds concurrent OpenRouter/Gemini calls so a burst of
uploads doesn't trip the free-tier rate limits on those APIs.
"""
import asyncio
import logging
from functools import partial

from sqlalchemy import select

from app.core.events import bus
from app.core.timezone_utils import normalize_timezone
from app.database import AsyncSessionLocal
from app.models.case import Case
from app.models.contradiction import Contradiction
from app.models.evidence import Evidence
from app.models.conversation import Conversation
from app.models.graph import Node
from app.agents.artifact import artifact_agent as run_artifact_agent
from app.agents.authenticity import assess_authenticity
from app.agents.narrative import narrative_agent
from app.agents.link import IdentityBuilder, compute_edges, lead_from_edge
from app.agents.contradiction import find_contradictions

log = logging.getLogger(__name__)
_CASE_LOCKS: dict[str, asyncio.Lock] = {}


async def run_pipeline(case_id: str) -> None:
    lock = _CASE_LOCKS.setdefault(str(case_id), asyncio.Lock())
    async with lock:
        await _run_pipeline_locked(case_id)


async def _run_pipeline_locked(case_id: str) -> None:
    await bus.emit(case_id, "pipeline.started", {})
    emit = partial(bus.emit, case_id)

    async with AsyncSessionLocal() as db:
        case = (await db.execute(select(Case).where(Case.id == case_id))).scalar_one_or_none()
        case_module = (getattr(case, "module", None) or getattr(case, "case_type", "guard") or "guard").lower()

        # ── Artifact + Authenticity Agents ──────────────────────────────
        unprocessed = (await db.execute(
            select(Evidence).where(Evidence.case_id == case_id, Evidence.processed == False)  # noqa: E712
        )).scalars().all()

        sem = asyncio.Semaphore(3)

        async def process_one(ev: Evidence):
            async with sem:
                try:
                    result = await run_artifact_agent(ev)
                except Exception as e:
                    log.warning(f"artifact_agent failed for {ev.id}: {e}")
                    result = {
                        "exif": {}, "forensics": {}, "content_bytes": b"",
                        "description": "", "ocr_preview": None,
                        "embedding": None, "relevance": 0.3,
                    }

                ev.exif = result.get("exif") or {}
                ev.forensics = result.get("forensics") or {}
                ev.description = result.get("description") or None
                ev.ocr_text = result.get("ocr_preview") or None
                if result.get("embedding"):
                    ev.embedding = result["embedding"]
                ev.relevance = result.get("relevance")
                ev.authenticity_indicators = assess_authenticity(
                    ev, content=result.get("content_bytes") or b""
                )
                ev.processed = bool(ev.storage_path)

                await emit("artifact.processed", {
                    "evidence_id": str(ev.id),
                    "filename": ev.filename,
                    "relevance": float(ev.relevance) if ev.relevance is not None else None,
                    "description": ev.description,
                    "editor_tags": ev.forensics.get("editor_tags", []),
                })
                if ev.authenticity_indicators or ev.forensics.get("ela_heatmap_data_url"):
                    await emit("authenticity.assessed", {
                        "evidence_id": str(ev.id),
                        "indicator_count": len(ev.authenticity_indicators),
                        "indicators": ev.authenticity_indicators,
                        "has_ela": bool(ev.forensics.get("ela_heatmap_data_url")),
                    })

        if unprocessed:
            await asyncio.gather(*(process_one(ev) for ev in unprocessed))
            await db.commit()

        # ── Narrative Agent (+ identity accumulation for Link Agent) ────
        convos = (await db.execute(
            select(Conversation).where(Conversation.case_id == case_id)
        )).scalars().all()

        identity_builder = IdentityBuilder()
        for convo in convos:
            if (convo.message_count or 0) > 0:
                continue
            ev = (await db.execute(select(Evidence).where(Evidence.id == convo.evidence_id))).scalar_one_or_none()
            if not ev or not ev.storage_path:
                continue
            device_tag = str(ev.acquisition_id) if ev.acquisition_id else None
            src_tz = normalize_timezone(getattr(ev, "source_timezone", None) or getattr(convo, "source_timezone", None))
            await narrative_agent(
                convo, emit, ev.storage_path, db, identity_builder, device_tag,
                source_timezone=src_tz,
                module=getattr(convo, "module", None) or case_module,
                filename=ev.filename,
                mime_type=ev.mime_type or "",
            )
        if convos:
            await db.commit()

        # ── Link Agent ───────────────────────────────────────────────────
        identities = identity_builder.build()
        if len(identities) >= 2:
            existing_nodes = (await db.execute(
                select(Node).where(Node.case_id == case_id, Node.kind == "person")
            )).scalars().all()
            node_id_by_label = {n.label: n.id for n in existing_nodes}

            for identity in identities:
                if identity.label not in node_id_by_label:
                    node = Node(case_id=case_id, kind="person", label=identity.label,
                               props={"message_count": len(identity.messages)})
                    db.add(node)
                    await db.flush()
                    node_id_by_label[identity.label] = node.id

            edges = compute_edges(case_id, identities, node_id_by_label)
            for edge in edges:
                db.add(edge)
                await db.flush()
                await emit("link.proposed", {
                    "source": str(edge.src_id), "target": str(edge.dst_id),
                    "confidence": float(edge.confidence), "confidence_ci": float(edge.confidence_ci),
                })
                lead = await lead_from_edge(edge)
                db.add(lead)
                await emit("lead.created", {"kind": lead.kind, "summary": lead.summary})
            if edges:
                await db.commit()

        # ── Contradiction Agent (All Dual-Submission Cases) ──────────────
        existing_contras = (await db.execute(
            select(Contradiction.kind, Contradiction.summary).where(Contradiction.case_id == case_id)
        )).all()
        seen_contras = {(k, s) for k, s in existing_contras}
        contradictions = await find_contradictions(db, case_id)
        added_contras = False
        for c in contradictions:
            if (c.kind, c.summary) in seen_contras:
                continue
            seen_contras.add((c.kind, c.summary))
            db.add(c)
            added_contras = True
            await emit("contradiction.found", {
                "kind": c.kind, "summary": c.summary, "severity": c.severity,
                "confidence": float(c.confidence),
            })
        if added_contras:
            await db.commit()

        # ── Impact Ledger ────────────────────────────────────────────────
        summary = await _impact_summary(db, case_id)

    await emit("pipeline.complete", summary)


async def _impact_summary(db, case_id: str) -> dict:
    from sqlalchemy import func
    from app.models.lead import Lead

    processed = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case_id, Evidence.processed == True)  # noqa: E712
    )).scalar() or 0
    revealed = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case_id, Evidence.revealed_count > 0)
    )).scalar() or 0
    leads = (await db.execute(
        select(Lead.status, func.count(Lead.id)).where(Lead.case_id == case_id).group_by(Lead.status)
    )).all()

    avoided = round((1 - revealed / processed) * 100, 1) if processed else 0.0
    return {
        "artifacts_processed": processed,
        "surfaced_for_review": revealed,
        "exposure_avoided_pct": avoided,
        "leads": {status: count for status, count in leads},
        "note": "Measured this session. Not a benchmark.",
    }

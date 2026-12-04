from fastapi import APIRouter, Depends, HTTPException, Response, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.database import get_db
from app.models.case import Case
from app.models.evidence import Evidence, CustodyLog
from app.models.lead import Lead
from app.models.contradiction import Contradiction
from app.models.user import User
from app.core.security import decode_token
from app.core.pdf_safe import pdf_safe as _s
from app.core.jurisdictions import get_jurisdiction
from app.core.signing import get_public_key_info, sign_bundle
from app.core.tsa import anchor_timestamp
from datetime import datetime, timezone
import hashlib
import json
import socket
import uuid
from fpdf import FPDF
from app.core.tenancy import can_access_case
from uuid import UUID

router = APIRouter(prefix="/cases", tags=["reports"])


async def user_from_query_token(
    db: AsyncSession,
    token: str | None,
    request: Request | None = None,
) -> User:
    if request is not None:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(401, "Missing token")
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
    except Exception:
        raise HTTPException(401, "Invalid or expired token")
    user = (await db.execute(select(User).where(User.id == uuid.UUID(user_id)))).scalar_one_or_none()
    if not user:
        raise HTTPException(401, "User no longer exists")
    return user


def build_certificate(case, evidence_rows, custody_rows, officer, country_code: str | None = None) -> bytes:
    juris = get_jurisdiction(country_code or getattr(case, "jurisdiction_code", "GLOBAL"))

    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(True, 15)

    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 8, _s(juris.certificate_title), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 6, _s(juris.certificate_subtitle), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    shared = list(getattr(case, "shared_with", None) or [])
    pub_hex = get_public_key_info()["public_key_hex"][:32] + "..."
    pdf.set_font("Helvetica", "", 9)
    for label, value in [
        ("Case reference", _s(case.reference)),
        ("Jurisdiction", _s(f"{juris.country_name} ({juris.code}) - {juris.legal_framework_short}")),
        ("Referred to (MLA)", _s(", ".join(shared) if shared else "None (National desk only)")),
        ("Constituency", _s(juris.constituency_level)),
        ("Authority", _s(juris.governing_authority)),
        ("Module", _s((getattr(case, "module", None) or case.case_type or "guard").upper())),
        ("Ed25519 Key ID", pub_hex),
        ("Generated (UTC)", datetime.now(timezone.utc).isoformat()),
        ("Producing system", f"VERITAS Global on {socket.gethostname()}"),
        ("Certifying officer", _s(f"{officer.username} ({officer.role})")),
    ]:
        pdf.cell(45, 5.5, label)
        pdf.cell(0, 5.5, str(value), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(3)
    pdf.set_font("Helvetica", "B", 9)
    pdf.multi_cell(0, 5,
        "This certificate attests ONLY to the INTEGRITY of the records listed below - "
        "that each SHA-256 value is unchanged since the moment of sealing, verified by an "
        "unbroken, hash-chained custody ledger. It makes NO ASSERTION as to the AUTHENTICITY "
        "of any record's content - whether it is genuine, accurate, or truthful. Authenticity "
        "indicators, where present, are recorded separately in the case file and require "
        "human evaluation; they are never merged into this integrity attestation.",
        new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    pdf.ln(2)
    pdf.multi_cell(0, 5, _s(juris.admissibility_clause), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    pdf.set_font("Helvetica", "I", 8)
    pdf.multi_cell(0, 4.5, _s(juris.privacy_notice), new_x="LMARGIN", new_y="NEXT")

    pdf.ln(3)
    pdf.set_font("Courier", "B", 8)
    pdf.cell(65, 6, "FILENAME")
    pdf.cell(20, 6, "BYTES")
    pdf.cell(25, 6, "SOURCE TZ")
    pdf.cell(0, 6, "SHA-256", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Courier", "", 7)
    for e in evidence_rows:
        fname = _s((e.filename[:32] + "...") if len(e.filename) > 35 else e.filename)
        tz = _s((getattr(e, "source_timezone", None) or "UTC")[:14])
        pdf.cell(65, 5, fname)
        pdf.cell(20, 5, str(e.size_bytes))
        pdf.cell(25, 5, tz)
        pdf.cell(0, 5, e.sha256, new_x="LMARGIN", new_y="NEXT")

    pdf.ln(4)
    pdf.set_font("Courier", "B", 8)
    pdf.cell(0, 6, "CHAIN OF CUSTODY", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Courier", "", 7)
    for c in custody_rows:
        pdf.cell(0, 5, _s(f"{c.at.isoformat()}  {c.action:<22} {str(c.actor_id or 'system')[:8]}  {c.entry_hash[:16]}..."),
                 new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    pdf.set_font("Helvetica", "", 9)
    pdf.multi_cell(0, 5,
        "AI-derived leads in the accompanying report are investigative leads "
        "requiring human verification. They are not findings of fact. Each was "
        "confirmed by a named investigator whose identity is recorded above.",
        new_x="LMARGIN", new_y="NEXT")

    pdf.ln(8)
    pdf.set_font("Helvetica", "", 9)
    pdf.cell(90, 6, "System operator: ______________________")
    pdf.cell(0, 6, "Certifying authority: ______________________", new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


def build_case_report(case, confirmed_leads, confirmed_contradictions, officer) -> bytes:
    """Case report — ONLY confirmed leads & contradictions, never proposals."""
    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(True, 15)

    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, _s("VERITAS GLOBAL - CASE REPORT"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 6, _s(f"Case reference: {case.reference}"), new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, _s(f"Title: {case.title}"), new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, _s(f"Module: {(getattr(case, 'module', None) or case.case_type).upper()} | Jurisdiction: {getattr(case, 'jurisdiction_code', 'GLOBAL')}"), new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, _s(f"Certifying officer: {officer.username} ({officer.role})"), new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 6, f"Generated (UTC): {datetime.now(timezone.utc).isoformat()}", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 9)
    pdf.multi_cell(0, 5,
        "This report includes ONLY leads and contradictions that were reviewed and "
        "confirmed by a named human investigator. Proposed items that were never judged, "
        "and items an investigator rejected or dismissed, are excluded by construction - "
        "this filter is a database query, not an editorial choice.",
        new_x="LMARGIN", new_y="NEXT")

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, f"CONFIRMED LEADS ({len(confirmed_leads)})", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    if not confirmed_leads:
        pdf.multi_cell(0, 5, "None confirmed.", new_x="LMARGIN", new_y="NEXT")
    for lead in confirmed_leads:
        pdf.ln(1)
        pdf.set_font("Helvetica", "B", 9)
        pdf.multi_cell(0, 5, _s(f"[{lead.kind}]  confidence {float(lead.confidence):.2f} +/- {float(lead.confidence_ci):.2f}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        pdf.multi_cell(0, 5, _s(lead.summary), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "I", 8)
        pdf.multi_cell(0, 5, _s(f"Confirmed by investigator id {lead.judged_by} at {lead.judged_at.isoformat() if lead.judged_at else ''}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, f"CONFIRMED CONTRADICTIONS ({len(confirmed_contradictions)})", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    if not confirmed_contradictions:
        pdf.multi_cell(0, 5, "None confirmed as material.", new_x="LMARGIN", new_y="NEXT")
    for c in confirmed_contradictions:
        pdf.ln(1)
        pdf.set_font("Helvetica", "B", 9)
        pdf.multi_cell(0, 5, _s(f"[{c.kind}]  severity {c.severity}  confidence {float(c.confidence):.2f}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)
        pdf.multi_cell(0, 5, _s(c.summary), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "I", 8)
        pdf.multi_cell(0, 5, _s(f"Caveat: {c.caveat}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 9)

    pdf.ln(6)
    pdf.set_font("Helvetica", "I", 8)
    pdf.multi_cell(0, 5,
        "VERITAS does not determine which party, if any, is truthful. This report "
        "surfaces what a human investigator confirmed as material; the judgment "
        "remains theirs, and the courts', to make.",
        new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


@router.get("/{case_id}/certificate")
async def get_certificate(
    case_id: UUID,
    request: Request,
    token: str | None = Query(None),
    country: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    officer = await user_from_query_token(db, token, request)

    case = (await db.execute(select(Case).where(Case.id == case_id))).scalars().first()
    if not case:
        raise HTTPException(404, "Case not found")
    if not can_access_case(officer, case):
        raise HTTPException(403, "This case belongs to another jurisdiction.")

    evidence_rows = (await db.execute(select(Evidence).where(Evidence.case_id == case_id))).scalars().all()
    custody_rows = (await db.execute(select(CustodyLog).where(CustodyLog.case_id == case_id).order_by(CustodyLog.at))).scalars().all()

    pdf_bytes = build_certificate(case, evidence_rows, custody_rows, officer, country_code=country)

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=certificate_{case.reference}.pdf"},
    )


@router.get("/{case_id}/verification-bundle")
async def get_verification_bundle(
    case_id: UUID,
    request: Request,
    token: str | None = Query(None),
    country: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Download Ed25519-signed + RFC 3161 anchored JSON proof bundle for offline `/verify`."""
    officer = await user_from_query_token(db, token, request)
    case = (await db.execute(select(Case).where(Case.id == case_id))).scalars().first()
    if not case:
        raise HTTPException(404, "Case not found")
    if not can_access_case(officer, case):
        raise HTTPException(403, "This case belongs to another jurisdiction.")

    evidence_rows = (await db.execute(select(Evidence).where(Evidence.case_id == case_id))).scalars().all()
    custody_rows = (await db.execute(select(CustodyLog).where(CustodyLog.case_id == case_id).order_by(CustodyLog.id))).scalars().all()
    juris = get_jurisdiction(country or getattr(case, "jurisdiction_code", "GLOBAL"))

    head_hash = custody_rows[-1].entry_hash if custody_rows else ("0" * 64)
    tsa_digest = hashlib.sha256(f"{case.reference}:{head_hash}".encode()).hexdigest()
    tsa_info = await anchor_timestamp(tsa_digest, timeout=2.5)

    payload = {
        "case_reference": case.reference,
        "module": getattr(case, "module", None) or case.case_type,
        "jurisdiction": {
            "code": juris.code,
            "country_name": juris.country_name,
            "legal_framework": juris.legal_framework_short,
        },
        "shared_with": list(getattr(case, "shared_with", None) or []),
        "issued_at_utc": datetime.now(timezone.utc).isoformat(),
        "issued_by": officer.username,
        "custody_head_hash": head_hash,
        "custody_entries": len(custody_rows),
        "rfc3161_timestamp": tsa_info,
        "artifacts": [
            {
                "filename": e.filename,
                "sha256": e.sha256,
                "size_bytes": e.size_bytes,
                "mime_type": e.mime_type,
                "source_timezone": getattr(e, "source_timezone", None) or "UTC",
                "integrity_ok": e.integrity_ok,
            }
            for e in evidence_rows
        ],
    }
    signed = sign_bundle(payload)
    return Response(
        content=json.dumps(signed, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={case.reference}.veritas-proof.json"},
    )


@router.get("/{case_id}/report")
async def get_case_report(case_id: UUID, request: Request, token: str | None = Query(None), db: AsyncSession = Depends(get_db)):
    officer = await user_from_query_token(db, token, request)

    case = (await db.execute(select(Case).where(Case.id == case_id))).scalars().first()
    if not case:
        raise HTTPException(404, "Case not found")
    if not can_access_case(officer, case):
        raise HTTPException(403, "This case belongs to another jurisdiction.")

    leads = (await db.execute(
        select(Lead).where(Lead.case_id == case_id, Lead.status == "confirmed")
    )).scalars().all()
    contradictions = (await db.execute(
        select(Contradiction).where(Contradiction.case_id == case_id, Contradiction.status == "confirmed_material")
    )).scalars().all()

    pdf_bytes = build_case_report(case, leads, contradictions, officer)
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=report_{case.reference}.pdf"})

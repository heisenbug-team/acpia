"""
Database seed script for VERITAS Global.
Creates one demo user per role (admin, investigator1, supervisor1, auditor1) AND
idempotently seeds a global cross-border Singapore TRACE/FAIR demo case with
Pillow ELA forensics, multi-currency contradiction, timezone-mismatch candidate,
and code-mixed Singlish/ZH/MS/TA conversation timeline.
"""
import asyncio
import hashlib
import io
import logging
import os
import sys
from datetime import datetime, timezone, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from PIL import Image, PngImagePlugin
from sqlalchemy import select

from app.agents.authenticity import analyze_image_forensics, assess_authenticity
from app.core.custody import write_custody
from app.core.security import hash_password
from app.database import AsyncSessionLocal, create_tables
from app.models.case import Case
from app.models.contradiction import Contradiction
from app.models.conversation import Conversation, Message
from app.models.dispute import DisputeCode
from app.models.evidence import Evidence
from app.models.lead import Lead
from app.models.user import User

log = logging.getLogger("seed")
logging.basicConfig(level=logging.INFO)

# Demo accounts: Singapore national desk (original usernames), other countries,
# and one GLOBAL cross-border desk. All passwords are demo-only.
USERS = [
    {"username": "admin", "password": "password123", "role": "admin", "jurisdiction_code": "GLOBAL", "agency": "VERITAS Global Operations"},
    {"username": "investigator1", "password": "password123", "role": "investigator", "jurisdiction_code": "SG", "agency": "Singapore Police Force - Anti-Scam Command"},
    {"username": "supervisor1", "password": "password123", "role": "supervisor", "jurisdiction_code": "SG", "agency": "Singapore Police Force - Anti-Scam Command"},
    {"username": "auditor1", "password": "password123", "role": "auditor", "jurisdiction_code": "SG", "agency": "Singapore Independent Audit Office"},
    {"username": "investigator_in", "password": "password123", "role": "investigator", "jurisdiction_code": "IN", "agency": "Cyber Crime Cell, India"},
    {"username": "supervisor_in", "password": "password123", "role": "supervisor", "jurisdiction_code": "IN", "agency": "Cyber Crime Cell, India"},
    {"username": "investigator_us", "password": "password123", "role": "investigator", "jurisdiction_code": "US", "agency": "Digital Forensics Unit, United States"},
    {"username": "investigator_gb", "password": "password123", "role": "investigator", "jurisdiction_code": "GB", "agency": "National Cyber Crime Unit, United Kingdom"},
    {"username": "supervisor_gb", "password": "password123", "role": "supervisor", "jurisdiction_code": "GB", "agency": "National Cyber Crime Unit, United Kingdom"},
    {"username": "global1", "password": "password123", "role": "supervisor", "jurisdiction_code": "GLOBAL", "agency": "International Cross-Border Desk"},
]


def _make_demo_receipt_png() -> bytes:
    img = Image.new("RGB", (640, 320), color=(244, 247, 252))
    for x in range(40, 600):
        for y in range(40, 110):
            img.putpixel((x, y), (26, 58, 107))
    for x in range(260, 460):
        for y in range(160, 220):
            img.putpixel((x, y), (220, 50, 50))
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Software", "Canva")
    buf = io.BytesIO()
    img.save(buf, format="PNG", pnginfo=meta)
    return buf.getvalue()


async def seed_demo_case(db, investigator_id):
    ref = "TRACE-2026-SG01"
    existing = (await db.execute(select(Case).where(Case.reference == ref))).scalar_one_or_none()
    if existing:
        return

    now = datetime.now(timezone.utc)
    case = Case(
        reference=ref,
        title="Cross-Border PayNow / Rental Deposit Dispute (SG ↔ MY)",
        status="under_review",
        case_type="fair",
        module="trace",
        jurisdiction_code="SG",
        created_by=investigator_id,
    )
    db.add(case)
    await db.flush()

    db.add(DisputeCode(
        case_id=case.id, role="complainant", code="VER-SG01-DEMO-C",
        scope_summary="PayNow transfer S$4,500 & Telegram rental chat (Dec 2026)", created_by=investigator_id,
    ))
    db.add(DisputeCode(
        case_id=case.id, role="respondent", code="VER-SG01-DEMO-R",
        scope_summary="PayNow transfer S$4,500 & Telegram rental chat (Dec 2026)", created_by=investigator_id,
    ))

    png_bytes = _make_demo_receipt_png()
    png_sha = hashlib.sha256(png_bytes).hexdigest()
    forensics = analyze_image_forensics(png_bytes, {"software": "Canva"})

    ev_comp = Evidence(
        case_id=case.id,
        filename="paynow_receipt_claim.png",
        mime_type="image/png",
        size_bytes=len(png_bytes),
        sha256=png_sha,
        integrity_ok=True,
        storage_path="",
        exif={"software": "Canva", "width": 640, "height": 320},
        forensics=forensics,
        description="Digital payment receipt screenshot showing S$4,500 transfer header.",
        ocr_text="PayNow Transfer SGD 4,500.00 Ref: PN-882910",
        relevance=0.91,
        processed=True,
        submitter_role="complainant",
        source_timezone="Asia/Singapore",
        claimed_at=now - timedelta(days=2),
    )
    ev_comp.authenticity_indicators = assess_authenticity(ev_comp, content=png_bytes)
    db.add(ev_comp)
    await db.flush()

    csv_sha = hashlib.sha256(b"demo-paynow-bank-csv").hexdigest()
    ev_resp = Evidence(
        case_id=case.id,
        filename="ocbc_statement_export.csv",
        mime_type="text/csv",
        size_bytes=1240,
        sha256=csv_sha,
        integrity_ok=True,
        storage_path="",
        exif={},
        forensics={},
        description="Verified bank CSV ledger export (SGD 500 refund entry).",
        ocr_text="2026-12-01,SGD 500.00,Refund Partial",
        relevance=0.88,
        processed=True,
        submitter_role="respondent",
        source_timezone="Asia/Kuala_Lumpur",
        claimed_at=now - timedelta(days=2, hours=8),
    )
    db.add(ev_resp)
    await db.flush()

    convo = Conversation(
        case_id=case.id,
        evidence_id=ev_resp.id,
        platform="telegram_json",
        participants=["Complainant_SG", "Agent_MY"],
        first_at=now - timedelta(days=3),
        last_at=now - timedelta(days=1),
        message_count=4,
        trajectory=1.45,
        drift_ratio=2.1,
        code_switch_slope=0.14,
        code_switch_delta=0.28,
        code_switch_direction="toward_code_mix",
        source_timezone="Asia/Singapore",
        module="trace",
        dominant_language="Singlish",
        language_profile={
            "windows": [0.12, 0.20, 0.35, 0.40],
            "confidence": 0.78,
            "language_tags": ["EN", "Singlish", "ZH", "MS"],
        },
    )
    db.add(convo)
    await db.flush()

    sample_msgs = [
        (0, "Agent_MY", now - timedelta(days=3), "trust_hook", 0.74, "EN", ["EN"], 0.05),
        (1, "Agent_MY", now - timedelta(days=2, hours=12), "urgency_pressure", 0.81, "en_sg", ["EN", "Singlish"], 0.35),
        (2, "Agent_MY", now - timedelta(days=2), "payment_diversion", 0.88, "zh", ["EN", "ZH", "Singlish"], 0.55),
        (3, "Agent_MY", now - timedelta(days=1), "extortion_demand", 0.79, "ms", ["EN", "MS"], 0.42),
    ]
    for idx, sender, sat, stg, conf, lang, tags, share in sample_msgs:
        db.add(Message(
            conversation_id=convo.id, idx=idx, sender=sender, sent_at=sat,
            char_count=48, stage=stg, stage_conf=conf, evidence_span=f"L{idx+1}",
            language=lang, tamil_share=share, source_timezone="Asia/Singapore", language_tags=tags,
        ))

    db.add(Lead(
        case_id=case.id,
        kind="trace_escalation",
        summary="[TRACE] Behavioural escalation trajectory rises across Telegram/PayNow thread (EN, Singlish, ZH, MS)",
        confidence=0.81,
        confidence_ci=0.12,
        signals={"module": "trace", "language_tags": ["EN", "Singlish", "ZH", "MS"]},
        source_ids=[ev_comp.id, ev_resp.id],
        status="proposed",
    ))

    db.add(Contradiction(
        case_id=case.id,
        kind="financial_claim_mismatch",
        summary="FX-normalized financial discrepancy: Complainant records cite SGD 4,500.00 (~USD 3,358.21), whereas Respondent records show SGD 500.00 (~USD 373.13).",
        severity="high",
        confidence=0.84,
        caveat="Split installment payments, bank FX spreads, or partial CSV date filters can produce mismatches without fabrication.",
        source_ids=[ev_comp.id, ev_resp.id],
        signals={
            "fx_normalized": {
                "base_currency": "USD",
                "target_currency": "SGD",
                "fx_source": "frankfurter",
                "complainant_max_usd": 3358.21,
                "complainant_max_target": 4500.0,
                "respondent_max_usd": 373.13,
                "respondent_max_target": 500.0,
            }
        },
        status="proposed",
    ))

    db.add(Contradiction(
        case_id=case.id,
        kind="cross_party_sequence_diff",
        summary="Message sequence divergence between telegram_comp.json and telegram_resp.json: 1 absent from Respondent export, 1 divergent/edited.",
        severity="high",
        confidence=0.88,
        caveat="Users occasionally delete messages locally or export overlapping date windows.",
        source_ids=[ev_comp.id, ev_resp.id],
        signals={
            "complainant_file": "telegram_comp.json",
            "respondent_file": "telegram_resp.json",
            "diff_items": [
                {
                    "status": "missing_in_respondent",
                    "sender": "Agent_MY",
                    "timestamp_utc": (now - timedelta(days=2)).isoformat(),
                    "complainant_preview": "Transfer S$4,500 to PayNow [PHONE_1] lah, urgent!",
                    "respondent_preview": None,
                },
                {
                    "status": "edited_or_divergent",
                    "sender": "Agent_MY",
                    "timestamp_utc": (now - timedelta(days=1)).isoformat(),
                    "complainant_preview": "No refund unless you pay admin fee.",
                    "respondent_preview": "Refund S$500 processed as agreed.",
                },
            ],
        },
        status="proposed",
    ))

    await write_custody(
        db, case.id, investigator_id, "DISPUTE_OPENED", "case", case.id,
        {"reference": ref, "jurisdiction": "SG", "module": "trace"},
    )
    await write_custody(
        db, case.id, investigator_id, "HASH_VERIFIED", "evidence", ev_comp.id,
        {"sha256": png_sha, "source_timezone": "Asia/Singapore"},
    )
    await db.commit()
    log.info(f"Seeded global demo case: {ref}")


async def seed_users(ensure_tables: bool = True):
    if ensure_tables:
        log.info("Ensuring tables + append-only role exist...")
        await create_tables()

    inv_id = None
    async with AsyncSessionLocal() as db:
        for u in USERS:
            existing = (await db.execute(
                select(User).where(User.username == u["username"])
            )).scalar_one_or_none()
            if existing:
                existing.jurisdiction_code = u["jurisdiction_code"]
                existing.agency = u["agency"]
                if u["username"] == "investigator1":
                    inv_id = existing.id
                continue
            new_u = User(
                username=u["username"],
                password_hash=hash_password(u["password"]),
                role=u["role"],
                jurisdiction_code=u["jurisdiction_code"],
                agency=u["agency"],
            )
            db.add(new_u)
            await db.flush()
            if u["username"] == "investigator1":
                inv_id = new_u.id
            log.info(f"Created user: {u['username']} / {u['password']}  role={u['role']}")
        await db.commit()

        if inv_id:
            await seed_demo_case(db, inv_id)

    log.info("Seeding complete.")
    log.info("Login with any of: " + ", ".join(f"{u['username']}/{u['password']}" for u in USERS))


if __name__ == "__main__":
    asyncio.run(seed_users())

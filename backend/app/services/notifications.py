"""Citizen stage notifications across Email (integrated Resend/SMTP) and SMS (Twilio / Webhook / log)."""
from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.custody import write_custody
from app.models.seal import SealedReport
from app.services import email as email_svc

log = logging.getLogger("veritas.notifications")


def _format_sms_body(reference: str, stage_label: str, detail: str, case_reference: str | None = None) -> str:
    prefix = f"VERITAS [{reference}]"
    if case_reference:
        prefix += f" ({case_reference})"
    msg = f"{prefix} {stage_label}: {detail}"
    return msg[:320]


async def send_sms(phone: str, message: str) -> dict:
    """Send SMS via Twilio REST API or SMS_WEBHOOK_URL, falling back cleanly to structured log."""
    cleaned = (phone or "").strip()
    if not cleaned:
        return {"sent": False, "provider": "none"}

    sid = settings.TWILIO_ACCOUNT_SID
    tok = settings.TWILIO_AUTH_TOKEN
    frm = settings.TWILIO_FROM_NUMBER
    if sid and tok and frm:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                    auth=(sid, tok),
                    data={"From": frm, "To": cleaned, "Body": message},
                )
                resp.raise_for_status()
                log.info(f"✅ Twilio SMS sent to {cleaned}")
                return {"sent": True, "provider": "twilio"}
        except Exception as e:
            log.warning(f"Twilio SMS failed for {cleaned}: {e}")

    if settings.SMS_WEBHOOK_URL:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    settings.SMS_WEBHOOK_URL,
                    json={"to": cleaned, "message": message},
                )
                resp.raise_for_status()
                log.info(f"✅ Webhook SMS sent to {cleaned}")
                return {"sent": True, "provider": "webhook"}
        except Exception as e:
            log.warning(f"SMS webhook failed for {cleaned}: {e}")

    log.info(f"[SMS LOG-ONLY] Would have texted {cleaned}: {message}")
    return {"sent": False, "provider": "log_only", "message_preview": message}


async def notify_report_contacts(
    *,
    email: Optional[str],
    phone: Optional[str],
    reference: str,
    stage: str,
    stage_label: str,
    detail: str,
    jurisdiction_code: str,
    case_reference: Optional[str] = None,
) -> dict:
    """Deliver both email and SMS stage updates to a single citizen contact."""
    channels: list[str] = []
    email_sent = False
    sms_res: dict = {"sent": False, "provider": "none"}

    if email:
        email_sent = await email_svc.send_case_stage_update(
            email=email,
            reference=reference,
            stage=stage,
            stage_label=stage_label,
            detail=detail,
            jurisdiction_code=jurisdiction_code,
            seal_url=settings.SEAL_URL,
            case_reference=case_reference,
        )
        channels.append("email")

    if phone:
        sms_msg = _format_sms_body(reference, stage_label, detail, case_reference)
        sms_res = await send_sms(phone, sms_msg)
        channels.append("sms")

    return {"channels": channels, "email_sent": email_sent, "sms": sms_res}


async def notify_case_citizens(
    db: AsyncSession,
    case_id: UUID,
    *,
    stage: str,
    stage_label: str,
    detail: str,
    jurisdiction_code: str,
    case_reference: Optional[str] = None,
    actor_id: Optional[UUID] = None,
) -> list[dict]:
    """Notify all citizens whose SealedReports are linked to `case_id` via Email & SMS."""
    reports = (await db.execute(
        select(SealedReport).where(SealedReport.claimed_by == case_id)
    )).scalars().all()

    deliveries: list[dict] = []
    for rep in reports:
        email = getattr(rep, "contact", None)
        phone = getattr(rep, "contact_phone", None)
        if not email and not phone:
            continue
        res = await notify_report_contacts(
            email=email,
            phone=phone,
            reference=rep.reference,
            stage=stage,
            stage_label=stage_label,
            detail=detail,
            jurisdiction_code=jurisdiction_code,
            case_reference=case_reference,
        )
        deliveries.append({"report_reference": rep.reference, **res})
        try:
            await write_custody(
                db,
                case_id,
                actor_id,
                "CITIZEN_STAGE_NOTIFIED",
                "case",
                case_id,
                detail={
                    "stage": stage,
                    "stage_label": stage_label,
                    "report_reference": rep.reference,
                    "channels": res["channels"],
                },
            )
        except Exception as e:
            log.debug(f"Could not write notification custody entry: {e}")

    return deliveries

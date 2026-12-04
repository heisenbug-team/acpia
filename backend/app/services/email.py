"""
VERITAS Global — Email Notification Service
Dual-provider free email:
1. Resend Free Tier HTTPS API (3,000/mo, avoids PaaS SMTP port blocks) when RESEND_API_KEY is set
2. Gmail SMTP with App Password fallback (aiosmtplib + TLS port 587)
"""
import html
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

import httpx

log = logging.getLogger("veritas.email")


async def _send(to: str, subject: str, html_body: str, text_body: str) -> bool:
    """Internal: compose and send an email via Resend HTTPS API or Gmail SMTP."""
    from app.config import settings

    if settings.RESEND_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                    json={
                        "from": settings.SMTP_FROM or "VERITAS Global <onboarding@resend.dev>",
                        "to": [to],
                        "subject": subject,
                        "html": html_body,
                        "text": text_body,
                    },
                )
                resp.raise_for_status()
                log.info(f"✅ Resend email sent: '{subject}' → {to}")
                return True
        except Exception as e:
            log.warning(f"Resend API failed, trying SMTP fallback: {e}")

    if not settings.SMTP_ENABLED or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        log.info(f"[EMAIL DISABLED] Would have sent '{subject}' to {to}")
        return False

    try:
        import aiosmtplib

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM
        msg["To"] = to
        msg.attach(MIMEText(text_body, "plain"))
        msg.attach(MIMEText(html_body, "html"))

        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            start_tls=True,
            username=settings.SMTP_USER,
            password=settings.SMTP_PASSWORD,
        )
        log.info(f"✅ SMTP email sent: '{subject}' → {to}")
        return True
    except Exception as e:
        log.error(f"❌ Email failed to {to}: {e}")
        return False


async def send_complaint_receipt(
    email: str,
    reference: str,
    statement: Optional[str],
    artifact_count: int,
    seal_url: str,
) -> bool:
    """
    Email #1 — Sent to the complainant immediately after their report is sealed.
    Contains the reference code and a summary of what was submitted.
    """
    subject = f"[VERITAS] Your Complaint Reference: {reference}"
    safe_ref = html.escape(reference, quote=True)
    safe_seal_url = html.escape(seal_url, quote=True)

    statement_section = (
        f"<p><strong>Your Statement:</strong><br>{html.escape(statement, quote=True)}</p>"
        if statement else ""
    )

    html_body = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {{ font-family: 'Segoe UI', Arial, sans-serif; background: #f5f6fa; margin: 0; padding: 0; }}
    .email-wrapper {{ max-width: 600px; margin: 32px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.1); }}
    .header {{ background: #1a3a6b; padding: 28px 32px; }}
    .header h1 {{ color: #fff; margin: 0; font-size: 1.4rem; }}
    .header p {{ color: #a8c0e8; margin: 4px 0 0; font-size: 0.875rem; }}
    .body {{ padding: 28px 32px; }}
    .ref-box {{ background: #f0f4ff; border: 2px solid #1a3a6b; border-radius: 6px; padding: 20px; text-align: center; margin: 20px 0; }}
    .ref-code {{ font-family: monospace; font-size: 1.5rem; font-weight: 700; color: #1a3a6b; letter-spacing: 0.08em; }}
    .detail-row {{ display: flex; padding: 8px 0; border-bottom: 1px solid #e8eaf0; }}
    .detail-label {{ font-weight: 600; color: #555; width: 180px; flex-shrink: 0; }}
    .detail-value {{ color: #222; }}
    .alert {{ background: #fff8e1; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 4px; margin: 16px 0; font-size: 0.875rem; }}
    .footer {{ background: #f5f6fa; padding: 16px 32px; font-size: 0.75rem; color: #888; border-top: 1px solid #e8eaf0; }}
    p {{ color: #333; line-height: 1.6; }}
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="header">
      <h1>VERITAS Global Evidence System</h1>
      <p>Your complaint has been successfully registered and cryptographically sealed.</p>
    </div>
    <div class="body">
      <p>Dear Complainant,</p>
      <p>Your complaint has been received and cryptographically sealed in the VERITAS evidence ledger. Your evidence cannot be tampered with. Below is your official reference code — please save it.</p>

      <div class="ref-box">
        <div style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: #666; margin-bottom: 6px;">Your Official Reference Code</div>
        <div class="ref-code">{safe_ref}</div>
        <p style="font-size: 0.8rem; color: #555; margin: 8px 0 0;">Present this code to the investigating authority or use it to track your report.</p>
      </div>

      <h3 style="color: #1a3a6b; margin-top: 24px;">Submission Summary</h3>
      <div>
        <div class="detail-row">
          <span class="detail-label">Reference Code</span>
          <span class="detail-value">{safe_ref}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Evidence Files Sealed</span>
          <span class="detail-value">{artifact_count} file(s) — SHA-256 fingerprint recorded</span>
        </div>
        {statement_section}
      </div>

      <div class="alert">
        <strong>What happens next?</strong><br>
        An investigator will review your submission and verify the cryptographic integrity of your evidence. You may be contacted if further information is required.
      </div>

      <p style="font-size: 0.875rem; color: #555;">
        To track your report status, visit: <a href="{safe_seal_url}/track" style="color: #1a3a6b;">{safe_seal_url}/track</a>
      </p>
    </div>
    <div class="footer">
      VERITAS Global — Evidence you can trust. Investigation you can defend.<br>
      This is an automated message. Do not reply to this email.
    </div>
  </div>
</body>
</html>
"""

    text_body = f"""
VERITAS Global — Complaint Registered

Your Reference Code: {reference}

Evidence Files Sealed: {artifact_count} file(s)
{f"Your Statement: {statement}" if statement else ""}

What happens next: An investigator will review your submission.
Track your report at: {seal_url}/track

This is an automated message. Do not reply.
"""
    return await _send(email, subject, html_body, text_body)


async def send_respondent_invite(
    email: str,
    respondent_code: str,
    case_reference: str,
    scope_summary: str,
    seal_url: str,
) -> bool:
    """
    Email #2 — Sent to the accused/respondent with their dispute portal code.
    Gives them the link to submit their side of the evidence.
    """
    subject = f"[VERITAS] A Complaint Involves You — Your Case Code: {respondent_code}"
    dispute_url = f"{seal_url}/dispute"
    safe_rc = html.escape(respondent_code, quote=True)
    safe_scope = html.escape(scope_summary, quote=True)
    safe_case_ref = html.escape(case_reference, quote=True)
    safe_dispute_url = html.escape(dispute_url, quote=True)

    html_body = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {{ font-family: 'Segoe UI', Arial, sans-serif; background: #f5f6fa; margin: 0; padding: 0; }}
    .email-wrapper {{ max-width: 600px; margin: 32px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.1); }}
    .header {{ background: #7c3aed; padding: 28px 32px; }}
    .header h1 {{ color: #fff; margin: 0; font-size: 1.4rem; }}
    .header p {{ color: #c4b5fd; margin: 4px 0 0; font-size: 0.875rem; }}
    .body {{ padding: 28px 32px; }}
    .code-box {{ background: #faf5ff; border: 2px solid #7c3aed; border-radius: 6px; padding: 20px; text-align: center; margin: 20px 0; }}
    .code-value {{ font-family: monospace; font-size: 1.4rem; font-weight: 700; color: #7c3aed; letter-spacing: 0.08em; }}
    .scope-box {{ background: #f0fdf4; border-left: 4px solid #16a34a; padding: 14px 18px; border-radius: 4px; margin: 16px 0; }}
    .rights-box {{ background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 16px; margin: 16px 0; }}
    .rights-box ul {{ margin: 8px 0 0; padding-left: 20px; font-size: 0.875rem; line-height: 1.8; }}
    .btn {{ display: inline-block; background: #7c3aed; color: #fff; padding: 14px 28px; border-radius: 6px; text-decoration: none; font-weight: 700; font-size: 1rem; margin: 8px 0; }}
    .footer {{ background: #f5f6fa; padding: 16px 32px; font-size: 0.75rem; color: #888; border-top: 1px solid #e8eaf0; }}
    p {{ color: #333; line-height: 1.6; }}
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="header">
      <h1>VERITAS Global — Respondent Notice</h1>
      <p>You have been identified in a complaint. You have the right to submit your evidence.</p>
    </div>
    <div class="body">
      <p>Dear Respondent,</p>
      <p>A complaint has been filed that involves you. Under the VERITAS Blind Dual Submission system, <strong>you have the right to submit your own evidence and statement</strong> — separately and confidentially.</p>

      <div class="code-box">
        <div style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: #666; margin-bottom: 6px;">Your Personal Respondent Code</div>
        <div class="code-value">{safe_rc}</div>
        <p style="font-size: 0.8rem; color: #555; margin: 8px 0 0;">Use this code to access your portal. Do not share this code.</p>
      </div>

      <div class="scope-box">
        <strong>Case Scope:</strong><br>
        {safe_scope}
      </div>

      <p style="text-align: center; margin: 24px 0;">
        <a href="{safe_dispute_url}" class="btn">Submit Your Evidence → {safe_dispute_url}</a>
      </p>

      <div class="rights-box">
        <strong>Your Rights Under Blind Dual Submission:</strong>
        <ul>
          <li>You will <strong>not</strong> see the complainant's evidence, and they will not see yours.</li>
          <li>You are <strong>not required</strong> to submit any files or statements.</li>
          <li>Declining to submit evidence is <strong>not evidence</strong> of culpability.</li>
          <li>Your submission is cryptographically sealed independently.</li>
        </ul>
      </div>

      <p style="font-size: 0.8rem; color: #666;">Case Reference: <strong>{safe_case_ref}</strong></p>
    </div>
    <div class="footer">
      VERITAS Global — Evidence you can trust. Investigation you can defend.<br>
      This is an automated message. Do not reply to this email.
    </div>
  </div>
</body>
</html>
"""

    text_body = f"""
VERITAS Global — Respondent Notice

A complaint has been filed that involves you.

Your Respondent Code: {respondent_code}
Case Reference: {case_reference}
Case Scope: {scope_summary}

You have the right to submit your own evidence and statement.
Visit the dispute portal: {dispute_url}
Enter your code when prompted.

Your Rights:
- You will NOT see the complainant's evidence.
- You are NOT required to submit anything.
- Declining is NOT evidence of culpability.

This is an automated message. Do not reply.
"""
    return await _send(email, subject, html_body, text_body)


async def send_complainant_case_opened(
    email: str,
    complainant_code: str,
    case_reference: str,
    scope_summary: str,
    seal_url: str,
) -> bool:
    """
    Optional Email #3 — Sent to the complainant when a FAIR case is formally opened,
    giving them their complainant portal code to track and submit additional evidence.
    """
    subject = f"[VERITAS] Case Opened — Your Complainant Code: {complainant_code}"
    dispute_url = f"{seal_url}/dispute"
    safe_cc = html.escape(complainant_code, quote=True)
    safe_case_ref = html.escape(case_reference, quote=True)
    safe_scope = html.escape(scope_summary, quote=True)
    safe_dispute_url = html.escape(dispute_url, quote=True)

    html_body = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {{ font-family: 'Segoe UI', Arial, sans-serif; background: #f5f6fa; margin: 0; padding: 0; }}
    .email-wrapper {{ max-width: 600px; margin: 32px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.1); }}
    .header {{ background: #1a3a6b; padding: 28px 32px; }}
    .header h1 {{ color: #fff; margin: 0; font-size: 1.4rem; }}
    .header p {{ color: #a8c0e8; margin: 4px 0 0; font-size: 0.875rem; }}
    .body {{ padding: 28px 32px; }}
    .code-box {{ background: #f0f4ff; border: 2px solid #1a3a6b; border-radius: 6px; padding: 20px; text-align: center; margin: 20px 0; }}
    .code-value {{ font-family: monospace; font-size: 1.4rem; font-weight: 700; color: #1a3a6b; letter-spacing: 0.08em; }}
    .footer {{ background: #f5f6fa; padding: 16px 32px; font-size: 0.75rem; color: #888; border-top: 1px solid #e8eaf0; }}
    p {{ color: #333; line-height: 1.6; }}
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="header">
      <h1>VERITAS Global — Case Formally Opened</h1>
      <p>Your complaint has progressed to a formal investigation.</p>
    </div>
    <div class="body">
      <p>Dear Complainant,</p>
      <p>Your complaint has been formally escalated into a dual-submission investigation case. You may now submit additional evidence using your complainant code below.</p>

      <div class="code-box">
        <div style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: #666; margin-bottom: 6px;">Your Complainant Portal Code</div>
        <div class="code-value">{safe_cc}</div>
      </div>

      <p><strong>Case Reference:</strong> {safe_case_ref}</p>
      <p><strong>Case Scope:</strong> {safe_scope}</p>
      <p>Visit <a href="{safe_dispute_url}">{safe_dispute_url}</a> and enter your code to submit additional evidence.</p>
    </div>
    <div class="footer">
      VERITAS Global — Evidence you can trust. Investigation you can defend.<br>
      This is an automated message. Do not reply to this email.
    </div>
  </div>
</body>
</html>
"""
    text_body = f"""
VERITAS Global — Case Formally Opened

Your complaint has been escalated to a formal investigation.
Case Reference: {case_reference}
Case Scope: {scope_summary}

Your Complainant Code: {complainant_code}
Use it at: {dispute_url}

This is an automated message. Do not reply.
"""
    return await _send(email, subject, html_body, text_body)


async def send_case_stage_update(
    email: str,
    reference: str,
    stage: str,
    stage_label: str,
    detail: str,
    jurisdiction_code: str,
    seal_url: str,
    case_reference: Optional[str] = None,
) -> bool:
    """
    Stage-update email sent to a citizen whenever their sealed report / case
    advances through investigation milestones (accepted, counterparty sealed,
    finding confirmed, or cross-border referral).
    """
    subject = f"[VERITAS] Status Update ({reference}): {stage_label}"
    track_url = f"{seal_url}/track"
    safe_ref = html.escape(reference, quote=True)
    safe_stage = html.escape(stage, quote=True)
    safe_label = html.escape(stage_label, quote=True)
    safe_detail = html.escape(detail, quote=True)
    safe_jur = html.escape(jurisdiction_code, quote=True)
    safe_track = html.escape(track_url, quote=True)
    case_line = f"<p><strong>Case Reference:</strong> {html.escape(case_reference, quote=True)}</p>" if case_reference else ""

    html_body = f"""
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {{ font-family: 'Segoe UI', Arial, sans-serif; background: #f5f6fa; margin: 0; padding: 0; }}
    .email-wrapper {{ max-width: 600px; margin: 32px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.1); }}
    .header {{ background: #1a3a6b; padding: 24px 32px; color: #fff; }}
    .header h1 {{ margin: 0; font-size: 1.25rem; }}
    .body {{ padding: 26px 32px; color: #222; line-height: 1.6; }}
    .stage-pill {{ display: inline-block; background: #e0f2fe; color: #0369a1; font-weight: 700; padding: 6px 12px; border-radius: 4px; font-size: 0.85rem; margin-bottom: 14px; }}
    .footer {{ background: #f5f6fa; padding: 14px 32px; font-size: 0.75rem; color: #888; border-top: 1px solid #e8eaf0; }}
  </style>
</head>
<body>
  <div class="email-wrapper">
    <div class="header">
      <h1>VERITAS Global — Case Stage Update</h1>
    </div>
    <div class="body">
      <div class="stage-pill">{safe_label} ({safe_jur})</div>
      <p><strong>Seal Reference:</strong> <code>{safe_ref}</code></p>
      {case_line}
      <p>{safe_detail}</p>
      <p style="font-size: 0.875rem; color: #555;">
        Track live status anytime at: <a href="{safe_track}">{safe_track}</a>
      </p>
    </div>
    <div class="footer">
      VERITAS Global — Automated stage notification ({safe_stage}). Do not reply.
    </div>
  </div>
</body>
</html>
"""
    text_body = (
        f"VERITAS Global — Case Stage Update\n"
        f"Stage: {stage_label} ({jurisdiction_code})\n"
        f"Seal Reference: {reference}\n"
        + (f"Case Reference: {case_reference}\n" if case_reference else "")
        + f"\n{detail}\n\nTrack status: {track_url}\n"
    )
    return await _send(email, subject, html_body, text_body)

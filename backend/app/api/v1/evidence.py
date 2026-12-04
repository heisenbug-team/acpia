"""
Evidence API — upload, list, reveal.
/reveal endpoint logs access and increments the exposure counter.
"""
import hashlib
from pathlib import Path
from uuid import UUID
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.evidence import Evidence, Acquisition
from app.models.conversation import Conversation
from app.models.user import User
from app.core.security import get_current_user
from app.core.custody import write_custody
from app.core.tenancy import require_case_access
from app.core.timezone_utils import normalize_timezone
from app.config import settings
from app.services import storage

router = APIRouter(tags=["Evidence"])


class EvidenceOut(BaseModel):
    id: UUID
    filename: str
    mime_type: str
    size_bytes: int
    sha256: str
    integrity_ok: bool
    relevance: float | None
    revealed_count: int
    processed: bool
    description: str | None
    ocr_text: str | None = None
    exif: dict
    submitter_role: str | None = None
    source_timezone: str | None = "UTC"
    claimed_at: datetime | None = None
    authenticity_indicators: list = []
    forensics: dict = {}
    ela_heatmap_data_url: str | None = None
    ela_stats: dict | None = None
    editor_tags: list[str] = []
    resolution_profile: dict = {}


def _is_conversational_or_log(filename: str, mime_type: str) -> bool:
    lower = (filename or "").lower()
    return (
        (mime_type or "").startswith("text/")
        or mime_type in ("application/json", "message/rfc822", "application/csv")
        or lower.endswith((".txt", ".json", ".eml", ".csv"))
    )


@router.post("/cases/{case_id}/acquisitions")
async def register_acquisition(
    case_id: UUID,
    method: str = "direct_upload",
    device_info: str = "{}",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    import json
    await require_case_access(db, current_user, case_id)
    acq = Acquisition(
        case_id=case_id,
        method=method,
        device_profile=json.loads(device_info),
        operator_id=current_user.id,
    )
    db.add(acq)
    await db.commit()
    await db.refresh(acq)
    return {"acquisition_id": str(acq.id)}


@router.post("/cases/{case_id}/evidence")
async def upload_evidence(
    case_id: UUID,
    file: UploadFile = File(...),
    client_sha256: str = Form(""),
    acquisition_id: str = Form(""),
    submitter_role: str = Form(""),
    source_timezone: str = Form("UTC"),
    claimed_at: str = Form(""),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload evidence. Server recomputes SHA-256 and compares client hash.

    For a FAIR case, the blind dispute-submission channel only ever carries a
    hash — the file body never leaves the party's device. When an
    investigator formally acquires the full content afterward (device
    acquisition, forensic import), `submitter_role` tags which party it
    came from, so the Contradiction Agent can still tell the submissions
    apart. Leave blank for GUARD evidence, which has no "side"."""
    if submitter_role and submitter_role not in ("complainant", "respondent"):
        raise HTTPException(422, "submitter_role must be 'complainant' or 'respondent'.")
    # Check case exists & enforce jurisdiction tenancy
    case_obj = await require_case_access(db, current_user, case_id)
    case_module = getattr(case_obj, "module", None) or case_obj.case_type or "guard"
    norm_tz = normalize_timezone(source_timezone)
    parsed_claimed_at = None
    if claimed_at:
        try:
            parsed_claimed_at = datetime.fromisoformat(claimed_at.replace("Z", "+00:00"))
        except ValueError:
            parsed_claimed_at = None

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(413, "File too large")

    actual_sha256 = hashlib.sha256(content).hexdigest()
    integrity_ok = (not client_sha256) or (actual_sha256 == client_sha256)

    existing = (await db.execute(
        select(Evidence).where(Evidence.case_id == case_id, Evidence.sha256 == actual_sha256)
    )).scalar_one_or_none()
    if existing and existing.storage_path:
        raise HTTPException(409, "This exact file (same SHA-256) is already in this case.")

    # Strip any directory components from the client-supplied filename, then
    # upload to Cloudinary (Render's free tier has no persistent disk).
    safe_filename = Path(file.filename or "unknown").name or "unknown"
    mime_type = file.content_type or "application/octet-stream"
    uploaded = await storage.upload_bytes(content, safe_filename, mime_type, folder=f"cases/{case_id}")
    storage_path = uploaded["url"]

    if existing:
        # Hash-only submission (e.g. from Dispute/Pair) is now physically uploaded
            existing.storage_path = storage_path
            existing.size_bytes = len(content)
            existing.mime_type = file.content_type or "application/octet-stream"
            existing.source_timezone = norm_tz
            existing.processed = False
            if parsed_claimed_at:
                existing.claimed_at = parsed_claimed_at
            await write_custody(
                db, case_id, current_user.id,
                action="INGESTED" if integrity_ok else "INTEGRITY_FAILED",
                target_type="evidence",
                target_id=existing.id,
                detail={"sha256": actual_sha256, "filename": safe_filename, "matched_hash": True, "source_timezone": norm_tz},
            )
            # Auto-create conversation if it's text/json/eml/csv and none exists yet
            if _is_conversational_or_log(existing.filename, existing.mime_type) and integrity_ok:
                existing_convo = (await db.execute(
                    select(Conversation).where(Conversation.evidence_id == existing.id)
                )).scalar_one_or_none()
                if not existing_convo:
                    convo = Conversation(
                        case_id=case_id, evidence_id=existing.id,
                        platform="unknown", participants=["user_a", "user_b"],
                        source_timezone=norm_tz, module=case_module,
                    )
                    db.add(convo)

            await db.commit()
            return {"id": str(existing.id), "sha256": existing.sha256, "matched_hash": True}

    # Create evidence record
    ev = Evidence(
        case_id=case_id,
        acquisition_id=UUID(acquisition_id) if acquisition_id else None,
        filename=safe_filename,
        mime_type=file.content_type or "application/octet-stream",
        size_bytes=len(content),
        sha256=actual_sha256,
        client_sha256=client_sha256 or None,
        integrity_ok=integrity_ok,
        storage_path=str(storage_path),
        submitter_role=submitter_role or None,
        source_timezone=norm_tz,
        claimed_at=parsed_claimed_at,
    )
    db.add(ev)
    await db.flush()

    action = "INGESTED" if integrity_ok else "INTEGRITY_FAILED"
    await write_custody(
        db, case_id, current_user.id,
        action=action,
        target_type="evidence",
        target_id=ev.id,
        detail={"sha256": actual_sha256, "filename": file.filename, "integrity_ok": integrity_ok, "source_timezone": norm_tz},
    )

    # Auto-create conversation for text/chat/json/eml/csv files
    if _is_conversational_or_log(ev.filename, ev.mime_type) and integrity_ok:
        convo = Conversation(
            case_id=case_id,
            evidence_id=ev.id,
            platform="unknown",
            participants=["user_a", "user_b"],  # narrative agent will refine
            source_timezone=norm_tz,
            module=case_module,
        )
        db.add(convo)

    await db.commit()

    return {
        "evidence_id": str(ev.id),
        "sha256": actual_sha256,
        "integrity_ok": integrity_ok,
        "integrity_status": action,
    }


@router.post("/cases/{case_id}/import")
async def import_zip(
    case_id: UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Import a forensic export ZIP — USB acquisition fallback."""
    import io
    import zipfile

    await require_case_access(db, current_user, case_id)

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(413, "File too large")
    imported = []

    acq = Acquisition(
        case_id=case_id,
        method="forensic_import",
        device_profile={"source_file": file.filename},
        operator_id=current_user.id,
    )
    db.add(acq)
    await db.flush()

    try:
        with zipfile.ZipFile(io.BytesIO(content)) as zf:
            infos = [i for i in zf.infolist() if not i.filename.endswith("/")]
            if len(infos) > 5000:
                raise HTTPException(413, "Archive has too many entries.")
            cumulative_unzipped = 0
            for info in infos:
                # Stream-read while enforcing actual decompressed byte cap (prevents spoofed header zip bombs)
                chunks: list[bytes] = []
                with zf.open(info) as entry_fp:
                    while True:
                        chunk = entry_fp.read(65536)
                        if not chunk:
                            break
                        cumulative_unzipped += len(chunk)
                        if cumulative_unzipped > max_bytes:
                            raise HTTPException(413, "Archive decompressed size exceeds maximum upload limit.")
                        chunks.append(chunk)
                file_bytes = b"".join(chunks)
                name = info.filename
                safe_entry_name = Path(name).name or "artifact"
                sha = hashlib.sha256(file_bytes).hexdigest()
                import mimetypes
                mime = mimetypes.guess_type(safe_entry_name)[0] or "application/octet-stream"

                uploaded = await storage.upload_bytes(
                    file_bytes, safe_entry_name, mime, folder=f"cases/{case_id}"
                )

                ev = Evidence(
                    case_id=case_id,
                    acquisition_id=acq.id,
                    filename=safe_entry_name,
                    source_path=name,
                    mime_type=mime,
                    size_bytes=len(file_bytes),
                    sha256=sha,
                    integrity_ok=True,
                    storage_path=uploaded["url"],
                )
                db.add(ev)
                await db.flush()

                await write_custody(
                    db, case_id, current_user.id,
                    action="INGESTED",
                    target_type="evidence",
                    target_id=ev.id,
                    detail={"sha256": sha, "source": name, "method": "forensic_import"},
                )

                if mime.startswith("text/"):
                    db.add(Conversation(
                        case_id=case_id, evidence_id=ev.id,
                        platform="unknown", participants=["user_a", "user_b"],
                    ))

                imported.append({"filename": Path(name).name, "sha256": sha})
    except zipfile.BadZipFile:
        raise HTTPException(400, "Invalid ZIP file")

    acq.completed_at = datetime.now(timezone.utc)
    await db.commit()
    return {"imported": len(imported), "files": imported}


@router.get("/cases/{case_id}/evidence", response_model=list[EvidenceOut])
async def list_evidence(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == "auditor":
        # Auditors verify ledger integrity, not evidence content (VERITAS §4.6:
        # "Metadata only"). Use GET /cases/{case_id}/audit for the chain view.
        raise HTTPException(403, "Evidence content is not accessible to the auditor role.")
    await require_case_access(db, current_user, case_id)
    result = await db.execute(
        select(Evidence).where(Evidence.case_id == case_id)
        .order_by(Evidence.created_at)
    )
    evs = result.scalars().all()
    out = []
    for e in evs:
        forensics = getattr(e, "forensics", None) or {}
        out.append(EvidenceOut(
            id=e.id, filename=e.filename, mime_type=e.mime_type,
            size_bytes=e.size_bytes, sha256=e.sha256,
            integrity_ok=e.integrity_ok, relevance=e.relevance,
            revealed_count=e.revealed_count, processed=e.processed,
            description=e.description, ocr_text=e.ocr_text, exif=e.exif or {},
            submitter_role=e.submitter_role,
            source_timezone=getattr(e, "source_timezone", None) or "UTC",
            claimed_at=e.claimed_at,
            authenticity_indicators=e.authenticity_indicators or [],
            forensics=forensics,
            ela_heatmap_data_url=forensics.get("ela_heatmap_data_url"),
            ela_stats=forensics.get("ela_stats"),
            editor_tags=forensics.get("editor_tags", []),
            resolution_profile=forensics.get("resolution_profile", {}),
        ))
    return out


@router.post("/evidence/{evidence_id}/reveal")
async def reveal_evidence(
    evidence_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Log the reveal action and increment exposure counter.
    Required before viewing file content — this is the investigator-welfare feature.
    """
    if current_user.role == "auditor":
        raise HTTPException(403, "Evidence content is not accessible to the auditor role.")
    result = await db.execute(select(Evidence).where(Evidence.id == evidence_id))
    ev = result.scalar_one_or_none()
    if not ev:
        raise HTTPException(404, "Evidence not found")
    await require_case_access(db, current_user, ev.case_id)

    ev.revealed_count += 1
    await write_custody(
        db, ev.case_id, current_user.id,
        action="VIEWED",
        target_type="evidence",
        target_id=ev.id,
        detail={"reveal_count": ev.revealed_count},
    )
    await db.commit()
    return {"revealed": True, "reveal_count": ev.revealed_count, "storage_path": ev.storage_path}

"""Cases API."""
import secrets
from datetime import datetime
from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_

from app.database import get_db
from app.models.case import Case
from app.models.conversation import Conversation
from app.models.evidence import Evidence
from app.models.lead import Lead
from app.models.user import User
from app.core.custody import write_custody
from app.core.jurisdictions import get_jurisdiction
from app.core.security import get_current_user, require_role
from app.core.tenancy import case_scope_clause, is_global, norm, require_case_access

router = APIRouter(prefix="/cases", tags=["Cases"])


class CaseIn(BaseModel):
    title: str
    module: str = "guard"
    jurisdiction_code: Optional[str] = None  # ignored for national officers — forced to their country


class ReferIn(BaseModel):
    to_jurisdiction: str
    reason: str


class CaseOut(BaseModel):
    id: UUID
    reference: str
    title: str
    status: str
    case_type: str = "guard"
    module: str = "guard"
    jurisdiction_code: str = "GLOBAL"
    shared_with: list[str] = []
    language_tags: list[str] = []
    created_at: datetime
    evidence_count: int = 0
    leads_pending: int = 0


async def _case_language_tags(db: AsyncSession, case_id: UUID) -> list[str]:
    convos = (await db.execute(
        select(Conversation).where(Conversation.case_id == case_id)
    )).scalars().all()
    tags: list[str] = []
    for c in convos:
        for t in (c.language_profile or {}).get("language_tags", []):
            if t not in tags:
                tags.append(t)
        if c.dominant_language and c.dominant_language not in tags:
            tags.append(c.dominant_language)
    return tags


@router.get("", response_model=list[CaseOut])
async def list_cases(
    module: Optional[str] = None,
    jurisdiction: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(Case).where(Case.status != "deleted")
    scope = case_scope_clause(current_user, Case)
    if scope is not None:
        q = q.where(scope)
    if module and module.lower() in ("guard", "fair", "trace", "civic"):
        q = q.where(Case.module == module.lower())
    if jurisdiction and jurisdiction.strip().upper() not in ("", "ALL", "GLOBAL"):
        jcode = get_jurisdiction(jurisdiction).code
        q = q.where(or_(Case.jurisdiction_code == jcode, Case.shared_with.contains([jcode])))
    result = await db.execute(q.order_by(Case.created_at.desc()))
    cases = result.scalars().all()

    output = []
    for c in cases:
        ev_count = (await db.execute(
            select(func.count(Evidence.id)).where(Evidence.case_id == c.id)
        )).scalar() or 0
        leads_pending = (await db.execute(
            select(func.count(Lead.id)).where(Lead.case_id == c.id, Lead.status == "proposed")
        )).scalar() or 0
        tags = await _case_language_tags(db, c.id)
        output.append(CaseOut(
            id=c.id,
            reference=c.reference,
            title=c.title,
            status=c.status,
            case_type=c.case_type,
            module=getattr(c, "module", None) or c.case_type or "guard",
            jurisdiction_code=getattr(c, "jurisdiction_code", None) or "GLOBAL",
            shared_with=list(c.shared_with or []),
            language_tags=tags,
            created_at=c.created_at,
            evidence_count=ev_count,
            leads_pending=leads_pending,
        ))
    return output


@router.post("", response_model=CaseOut)
async def create_case(
    body: CaseIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    year = datetime.now().year
    num = secrets.randbelow(9000) + 1000
    mod = body.module.lower() if body.module.lower() in ("guard", "fair", "trace", "civic") else "guard"
    ctype = "fair" if mod in ("fair", "trace", "civic") else "guard"
    case = Case(
        reference=f"CASE-{year}-{num:04d}",
        title=body.title,
        case_type=ctype,
        module=mod,
        jurisdiction_code=(get_jurisdiction(body.jurisdiction_code).code if is_global(current_user) and body.jurisdiction_code else norm(current_user.jurisdiction_code)),
        created_by=current_user.id,
    )
    db.add(case)
    await db.commit()
    await db.refresh(case)
    return CaseOut(
        id=case.id,
        reference=case.reference,
        title=case.title,
        status=case.status,
        case_type=case.case_type,
        module=case.module,
        jurisdiction_code=case.jurisdiction_code,
        created_at=case.created_at,
    )


@router.get("/{case_id}", response_model=CaseOut)
async def get_case(
    case_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    case = await require_case_access(db, current_user, case_id)

    ev_count = (await db.execute(
        select(func.count(Evidence.id)).where(Evidence.case_id == case.id)
    )).scalar() or 0
    leads_pending = (await db.execute(
        select(func.count(Lead.id)).where(Lead.case_id == case.id, Lead.status == "proposed")
    )).scalar() or 0
    tags = await _case_language_tags(db, case.id)

    return CaseOut(
        id=case.id,
        reference=case.reference,
        title=case.title,
        status=case.status,
        case_type=case.case_type,
        module=getattr(case, "module", None) or case.case_type or "guard",
        jurisdiction_code=getattr(case, "jurisdiction_code", None) or "GLOBAL",
        shared_with=list(case.shared_with or []),
        language_tags=tags,
        created_at=case.created_at,
        evidence_count=ev_count,
        leads_pending=leads_pending,
    )


@router.post("/{case_id}/refer")
async def refer_case(
    case_id: UUID,
    body: ReferIn,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role("supervisor", "admin")),
):
    """Cross-border referral (mutual legal assistance): grants another country's
    officers access to this case. Supervisor-only and written to the custody ledger."""
    case = await require_case_access(db, current_user, case_id)
    target = get_jurisdiction(body.to_jurisdiction).code
    if target == "GLOBAL" or target == case.jurisdiction_code:
        raise HTTPException(400, "Choose a different country to refer this case to.")
    if not body.reason.strip():
        raise HTTPException(400, "A referral reason is required for the custody record.")
    if target not in (case.shared_with or []):
        case.shared_with = [*(case.shared_with or []), target]
        await write_custody(
            db, case.id, current_user.id, "CASE_REFERRED_CROSS_BORDER", "case", case.id,
            {"from": case.jurisdiction_code, "to": target, "reason": body.reason.strip()},
        )
        from app.services.notifications import notify_case_citizens
        await notify_case_citizens(
            db, case.id,
            stage="referred_cross_border",
            stage_label=f"Case Referred Cross-Border ({case.jurisdiction_code} → {target})",
            detail=f"Your case {case.reference} was formally referred for cross-border cooperation with {target}.",
            jurisdiction_code=target,
            case_reference=case.reference,
            actor_id=current_user.id,
        )
        await db.commit()
    return {"case_id": str(case.id), "jurisdiction_code": case.jurisdiction_code, "shared_with": case.shared_with}

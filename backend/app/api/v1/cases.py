"""Cases API."""
import secrets
from datetime import datetime
from typing import Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.models.case import Case
from app.models.conversation import Conversation
from app.models.evidence import Evidence
from app.models.lead import Lead
from app.models.user import User
from app.core.security import get_current_user

router = APIRouter(prefix="/cases", tags=["Cases"])


class CaseIn(BaseModel):
    title: str
    module: str = "guard"
    jurisdiction_code: str = "GLOBAL"


class CaseOut(BaseModel):
    id: UUID
    reference: str
    title: str
    status: str
    case_type: str = "guard"
    module: str = "guard"
    jurisdiction_code: str = "GLOBAL"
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
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(Case).where(Case.status != "deleted")
    if module and module.lower() in ("guard", "fair", "trace", "civic"):
        q = q.where(Case.module == module.lower())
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
        jurisdiction_code=(body.jurisdiction_code or "GLOBAL").upper(),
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
    result = await db.execute(select(Case).where(Case.id == case_id))
    case = result.scalar_one_or_none()
    if not case:
        raise HTTPException(404, "Case not found")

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
        language_tags=tags,
        created_at=case.created_at,
        evidence_count=ev_count,
        leads_pending=leads_pending,
    )

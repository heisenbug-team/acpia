import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.jurisdictions import get_jurisdiction
from app.core.ratelimit import rate_limit
from app.core.security import get_current_user, issue_token, verify_password
from app.core.tenancy import GLOBAL, norm
from app.database import get_db
from app.models.user import User

log = logging.getLogger("veritas.auth")
router = APIRouter(prefix="/auth", tags=["auth"])


class LoginRequest(BaseModel):
    username: str
    password: str
    # Country picked on the login screen. Optional for backwards compatibility;
    # when given it must match the officer's accredited jurisdiction.
    country: Optional[str] = None


def _profile(user: User) -> dict:
    code = norm(user.jurisdiction_code)
    j = get_jurisdiction(code).to_dict()
    return {
        "username": user.username,
        "role": user.role,
        "agency": user.agency,
        "jurisdiction_code": code,
        "is_global_desk": code == GLOBAL or user.role == "admin",
        "jurisdiction": j,
    }


@router.post("/login", dependencies=[Depends(rate_limit(10, 60))])
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = (await db.execute(select(User).where(User.username == req.username))).scalars().first()

    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    home = norm(user.jurisdiction_code)
    chosen = get_jurisdiction(req.country).code if req.country and req.country.strip().upper() not in ("", "AUTO") else home
    if home != GLOBAL and user.role != "admin" and chosen != home:
        raise HTTPException(
            status_code=403,
            detail=f"This account is accredited for {home}, not {chosen}. Select your own country.",
        )

    token = issue_token(str(user.id), user.role, home)
    return {"token": token, "access_token": token, **_profile(user)}


@router.get("/me")
async def me(current_user: User = Depends(get_current_user)):
    """Who am I, and which jurisdiction (legal framework, hotlines, timezone) am I working under?"""
    return _profile(current_user)

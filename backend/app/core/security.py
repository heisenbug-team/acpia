import uuid
from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db


def hash_password(p: str) -> str:
    pwd_bytes = p.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode("utf-8")


def verify_password(p: str, h: str) -> bool:
    try:
        pwd_bytes = p.encode("utf-8")[:72]
        h_bytes = h.encode("utf-8")
        return bcrypt.checkpw(pwd_bytes, h_bytes)
    except Exception:
        return False


def issue_token(user_id: str, role: str, jurisdiction: str = "GLOBAL") -> str:
    return jwt.encode(
        {
            "sub": str(user_id),
            "role": role,
            "jur": jurisdiction,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES),
        },
        settings.jwt_secret,
        algorithm=settings.JWT_ALGORITHM,
    )


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.JWT_ALGORITHM])


security = HTTPBearer()


# Path params that identify a record belonging to a case → model with .case_id.
_CHILD_PARAMS = {
    "lead_id": "app.models.lead:Lead",
    "evidence_id": "app.models.evidence:Evidence",
    "convo_id": "app.models.conversation:Conversation",
    "contradiction_id": "app.models.contradiction:Contradiction",
    "request_id": "app.models.cosign:CoSignRequest",
}


async def enforce_case_tenancy(db: AsyncSession, user, path_params: dict) -> None:
    """Central tenancy gate: any route touching a case (directly or via a child
    record) is denied unless the officer's jurisdiction owns/was referred it."""
    import importlib
    from app.core.tenancy import can_access_case, is_global
    from app.models.case import Case

    if is_global(user):
        return
    case_id = path_params.get("case_id")
    if not case_id:
        for param, target in _CHILD_PARAMS.items():
            if param in path_params:
                mod, cls = target.split(":")
                model = getattr(importlib.import_module(mod), cls)
                try:
                    row = (await db.execute(select(model.case_id).where(model.id == uuid.UUID(str(path_params[param]))))).first()
                except ValueError:
                    return
                case_id = row[0] if row else None
                break
    if not case_id:
        return
    try:
        case = (await db.execute(select(Case).where(Case.id == uuid.UUID(str(case_id))))).scalar_one_or_none()
    except ValueError:
        return
    if case is not None and not can_access_case(user, case):
        raise HTTPException(403, "This case belongs to another jurisdiction. Request a formal cross-border referral.")


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
):
    """Real DB-backed auth dependency. Decodes the JWT, then loads the User row
    so every handler gets an actual ORM object — not a stand-in."""
    from app.models.user import User

    try:
        payload = decode_token(credentials.credentials)
        user_id = payload.get("sub")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    result = await db.execute(select(User).where(User.id == uuid.UUID(user_id)))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists")
    await enforce_case_tenancy(db, user, request.path_params)
    return user


def require_role(*roles: str):
    """Dependency factory: raises 403 unless current_user.role is one of `roles`."""

    async def _check(current_user=Depends(get_current_user)):
        if current_user.role not in roles:
            raise HTTPException(
                status_code=403,
                detail=f"This action requires one of: {', '.join(roles)}. Your role is '{current_user.role}'.",
            )
        return current_user

    return _check

"""Jurisdiction tenancy — every officer belongs to one country/agency.

Model (data-residency by country):
  * A user has a home ``jurisdiction_code`` (ISO 3166-1 alpha-2, e.g. "SG", "IN").
  * ``GLOBAL`` marks an international / cross-border desk: sees every case.
  * Case access = same country OR the case was formally *referred* to the
    user's country (mutual legal assistance, stored in ``Case.shared_with``).
  * Citizens' sealed reports are routed to the country they selected.

Pure functions here so they are trivially unit-testable.
"""
from __future__ import annotations

GLOBAL = "GLOBAL"


def norm(code: str | None) -> str:
    return (code or GLOBAL).strip().upper() or GLOBAL


def is_global(user) -> bool:
    return norm(getattr(user, "jurisdiction_code", GLOBAL)) == GLOBAL or user.role == "admin"


def can_access_jurisdiction(user, code: str | None, shared_with: list[str] | None = None) -> bool:
    if is_global(user):
        return True
    mine = norm(user.jurisdiction_code)
    return norm(code) == mine or mine in {norm(c) for c in (shared_with or [])}


def can_access_case(user, case) -> bool:
    return can_access_jurisdiction(
        user, getattr(case, "jurisdiction_code", GLOBAL), getattr(case, "shared_with", None)
    )


def case_scope_clause(user, case_model):
    """SQLAlchemy WHERE clause restricting a Case query to the user's tenant (or None = no limit)."""
    if is_global(user):
        return None
    from sqlalchemy import or_

    mine = norm(user.jurisdiction_code)
    return or_(case_model.jurisdiction_code == mine, case_model.shared_with.contains([mine]))


def report_scope_clause(user, report_model):
    """Sealed-report routing: officers see only reports sealed for their own country."""
    if is_global(user):
        return None
    return report_model.jurisdiction_code == norm(user.jurisdiction_code)


async def require_case_access(db, user, case_id):
    """Load a Case by ID and enforce jurisdiction tenancy (404 if missing, 403 if foreign)."""
    from fastapi import HTTPException
    from sqlalchemy import select
    from app.models.case import Case

    case = (await db.execute(select(Case).where(Case.id == case_id))).scalar_one_or_none()
    if not case:
        raise HTTPException(404, "Case not found")
    if not can_access_case(user, case):
        raise HTTPException(403, "This case belongs to another jurisdiction.")
    return case

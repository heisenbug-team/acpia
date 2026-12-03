"""Global Platform APIs — Location-Aware Jurisdictions, FX Rates & Ed25519 Public Key."""
from typing import Optional
from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.currency import convert_amount, get_fx_rates
from app.core.jurisdictions import get_jurisdiction, list_jurisdictions, resolve_jurisdiction
from app.core.signing import get_public_key_info, verify_bundle

router = APIRouter(tags=["Global"])


@router.get("/jurisdictions")
async def get_all_jurisdictions():
    """Return all ~249 ISO countries/territories with legal framework & emergency defaults."""
    return {"jurisdictions": list_jurisdictions()}


@router.get("/jurisdictions/resolve")
async def resolve_location_jurisdiction(
    country: Optional[str] = Query(None, description="ISO 3166-1 alpha-2 country code or AUTO"),
    timezone: Optional[str] = Query(None, description="IANA timezone e.g. Asia/Singapore"),
    locale: Optional[str] = Query(None, description="Browser BCP-47 locale e.g. en-SG"),
):
    """Resolve user location to full legal compliance & emergency helpline profile."""
    profile = resolve_jurisdiction(country=country, timezone=timezone, locale=locale)
    return profile.to_dict()


@router.get("/jurisdictions/{code}")
async def get_one_jurisdiction(code: str):
    return get_jurisdiction(code).to_dict()


@router.get("/fx/rates")
async def fx_rates(base: str = "USD"):
    rates, source = await get_fx_rates()
    if base.upper() != "USD" and base.upper() in rates:
        b = rates[base.upper()]
        normalized = {k: round(v / b, 6) for k, v in rates.items()}
    else:
        normalized = rates
    return {"base": base.upper(), "source": source, "rates": normalized}


@router.get("/fx/convert")
async def fx_convert(amount: float, from_currency: str, to_currency: str = "USD"):
    rates, source = await get_fx_rates()
    converted = convert_amount(amount, from_currency, to_currency, rates)
    return {
        "amount": amount,
        "from_currency": from_currency.upper(),
        "to_currency": to_currency.upper(),
        "converted": converted,
        "source": source,
    }


@router.get("/crypto/public-key")
async def crypto_public_key():
    """Ed25519 public key for independent offline verification of signed VERITAS proof bundles."""
    return get_public_key_info()


class BundleVerifyIn(BaseModel):
    bundle: dict


@router.post("/crypto/verify-bundle")
async def crypto_verify_bundle(body: BundleVerifyIn):
    return {"valid": verify_bundle(body.bundle)}

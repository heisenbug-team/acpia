"""
Multi-Currency Parser & FX Normalizer for TRACE Financial Fraud & CIVIC Escrow Modules.

Uses the 100% free, zero-API-key Frankfurter API (European Central Bank reference rates)
with a 24-hour in-memory cache and a built-in fallback rate table when offline.
"""
from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, asdict
from typing import Optional

import httpx

log = logging.getLogger("veritas.currency")

# Built-in fallback rates per 1 USD (used if Frankfurter API is unreachable or for non-ECB currencies)
FALLBACK_RATES_PER_USD: dict[str, float] = {
    "USD": 1.0,
    "SGD": 1.34,
    "EUR": 0.92,
    "GBP": 0.79,
    "INR": 84.50,
    "MYR": 4.44,
    "AUD": 1.54,
    "CAD": 1.40,
    "JPY": 151.0,
    "CHF": 0.88,
    "HKD": 7.78,
    "CNY": 7.24,
    "KRW": 1395.0,
    "THB": 34.5,
    "IDR": 15850.0,
    "PHP": 58.5,
    "VND": 25350.0,
    "AED": 3.6725,
    "SAR": 3.75,
    "BRL": 5.80,
    "MXN": 20.3,
    "ZAR": 18.1,
    "NGN": 1650.0,
    "KES": 129.0,
    "NZD": 1.69,
    "SEK": 10.9,
    "NOK": 11.0,
    "DKK": 6.86,
    "PLN": 4.06,
    "TRY": 34.5,
    "USDT": 1.0,
    "USDC": 1.0,
    "BTC": 0.0000105,
    "ETH": 0.00028,
}

_FX_CACHE: dict[str, object] = {"fetched_at": 0.0, "rates": dict(FALLBACK_RATES_PER_USD), "source": "fallback"}
_CACHE_TTL_SECONDS = 86400.0  # 24 hours

SYMBOL_TO_CURRENCY: dict[str, str] = {
    "S$": "SGD",
    "SG$": "SGD",
    "US$": "USD",
    "A$": "AUD",
    "AU$": "AUD",
    "C$": "CAD",
    "CA$": "CAD",
    "HK$": "HKD",
    "NZ$": "NZD",
    "RM": "MYR",
    "₹": "INR",
    "RS.": "INR",
    "RS": "INR",
    "€": "EUR",
    "£": "GBP",
    "¥": "JPY",
    "₱": "PHP",
    "฿": "THB",
    "₫": "VND",
    "₩": "KRW",
    "R$": "BRL",
    "$": "USD",
}

ISO_CODES = (
    "SGD|USD|EUR|GBP|INR|MYR|AUD|CAD|JPY|CHF|HKD|CNY|RMB|KRW|THB|IDR|PHP|VND|"
    "AED|SAR|BRL|MXN|ZAR|NGN|KES|NZD|SEK|NOK|DKK|PLN|TRY|USDT|USDC|BTC|ETH"
)

_SYMBOL_PATTERN = re.compile(
    r"(?P<sym>S\$|SG\$|US\$|A\$|AU\$|C\$|CA\$|HK\$|NZ\$|R\$|RM|Rs\.?|₹|€|£|¥|₱|฿|₫|₩|\$)\s*"
    r"(?P<amt>\d{1,3}(?:,\d{3})*(?:\.\d{1,4})?|\d+(?:\.\d{1,4})?)",
    re.IGNORECASE,
)

_CODE_BEFORE_PATTERN = re.compile(
    rf"\b(?P<code>{ISO_CODES})\s*(?P<amt>\d{{1,3}}(?:,\d{{3}})*(?:\.\d{{1,8}})?|\d+(?:\.\d{{1,8}})?)\b",
    re.IGNORECASE,
)

_CODE_AFTER_PATTERN = re.compile(
    rf"\b(?P<amt>\d{{1,3}}(?:,\d{{3}})*(?:\.\d{{1,8}})?|\d+(?:\.\d{{1,8}})?)\s*(?P<code>{ISO_CODES})\b",
    re.IGNORECASE,
)


@dataclass
class MonetaryClaim:
    amount: float
    currency: str
    raw: str
    usd_equivalent: float
    context: str
    negated: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


def normalize_currency_code(token: str, default_currency: str = "USD") -> str:
    upper = token.strip().upper()
    if upper == "RMB":
        return "CNY"
    if upper in FALLBACK_RATES_PER_USD:
        return upper
    if upper == "$":
        return default_currency if default_currency in ("USD", "SGD", "AUD", "CAD", "HKD", "NZD") else "USD"
    return SYMBOL_TO_CURRENCY.get(upper, default_currency)


async def get_fx_rates() -> tuple[dict[str, float], str]:
    """Return (rates_per_usd, source). Cached for 24h; falls back gracefully offline."""
    now = time.time()
    if now - float(_FX_CACHE["fetched_at"]) < _CACHE_TTL_SECONDS and _FX_CACHE["source"] == "frankfurter":
        return dict(_FX_CACHE["rates"]), "frankfurter"  # type: ignore[arg-type]

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get("https://api.frankfurter.app/latest", params={"from": "USD"})
            resp.raise_for_status()
            data = resp.json()
            merged = dict(FALLBACK_RATES_PER_USD)
            for k, v in (data.get("rates") or {}).items():
                if isinstance(v, (int, float)) and v > 0:
                    merged[k.upper()] = float(v)
            merged["USD"] = 1.0
            _FX_CACHE["fetched_at"] = now
            _FX_CACHE["rates"] = merged
            _FX_CACHE["source"] = "frankfurter"
            return dict(merged), "frankfurter"
    except Exception as e:
        log.debug(f"Frankfurter FX fetch unavailable, using built-in reference rates: {e}")
        return dict(FALLBACK_RATES_PER_USD), "fallback"


def convert_amount(
    amount: float,
    from_currency: str,
    to_currency: str = "USD",
    rates_per_usd: Optional[dict[str, float]] = None,
) -> float:
    rates = rates_per_usd or FALLBACK_RATES_PER_USD
    src = from_currency.upper()
    dst = to_currency.upper()
    if src == dst:
        return round(amount, 2)
    src_rate = rates.get(src)
    dst_rate = rates.get(dst)
    if not src_rate or not dst_rate:
        return round(amount, 2)
    usd_val = amount / src_rate
    return round(usd_val * dst_rate, 2)


def extract_monetary_claims(
    text: str,
    default_currency: str = "USD",
    rates_per_usd: Optional[dict[str, float]] = None,
) -> list[MonetaryClaim]:
    """Extract monetary mentions from free text, statements, or OCR text."""
    if not text:
        return []
    rates = rates_per_usd or FALLBACK_RATES_PER_USD
    claims: list[MonetaryClaim] = []
    seen_spans: set[tuple[int, int]] = set()

    def _add_match(start: int, end: int, amt_str: str, curr: str, raw: str):
        # Avoid double-matching overlapping spans (e.g. "SGD $500")
        for s0, e0 in seen_spans:
            if not (end <= s0 or start >= e0):
                return
        try:
            amount = float(amt_str.replace(",", ""))
        except ValueError:
            return
        if amount <= 0:
            return
        seen_spans.add((start, end))
        ctx_start = max(0, start - 35)
        ctx_end = min(len(text), end + 35)
        ctx = " ".join(text[ctx_start:ctx_end].split())
        pre_ctx = text[max(0, start - 30) : start].lower()
        negated = any(
            neg in pre_ctx
            for neg in ("never received", "did not receive", "didn't receive", "no transfer", "not received", "never paid", "not paid", "never sent")
        )
        usd_eq = convert_amount(amount, curr, "USD", rates)
        claims.append(MonetaryClaim(
            amount=round(amount, 2),
            currency=curr,
            raw=raw.strip(),
            usd_equivalent=usd_eq,
            context=ctx,
            negated=negated,
        ))

    for m in _CODE_BEFORE_PATTERN.finditer(text):
        curr = normalize_currency_code(m.group("code"), default_currency)
        _add_match(m.start(), m.end(), m.group("amt"), curr, m.group(0))

    for m in _CODE_AFTER_PATTERN.finditer(text):
        curr = normalize_currency_code(m.group("code"), default_currency)
        _add_match(m.start(), m.end(), m.group("amt"), curr, m.group(0))

    for m in _SYMBOL_PATTERN.finditer(text):
        curr = normalize_currency_code(m.group("sym"), default_currency)
        _add_match(m.start(), m.end(), m.group("amt"), curr, m.group(0))

    return claims

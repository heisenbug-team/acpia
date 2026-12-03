"""
RFC 3161 Independent Trusted Timestamping via FreeTSA (https://freetsa.org/tsr).

Answers: "How do I know you didn't backdate the server clock?"
Builds a standard ASN.1 DER TimeStampReq (RFC 3161) for a SHA-256 hash and submits
it to FreeTSA with a short timeout so offline environments degrade cleanly.
"""
from __future__ import annotations

import base64
import logging
import os
from datetime import datetime, timezone

import httpx

log = logging.getLogger("veritas.tsa")

FREETSA_URL = "https://freetsa.org/tsr"
# SHA-256 OID: 2.16.840.1.101.3.4.2.1
_SHA256_ALG_ID = bytes.fromhex("300d06096086480165030402010500")


def _der_len(length: int) -> bytes:
    if length < 0x80:
        return bytes([length])
    encoded = length.to_bytes((length.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(encoded)]) + encoded


def _der_tlv(tag: int, value: bytes) -> bytes:
    return bytes([tag]) + _der_len(len(value)) + value


def build_timestamp_query(sha256_hex: str) -> bytes:
    """Build an RFC 3161 TimeStampReq DER payload for a 32-byte SHA-256 digest."""
    digest = bytes.fromhex(sha256_hex)
    if len(digest) != 32:
        raise ValueError("sha256_hex must be 64 hex characters (32 bytes)")

    # MessageImprint ::= SEQUENCE { hashAlgorithm AlgorithmIdentifier, hashedMessage OCTET STRING }
    message_imprint = _der_tlv(0x30, _SHA256_ALG_ID + _der_tlv(0x04, digest))
    # version INTEGER 1
    version = _der_tlv(0x02, b"\x01")
    # nonce INTEGER (positive 64-bit random)
    nonce_bytes = b"\x00" + os.urandom(8)
    nonce = _der_tlv(0x02, nonce_bytes)
    # certReq BOOLEAN TRUE
    cert_req = _der_tlv(0x01, b"\xff")

    return _der_tlv(0x30, version + message_imprint + nonce + cert_req)


async def anchor_timestamp(sha256_hex: str, timeout: float = 3.5) -> dict:
    """Request an RFC 3161 timestamp response (.tsr) from FreeTSA.org."""
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        tsq = build_timestamp_query(sha256_hex)
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                FREETSA_URL,
                content=tsq,
                headers={"Content-Type": "application/timestamp-query"},
            )
            resp.raise_for_status()
            tsr_bytes = resp.content
            if len(tsr_bytes) < 20:
                raise ValueError("TSA response too short")
            return {
                "provider": "freetsa.org",
                "standard": "RFC 3161",
                "status": "anchored",
                "anchored_at": now_iso,
                "target_sha256": sha256_hex,
                "tsr_base64": base64.b64encode(tsr_bytes).decode("ascii"),
            }
    except Exception as e:
        log.debug(f"FreeTSA anchoring skipped/unavailable: {e}")
        return {
            "provider": "freetsa.org",
            "standard": "RFC 3161",
            "status": "offline_fallback",
            "anchored_at": now_iso,
            "target_sha256": sha256_hex,
            "tsr_base64": None,
        }

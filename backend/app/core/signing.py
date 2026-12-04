"""
Ed25519 Cryptographic Signing for Offline Court Verification Bundles.

Generates verifiable Ed25519 signatures over canonical JSON proof bundles so any
judge, court, or auditor can drop a proof bundle + evidence file onto `/verify`
and verify authenticity 100% offline in the browser without trusting the server.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
from functools import lru_cache

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app.config import settings


def _canonical_json_bytes(payload: dict) -> bytes:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str).encode("utf-8")


@lru_cache(maxsize=1)
def get_signing_keypair() -> tuple[Ed25519PrivateKey, Ed25519PublicKey]:
    """
    Load Ed25519 private key from VERITAS_ED25519_PRIVATE_KEY (hex/base64 32-byte seed)
    or derive deterministically from SECRET_KEY so signatures stay consistent across restarts.
    """
    env_seed = os.environ.get("VERITAS_ED25519_PRIVATE_KEY", "").strip()
    if env_seed:
        try:
            raw = bytes.fromhex(env_seed) if len(env_seed) == 64 else base64.b64decode(env_seed)
            priv = Ed25519PrivateKey.from_private_bytes(raw[:32])
            return priv, priv.public_key()
        except Exception:
            pass

    seed = hashlib.sha256(f"veritas-ed25519:{settings.SECRET_KEY}".encode("utf-8")).digest()
    priv = Ed25519PrivateKey.from_private_bytes(seed)
    return priv, priv.public_key()


def get_public_key_info() -> dict:
    _, pub = get_signing_keypair()
    raw_pub = pub.public_bytes(encoding=serialization.Encoding.Raw, format=serialization.PublicFormat.Raw)
    spki_pub = pub.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    pem_pub = pub.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("ascii")
    return {
        "algorithm": "Ed25519",
        "public_key_hex": raw_pub.hex(),
        "public_key_spki_b64": base64.b64encode(spki_pub).decode("ascii"),
        "public_key_pem": pem_pub,
    }


def sign_bundle(payload: dict) -> dict:
    """Return a self-contained Ed25519-signed verification bundle."""
    priv, _ = get_signing_keypair()
    canonical = _canonical_json_bytes(payload)
    canonical_sha256 = hashlib.sha256(canonical).hexdigest()
    signature = priv.sign(canonical)
    pub_info = get_public_key_info()
    return {
        "schema": "veritas.proof.v1",
        "algorithm": "Ed25519",
        "payload": payload,
        "canonical_sha256": canonical_sha256,
        "signature_b64": base64.b64encode(signature).decode("ascii"),
        "signature_hex": signature.hex(),
        "public_key_spki_b64": pub_info["public_key_spki_b64"],
        "public_key_hex": pub_info["public_key_hex"],
    }


def verify_bundle(bundle: dict) -> bool:
    """Verify an Ed25519-signed verification bundle."""
    try:
        payload = bundle["payload"]
        canonical = _canonical_json_bytes(payload)
        sig_b64 = bundle.get("signature_b64")
        sig = base64.b64decode(sig_b64) if sig_b64 else bytes.fromhex(bundle["signature_hex"])
        spki_b64 = bundle.get("public_key_spki_b64")
        if spki_b64:
            pub = serialization.load_der_public_key(base64.b64decode(spki_b64))
            assert isinstance(pub, Ed25519PublicKey)
        else:
            pub = Ed25519PublicKey.from_public_bytes(bytes.fromhex(bundle["public_key_hex"]))
        pub.verify(sig, canonical)
        return True
    except Exception:
        return False

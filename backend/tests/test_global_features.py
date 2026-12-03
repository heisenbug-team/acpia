"""Unit and integration tests for VERITAS Global core, forensics, NLP, and security."""
from datetime import datetime, timezone
import io
import json
from PIL import Image, PngImagePlugin

from app.core.jurisdictions import get_jurisdiction, list_jurisdictions, resolve_jurisdiction
from app.core.currency import convert_amount, extract_monetary_claims
from app.core.timezone_utils import (
    detect_timezone_offset_candidate,
    format_dual_timestamp,
    localize_to_utc,
    normalize_timezone,
)
from app.core.signing import sign_bundle, verify_bundle
from app.core.tsa import build_timestamp_query
from app.agents.openrouter import redact_pii
from app.agents.authenticity import analyze_image_forensics, assess_authenticity
from app.agents.narrative import parse_evidence_messages, compute_trajectory
from app.lang.detect import detect, Language


def test_global_jurisdiction_resolution_every_country():
    # Singapore via timezone
    sg = resolve_jurisdiction(country="AUTO", timezone="Asia/Singapore")
    assert sg.code == "SG"
    assert "116A" in sg.legal_framework_short
    assert sg.default_currency == "SGD"

    # EU member state auto-inherits eIDAS & GDPR + national 112
    de = get_jurisdiction("DE")
    assert de.code == "DE"
    assert "eIDAS" in de.legal_framework_short
    assert de.emergency_number == "112"

    # Non-curated country worldwide (e.g. Kenya, Brazil, Thailand)
    ke = get_jurisdiction("KE")
    assert ke.code == "KE"
    assert ke.default_currency == "KES"
    assert ke.emergency_number == "999"

    br = get_jurisdiction("BR")
    assert br.code == "BR"
    assert br.default_currency == "BRL"

    all_j = list_jurisdictions()
    assert len(all_j) > 150


def test_currency_extraction_and_fx_conversion():
    text = "I transferred S$4,500 via PayNow and later USD 1,000 plus ₹50,000."
    claims = extract_monetary_claims(text, default_currency="SGD")
    currencies = {c.currency for c in claims}
    assert {"SGD", "USD", "INR"}.issubset(currencies)
    converted = convert_amount(100.0, "USD", "SGD")
    assert converted > 100.0


def test_timezone_normalization_and_mismatch_candidate():
    assert normalize_timezone("Asia/Singapore") == "Asia/Singapore"
    assert normalize_timezone("Invalid/Zone") == "UTC"

    local_naive = datetime(2026, 12, 1, 14, 0, 0)
    utc_dt = localize_to_utc(local_naive, "Asia/Singapore")
    assert utc_dt.hour == 6 and utc_dt.tzinfo == timezone.utc

    dual = format_dual_timestamp(utc_dt, "Asia/Singapore", "Europe/London")
    assert "UTC" in dual["utc_display"]
    assert "14:00" in dual["source_display"]

    # Claimed at 14:00 UTC when actual event in SGT (UTC+8) was 14:00 SGT (06:00 UTC) -> -8h candidate
    claimed = datetime(2026, 12, 1, 14, 0, 0, tzinfo=timezone.utc)
    windows = [(datetime(2026, 12, 1, 5, 0, tzinfo=timezone.utc), datetime(2026, 12, 1, 7, 0, tzinfo=timezone.utc))]
    match = detect_timezone_offset_candidate(claimed, windows)
    assert match is not None
    assert match["offset_hours"] == -8


def test_ed25519_bundle_signing_and_tsa_query():
    payload = {"reference": "VER-TEST-1234", "artifacts": [{"sha256": "a" * 64}]}
    bundle = sign_bundle(payload)
    assert verify_bundle(bundle) is True

    # Tampering breaks verification
    tampered = json.loads(json.dumps(bundle))
    tampered["payload"]["reference"] = "VER-FAKE-9999"
    assert verify_bundle(tampered) is False

    tsq = build_timestamp_query("a" * 64)
    assert len(tsq) > 40 and tsq[0] == 0x30


def test_pii_redaction():
    raw = "Call me at +65 9123 4567 or john.doe@example.com, NRIC S1234567A, card 4111 2222 3333 4444."
    scrubbed, counts = redact_pii(raw)
    assert "john.doe@example.com" not in scrubbed
    assert "S1234567A" not in scrubbed
    assert "9123 4567" not in scrubbed
    assert "[EMAIL_1]" in scrubbed
    assert "[ID_1]" in scrubbed
    assert counts.get("email") == 1


def test_pillow_ela_and_editor_exif_and_resolution():
    # Create a synthetic PNG with Canva software tag & non-standard crop
    img = Image.new("RGB", (500, 120), color=(30, 80, 140))
    for x in range(100, 220):
        for y in range(20, 90):
            img.putpixel((x, y), (240, 40, 40))
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Software", "Canva")
    buf = io.BytesIO()
    img.save(buf, format="PNG", pnginfo=meta)
    raw = buf.getvalue()

    forensics = analyze_image_forensics(raw, {"software": "Canva"})
    assert forensics["ela_heatmap_data_url"].startswith("data:image/png;base64,")
    assert "Canva" in forensics["editor_tags"]
    assert forensics["resolution_profile"]["resolution_mismatch"] is True

    class DummyEv:
        mime_type = "image/png"
        exif = {"software": "Canva"}
        claimed_at = None
        created_at = None
    setattr(DummyEv, "forensics", forensics)

    inds = assess_authenticity(DummyEv, content=raw)
    kinds = {i["kind"] for i in inds}
    assert "editor_software_signature" in kinds
    assert "resolution_aspect_anomaly" in kinds
    assert all("caveat" in i and len(i["caveat"]) > 10 for i in inds)


def test_multiformat_parsers():
    # Telegram JSON
    tg = json.dumps({
        "name": "SG Chat",
        "type": "personal_chat",
        "messages": [
            {"id": 1, "type": "message", "date": "2026-12-01T14:00:00", "from": "Alice", "text": "Transfer S$4500 urgently lah"},
            {"id": 2, "type": "message", "date": "2026-12-01T14:05:00", "from": "Bob", "text": "Wait sia"},
        ],
    }).encode("utf-8")
    plat, msgs, _, _ = parse_evidence_messages(tg, "result.json", "application/json", "Asia/Singapore")
    assert plat == "telegram_json"
    assert len(msgs) == 2
    assert msgs[0].sent_at.hour == 6  # 14:00 SGT -> 06:00 UTC

    # Discord JSON
    dc = json.dumps({
        "messages": [
            {"author": {"username": "Mod99"}, "timestamp": "2026-12-01T10:00:00Z", "content": "Send deposit now"},
        ]
    }).encode("utf-8")
    plat2, msgs2, _, _ = parse_evidence_messages(dc, "discord.json", "application/json", "UTC")
    assert plat2 == "discord_json"
    assert len(msgs2) == 1

    # Email .eml with DKIM
    eml = b"From: alice@example.com\r\nTo: bob@example.com\r\nSubject: Invoice\r\nDKIM-Signature: v=1; a=rsa-sha256;\r\nDate: Tue, 01 Dec 2026 14:00:00 +0800\r\n\r\nPlease pay SGD 500.\r\n"
    plat3, msgs3, _, meta3 = parse_evidence_messages(eml, "invoice.eml", "message/rfc822", "Asia/Singapore")
    assert plat3 == "email_eml"
    assert meta3["dkim_present"] is True

    # Payment CSV
    csv_bytes = b"Date,Amount,Currency,Counterparty\n2026-12-01 14:00,500.00,SGD,PayNow Escrow\n"
    plat4, msgs4, txns4, _ = parse_evidence_messages(csv_bytes, "paynow.csv", "text/csv", "Asia/Singapore")
    assert plat4 == "payment_csv"
    assert len(txns4) == 1 and txns4[0]["currency"] == "SGD" and txns4[0]["amount"] == 500.0


def test_multilingual_nlp_and_4_modules():
    p_sg = detect("Walao eh, don't tell anyone lah, can anot sia?")
    assert "Singlish" in p_sg.language_tags
    assert p_sg.language in (Language.SINGLISH, Language.MIXED)

    p_zh = detect("请不要告诉别人，马上转账给我")
    assert "ZH" in p_zh.language_tags

    p_ms = detect("Jangan bagi tahu orang lain, bayar sekarang")
    assert "MS" in p_ms.language_tags

    _, msgs, _, _ = parse_evidence_messages(
        b"[01/12/2026, 14:00] A: Hi\n[02/12/2026, 14:00] A: Transfer PayNow SGD 500\n",
        "chat.txt", "text/plain", "Asia/Singapore",
    )
    traj = compute_trajectory(msgs, module="trace")
    assert traj is not None

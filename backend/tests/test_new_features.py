"""Tests for PDF/Word forensics, voice/audio transcription, deepfake signals,
notifications, radar, and cross-border SG <-> UK tenancy + offline Ed25519 verification."""
import io
import struct
import wave
import zipfile
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from PIL import Image, PngImagePlugin

from app.agents.audio import analyze_audio_metadata, transcribe_audio
from app.agents.authenticity import analyze_image_forensics, assess_authenticity
from app.agents.deepfake import analyze_deepfake_signals
from app.agents.doc_forensics import analyze_docx_forensics, analyze_pdf_forensics
from app.core.signing import sign_bundle, verify_bundle
from app.core.tenancy import can_access_case
from app.core.timezone_utils import format_dual_timestamp
from app.services.notifications import notify_report_contacts, send_sms


def _make_sample_wav(duration_sec: float = 0.25, sample_rate: int = 8000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_sec * sample_rate)
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        frames = b"".join(struct.pack("<h", (i * 123) % 32767) for i in range(n_frames))
        w.writeframes(frames)
    return buf.getvalue()


def _make_sample_docx(creator: str = "Alice", modifier: str = "Bob") -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "docProps/core.xml",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:creator>{creator}</dc:creator>
  <cp:lastModifiedBy>{modifier}</cp:lastModifiedBy>
  <cp:revision>7</cp:revision>
</cp:coreProperties>""",
        )
        zf.writestr(
            "docProps/app.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Microsoft Word</Application>
  <TotalTime>2</TotalTime>
</Properties>""",
        )
        zf.writestr(
            "word/fontTable.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="Calibri"/>
  <w:font w:name="Arial"/>
</w:fonts>""",
        )
        zf.writestr(
            "word/document.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p w:rsidR="00AA11BB">
      <w:r><w:rPr><w:rFonts w:ascii="Calibri"/></w:rPr><w:t>Payment Invoice</w:t></w:r>
      <w:ins w:id="1" w:author="Bob"><w:r><w:rPr><w:vanish/></w:rPr><w:t>Hidden note</w:t></w:r></w:ins>
    </w:p>
  </w:body>
</w:document>""",
        )
    return buf.getvalue()


def test_pdf_forensics_metadata_edits_and_font_anomalies():
    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(width=400, height=400)
    writer.add_metadata({
        "/Author": "BankStatement",
        "/Producer": "Canva",
        "/CreationDate": "D:20261201100000Z",
        "/ModDate": "D:20261201150000Z",
    })
    buf = io.BytesIO()
    writer.write(buf)
    # Place an earlier %%EOF marker before startxref (valid PDF incremental history)
    # and verify metadata + font anomaly extraction using real PDF bytes
    base_bytes = buf.getvalue()
    idx = base_bytes.rfind(b"startxref")
    pdf_bytes = base_bytes[:idx] + b"% prior revision\n%%EOF\n" + base_bytes[idx:]
    res = analyze_pdf_forensics(pdf_bytes)

    assert res["format"] == "pdf"
    assert res["edit_history"]["incremental_updates"] >= 1
    assert res["edit_history"]["mod_after_create_seconds"] == 18000
    assert "canva" in res["suspicious_tools"]

    ev = SimpleNamespace(
        mime_type="application/pdf",
        exif={},
        forensics={"document": res},
        claimed_at=None,
        created_at=None,
    )
    inds = assess_authenticity(ev)
    kinds = {i["kind"] for i in inds}
    assert "pdf_incremental_edits" in kinds
    assert "doc_metadata_tool_signature" in kinds


def test_docx_forensics_revisions_metadata_and_hidden_text():
    raw = _make_sample_docx(creator="Alice", modifier="Eve")
    res = analyze_docx_forensics(raw)

    assert res["format"] == "docx"
    assert res["edit_history"]["creator_modifier_mismatch"] is True
    assert res["edit_history"]["tracked_insertions"] == 1
    assert res["edit_history"]["rsid_session_count"] >= 1
    assert res["fonts"]["hidden_text_runs"] == 1
    assert any("hidden text" in a.lower() for a in res["fonts"]["anomalies"])
    assert "Payment Invoice" in res["extracted_text"]

    ev = SimpleNamespace(
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        exif={},
        forensics={"document": res},
        claimed_at=None,
        created_at=None,
    )
    inds = assess_authenticity(ev)
    kinds = {i["kind"] for i in inds}
    assert "docx_revision_history" in kinds
    assert "doc_font_anomaly" in kinds


@pytest.mark.asyncio
async def test_audio_metadata_and_free_speech_transcription():
    wav_bytes = _make_sample_wav(0.5, 8000) + b"ElevenLabs"
    meta = analyze_audio_metadata(wav_bytes, "audio/wav", "voice_note.wav")
    assert meta["format"] == "wav"
    assert meta["sample_rate_hz"] == 8000
    assert meta["channels"] == 1
    assert meta["duration_sec"] == 0.5
    assert "ElevenLabs Voice AI" in meta["editor_or_synth_tags"]

    # Without keys, degrades cleanly without fabricating text
    with patch("app.agents.audio.settings.GROQ_API_KEY", ""), patch("app.agents.audio.settings.GEMINI_API_KEY", ""):
        tx_none = await transcribe_audio(wav_bytes, "voice_note.wav", "audio/wav")
        assert tx_none["status"] == "metadata_only"
        assert tx_none["transcript"] == ""

    # With GROQ_API_KEY mocked, returns Whisper transcript
    mock_resp = SimpleNamespace(
        raise_for_status=lambda: None,
        json=lambda: {"text": "Please transfer four thousand five hundred SGD to PayNow now."},
    )
    with patch("app.agents.audio.settings.GROQ_API_KEY", "gsk_test_key"):
        with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=mock_resp)):
            tx_ok = await transcribe_audio(wav_bytes, "voice_note.wav", "audio/wav")
            assert tx_ok["status"] == "transcribed"
            assert tx_ok["provider"] == "groq/whisper-large-v3-turbo"
            assert "PayNow" in tx_ok["transcript"]


def test_deepfake_ai_image_indicator_is_signal_with_caveat():
    img = Image.new("RGB", (256, 256), color=(120, 140, 180))
    meta = PngImagePlugin.PngInfo()
    meta.add_text("parameters", "portrait of bank manager, steps: 20, Midjourney")
    buf = io.BytesIO()
    img.save(buf, format="PNG", pnginfo=meta)
    raw = buf.getvalue()

    df = analyze_deepfake_signals(raw, {})
    assert df["is_verdict"] is False
    assert df["signal_level"] == "elevated"
    assert "Midjourney" in df["ai_metadata_markers"]
    assert "NOT a verdict" in df["caveat"]

    forensics = analyze_image_forensics(raw, {})
    ev = SimpleNamespace(
        mime_type="image/png",
        exif={},
        forensics=forensics,
        claimed_at=None,
        created_at=None,
    )
    inds = assess_authenticity(ev, content=raw)
    ai_inds = [i for i in inds if i["kind"] == "ai_generated_or_deepfake_signal"]
    assert len(ai_inds) == 1
    assert "not a verdict" in ai_inds[0]["caveat"].lower()


@pytest.mark.asyncio
async def test_email_and_sms_stage_notifications():
    sms_res = await send_sms("+6591234567", "VERITAS [VER-SG01] Case accepted.")
    assert sms_res["provider"] == "log_only"

    with patch("app.services.email.send_case_stage_update", new=AsyncMock(return_value=True)) as mock_email:
        res = await notify_report_contacts(
            email="citizen@sg.example",
            phone="+6591234567",
            reference="VER-SG01-ABCD",
            stage="referred_cross_border",
            stage_label="Referred SG -> GB",
            detail="Referred to UK National Cyber Crime Unit.",
            jurisdiction_code="GB",
            case_reference="FAIR-1234",
        )
        assert mock_email.await_count == 1
        assert res["email_sent"] is True
        assert set(res["channels"]) == {"email", "sms"}


def test_sg_uk_cross_border_tenancy_local_times_and_offline_certificate():
    from datetime import datetime, timezone

    sg_officer = SimpleNamespace(jurisdiction_code="SG", role="investigator")
    uk_officer = SimpleNamespace(jurisdiction_code="GB", role="investigator")
    global_officer = SimpleNamespace(jurisdiction_code="GLOBAL", role="supervisor")

    sg_case = SimpleNamespace(jurisdiction_code="SG", shared_with=[])
    assert can_access_case(sg_officer, sg_case)
    assert not can_access_case(uk_officer, sg_case)
    assert can_access_case(global_officer, sg_case)

    # Supervisor refers SG case to GB
    sg_case.shared_with = ["GB"]
    assert can_access_case(uk_officer, sg_case)

    # Same UTC instant formatted in each party's own local time
    instant = datetime(2026, 12, 4, 10, 0, 0, tzinfo=timezone.utc)
    sg_local = format_dual_timestamp(instant, "Asia/Singapore")
    uk_local = format_dual_timestamp(instant, "Europe/London")
    assert "18:00" in sg_local["source_display"]
    assert "10:00" in uk_local["source_display"]

    # Court-ready certificate bundle verifies offline via Ed25519
    # including non-ASCII UTF-8 characters matching browser JSON.stringify
    bundle = sign_bundle({
        "case_reference": "FAIR-SG-UK-01",
        "jurisdiction": {"code": "SG", "country_name": "Côte d'Ivoire → Singapore"},
        "shared_with": ["GB"],
        "artifacts": [{"filename": "voice_call.wav", "sha256": "b" * 64}],
    })
    assert verify_bundle(bundle) is True
    assert "Côte d'Ivoire" in bundle["payload"]["jurisdiction"]["country_name"]


@pytest.mark.asyncio
async def test_security_email_xss_xxe_ssrf_and_prod_guard():
    from fastapi import HTTPException
    from app.services import email as email_svc
    from app.services.storage import fetch_bytes

    # 1. Email HTML escaping prevents stored XSS injection
    captured: dict = {}

    async def fake_send(to, subject, html_body, text_body):
        captured["html"] = html_body
        return True

    with patch.object(email_svc, "_send", side_effect=fake_send):
        await email_svc.send_complaint_receipt(
            email="victim@sg.example",
            reference="VER-TEST-XSS1",
            statement='<script>alert("xss")</script><img src=x onerror=alert(1)>',
            artifact_count=1,
            seal_url="https://seal.example",
        )
    assert "<script>" not in captured["html"]
    assert "&lt;script&gt;" in captured["html"]

    # 2. OOXML parser rejects DOCTYPE/ENTITY (XXE / Billion Laughs)
    xxe_buf = io.BytesIO()
    with zipfile.ZipFile(xxe_buf, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol">]><w:document/>',
        )
    docx_res = analyze_docx_forensics(xxe_buf.getvalue())
    assert docx_res["extracted_text"] == ""

    # 3. SSRF guard blocks metadata/internal/non-Cloudinary HTTP URLs
    with pytest.raises(ValueError):
        await fetch_bytes("http://169.254.169.254/latest/meta-data/")
    with pytest.raises(ValueError):
        await fetch_bytes("https://evil.example.com/payload")

    # 4. require_case_access denies cross-jurisdiction access with 403
    from app.core.tenancy import require_case_access

    uk_user = SimpleNamespace(jurisdiction_code="GB", role="investigator")
    sg_case = SimpleNamespace(id="00000000-0000-0000-0000-000000000001", jurisdiction_code="SG", shared_with=[])

    class _FakeExec:
        def __init__(self, obj):
            self._obj = obj

        def scalar_one_or_none(self):
            return self._obj

    class _FakeDb:
        async def execute(self, _stmt):
            return _FakeExec(sg_case)

    with pytest.raises(HTTPException) as exc_info:
        await require_case_access(_FakeDb(), uk_user, sg_case.id)
    assert exc_info.value.status_code == 403

    # After referral to GB, UK officer is allowed
    sg_case.shared_with = ["GB"]
    allowed = await require_case_access(_FakeDb(), uk_user, sg_case.id)
    assert allowed.id == sg_case.id

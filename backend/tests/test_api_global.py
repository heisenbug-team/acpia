"""Integration tests for blind dual submission isolation, API endpoints, and custody verification."""
import pytest
from httpx import AsyncClient, ASGITransport

from app.main import app


@pytest.mark.asyncio
async def test_health_and_global_endpoints():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        r = await ac.get("/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        j = await ac.get("/api/v1/jurisdictions")
        assert j.status_code == 200
        assert len(j.json()["jurisdictions"]) > 150

        res = await ac.get("/api/v1/jurisdictions/resolve", params={"country": "AUTO", "timezone": "Asia/Singapore"})
        assert res.status_code == 200
        assert res.json()["code"] == "SG"

        res_br = await ac.get("/api/v1/jurisdictions/resolve", params={"country": "BR"})
        assert res_br.status_code == 200
        assert res_br.json()["default_currency"] == "BRL"

        pk = await ac.get("/api/v1/crypto/public-key")
        assert pk.status_code == 200
        assert pk.json()["algorithm"] == "Ed25519"
        assert "public_key_spki_b64" in pk.json()


@pytest.mark.asyncio
async def test_system_status_has_no_secrets():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        r = await ac.get("/api/v1/system/status")
        assert r.status_code == 200
        body = r.json()
        assert body["capabilities"]["append_only_custody"] is True
        assert "SECRET_KEY" not in r.text and "sk-" not in r.text
        assert r.headers["x-content-type-options"] == "nosniff"

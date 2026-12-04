"""
VERITAS Global backend configuration.
Services: Postgres (Neon), OpenRouter/Groq/Gemini (free AI), Cloudinary, this app.
Render injects $PORT; it takes precedence over BACKEND_PORT.
"""
from pydantic import field_validator
from pydantic_settings import BaseSettings
from functools import lru_cache
from pathlib import Path
from typing import List
import os

_BACKEND_ENV = str(Path(__file__).resolve().parent.parent / ".env")


class Settings(BaseSettings):
    # ── App ──────────────────────────────────────────────
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "insecure-dev-only-secret-set-a-real-one-in-.env"
    BACKEND_PORT: int = int(os.environ.get("PORT", 47802))
    MAX_UPLOAD_SIZE_MB: int = 500
    # Explicit opt-in only. Creates well-known demo accounts (see
    # scripts/seed.py) and RESETS their passwords on every restart.
    # Never enable this against a database holding real cases.
    SEED_DEMO_USERS: bool = True

    # ── Database (Postgres + pgvector only) ──────────────
    # DATABASE_URL — the table-owning role. Used only for DDL: migrations
    # and initial table/role provisioning at startup.
    DATABASE_URL: str = "postgresql+asyncpg://acpia:password@localhost:47800/acpia"
    DATABASE_URL_SYNC: str = "postgresql://acpia:password@localhost:47800/acpia"

    # DATABASE_URL_APP — the least-privilege runtime role every request
    # actually connects as (VERITAS §6.2). It is granted broad DML but has
    # UPDATE/DELETE explicitly revoked on custody_log — enforced by
    # Postgres itself, not by application code, and not bypassable by an
    # owner-privilege loophole because this role never owns the table.
    DATABASE_URL_APP: str = "postgresql+asyncpg://veritas_app:veritas_app_dev_pw@localhost:47800/acpia"
    DB_APP_ROLE: str = "veritas_app"
    DB_APP_PASSWORD: str = "veritas_app_dev_pw"
    # Neon (and most managed Postgres) requires SSL. asyncpg needs this
    # passed via connect_args, not a "?ssl=require" query string on the URL
    # — that's a libpq/psycopg convention asyncpg's DSN parser doesn't
    # reliably honor. Use Neon's *direct* (non-pooled) connection string
    # here, not the "-pooler" one — asyncpg's server-side prepared
    # statements are incompatible with PgBouncer transaction pooling.
    DB_SSL_REQUIRE: bool = False

    # ── OpenRouter — text + vision, ordered fallback chains ──────────────
    # Comma-separated model IDs, tried in order until one succeeds. Free
    # models on OpenRouter come and go — re-check
    # https://openrouter.ai/models?max_price=0 before deploying and update
    # these via the Render dashboard env var, no code change/redeploy needed.
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_TEXT_MODELS: str = (
        "nvidia/nemotron-3-ultra-550b-a55b:free,"
        "baidu/ernie-5.5-flash-preview:free,"
        "nvidia/nemotron-3.5-super-vl:free,"
        "google/gemma-4-31b-it:free,"
        "google/gemma-4-26b-a4b-it:free,"
        "liquid/lfm-3-1.7b:free"
    )
    OPENROUTER_VISION_MODELS: str = (
        "nvidia/nemotron-3.5-super-vl:free,"
        "google/gemma-4-31b-it:free,"
        "google/gemma-4-26b-a4b-it:free,"
        "particle-ai/particle-1:free"
    )

    # ── Google Gemini — embeddings only (OpenRouter has no embeddings API) ─
    GEMINI_API_KEY: str = ""

    # ── Cloudinary — evidence file storage (Render free tier has no disk) ─
    CLOUDINARY_URL: str = ""

    # ── JWT ───────────────────────────────────────────────
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 480  # 8-hour shift

    # ── CORS ─────────────────────────────────────────────
    # NEVER include "*" here: allow_credentials=True is set on the
    # CORSMiddleware below, and Starlette responds to a wildcard-with-
    # credentials config by reflecting whatever Origin the caller sends —
    # i.e. any website can make authenticated cross-origin requests.
    CORS_ORIGINS: List[str] = [
        "http://localhost:48803",
        "http://localhost:48804",
        "http://127.0.0.1:48803",
        "http://127.0.0.1:48804",
        "http://localhost:47803",
        "http://localhost:47804",
        "http://127.0.0.1:47803",
        "http://127.0.0.1:47804",
    ]
    CORS_ORIGIN_REGEX: str = r"^https://veritas-.*\.vercel\.app$"

    # ── VERITAS frontends (QR pairing / dispute links) ────
    SEAL_URL: str = "http://localhost:48803"
    CONSOLE_URL: str = "http://localhost:48804"

    # ── Email: Resend Free Tier (HTTPS API) + Gmail SMTP Fallback ────
    RESEND_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_FROM_NUMBER: str = ""
    SMS_WEBHOOK_URL: str = ""
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "VERITAS Global <heisenbugteam@gmail.com>"
    SMTP_ENABLED: bool = False

    @field_validator("*", mode="before")
    @classmethod
    def _strip_env_whitespace(cls, v):
        # Strip accidental copy-paste newlines/spaces from dashboard env vars
        # (prevents asyncpg errors like: database "neondb\n" does not exist).
        return v.strip() if isinstance(v, str) else v

    class Config:
        env_file = (".env", _BACKEND_ENV)
        env_file_encoding = "utf-8"
        extra = "ignore"

    # Aliases to map my new code to existing settings
    @property
    def jwt_secret(self) -> str:
        return self.SECRET_KEY

    @property
    def database_url_sync(self) -> str:
        return self.DATABASE_URL_SYNC

_INSECURE_DEFAULTS = {
    "SECRET_KEY": "insecure-dev-only-secret-set-a-real-one-in-.env",
    "DB_APP_PASSWORD": "veritas_app_dev_pw",
}


@lru_cache()
def get_settings() -> Settings:
    s = Settings()
    if s.ENVIRONMENT == "production":
        bad = [name for name, default in _INSECURE_DEFAULTS.items() if getattr(s, name) == default]
        if "password" in s.DATABASE_URL:
            bad.append("DATABASE_URL")
        # A real deployment (Render or otherwise) that still
        # points at localhost means CORS will reject every real frontend
        # request, and every QR/dispute link emailed to a citizen or
        # officer will point at a URL nobody outside this container can
        # reach. Loud failure beats a silently broken deployment.
        if all("localhost" in o or "127.0.0.1" in o for o in s.CORS_ORIGINS):
            bad.append("CORS_ORIGINS")
        if "localhost" in s.SEAL_URL or "127.0.0.1" in s.SEAL_URL:
            bad.append("SEAL_URL")
        if "localhost" in s.CONSOLE_URL or "127.0.0.1" in s.CONSOLE_URL:
            bad.append("CONSOLE_URL")
        if s.SMTP_ENABLED and not (s.SMTP_USER and s.SMTP_PASSWORD):
            bad.append("SMTP_USER/SMTP_PASSWORD (SMTP_ENABLED=true but credentials are empty)")
        if s.SEED_DEMO_USERS:
            bad.append("SEED_DEMO_USERS=true (must be false in production)")
        # AI + storage keys are optional on the free tier: the pipeline degrades
        # gracefully (heuristic-only analysis) rather than blocking deployment.
        import logging
        _log = logging.getLogger("veritas.config")
        for name in ("OPENROUTER_API_KEY", "GEMINI_API_KEY", "CLOUDINARY_URL"):
            if not getattr(s, name):
                _log.warning("%s is not set — related feature runs in degraded mode", name)
        if bad:
            raise RuntimeError(
                f"Refusing to start in production with insecure/unset value(s): "
                f"{', '.join(bad)}. Set real values via the environment "
                f"(Render → Environment tab, or backend/.env locally) "
                f"before deploying."
            )
    return s


settings = get_settings()

# VERITAS Global

**Verified Evidence · Reliable Investigation · Trusted Adjudication System**

> *Truth coheres. Fabrication doesn't. We don't decide who's lying — we make lying visible.*

VERITAS is a disputed-digital-evidence platform. Both sides of a dispute seal their evidence **blind**,
every action lands in a **hash-chained, append-only custody ledger**, and impartial forensic + AI checks
surface where accounts cohere or contradict — **AI never issues a verdict**; every finding is a
`proposed` lead with a caveat, confirmed only through a logged human gate.

| Module | Domain |
|---|---|
| **GUARD** | Child and vulnerable-person safety (grooming trajectory, zero-storage hash sealing) |
| **FAIR** | Workplace harassment and defamation (blind dual submission) |
| **TRACE** | Fraud, scams and payment disputes (multi-currency, receipt/timeline coherence) |
| **CIVIC** | Marketplace, rental and consumer escrow disputes |

## Architecture (100% free tier)

```
 Browser ──► seal/ (Next.js, Vercel)            public sealing portal, client-side SHA-256, /verify
 Browser ──► police-console/ (Next.js, Vercel)  investigator / supervisor / auditor console
                    │  REST + WebSocket
                    ▼
            backend/ (FastAPI, Render Docker) ──► Neon Postgres + pgvector (append-only custody_log)
                    │                         ──► Cloudinary (files) · OpenRouter/Groq/Gemini (AI) · FreeTSA (RFC 3161)
```

| Path | What it is |
|---|---|
| [backend/](backend) | FastAPI, 5-agent pipeline, custody ledger, jurisdiction engine (SG/US/EU/UK/IN/GLOBAL), TSA + Ed25519 signing |
| [seal/](seal) | Public portal — i18n (EN/中文/BM/தமிழ்…), country-aware support directory, timezone capture |
| [police-console/](police-console) | Live WebSocket console, contradiction board, knowledge graph, auditor view |
| [render.yaml](render.yaml) | One-click Render Blueprint for the backend |
| [docs/VERITAS_SINGAPORE_MASTER_BLUEPRINT.md](docs/VERITAS_SINGAPORE_MASTER_BLUEPRINT.md) | The single source of truth: product, architecture, schedule, demo script |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Step-by-step free-tier deployment |

## Deploy in ~15 minutes

See **[DEPLOYMENT.md](DEPLOYMENT.md)**: Neon → Render (Blueprint) → two Vercel projects → done.
Every push to `main` redeploys automatically; CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))
runs `ruff`, `pytest` and both `next build`s on every PR.

## Run locally

```bash
cp .env.example .env          # set POSTGRES_PASSWORD, DB_APP_PASSWORD, (optional) AI keys
docker compose up --build
```

| Service | URL |
|---|---|
| Seal portal | http://localhost:48803 |
| Console | http://localhost:48804 |
| API / Swagger | http://localhost:47802/docs |

Or without Docker: `cd backend && pip install -e ".[dev]" && uvicorn app.main:app --port 47802`,
then `npm install && npm run dev` in `seal/` and `police-console/` (see each `.env.example`).

## Global by design

Jurisdiction is the tenant. Citizens pick a country on the seal portal; officers log in under **one**
country on the console and only see that country's reports and cases. A cross-border desk (`GLOBAL`) and
supervisor-initiated **case referrals** handle international cooperation, all recorded in the custody ledger.
Details: blueprint §3.6.

## Security model in one paragraph

A least-privilege DB role (`veritas_app`) has `UPDATE`/`DELETE` **revoked** on `custody_log` by Postgres itself;
writes are serialised with `pg_advisory_xact_lock` and chained by SHA-256. Complainant (`-C`) and Respondent (`-R`)
codes are cryptographically isolated; auditors verify the chain without ever seeing evidence content.
CORS is allow-list only; PII is scrubbed before any external AI call.

## Team

**Heisenbug** — `heisenbugteam@gmail.com` · branch → PR → CI → peer review → merge to `main` · MIT licensed.

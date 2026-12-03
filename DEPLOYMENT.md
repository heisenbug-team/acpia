# Deploying VERITAS Global — Vercel + Render + Neon (all free)

Three pieces, one GitHub repo. Each platform watches `main` and redeploys on every push.

| Piece | Platform | Root / config |
|---|---|---|
| `backend` (FastAPI) | **Render** free Docker web service | [render.yaml](render.yaml) Blueprint |
| `seal` (Next.js) | **Vercel** Hobby | Root Directory `seal` |
| `police-console` (Next.js) | **Vercel** Hobby (2nd project) | Root Directory `police-console` |
| Postgres + pgvector | **Neon** | direct (non-pooler) URL |
| Evidence files | **Cloudinary** (optional) | `CLOUDINARY_URL` |
| AI | **OpenRouter / Groq / Gemini** free keys (optional) | pipeline degrades gracefully without them |

Default names used below — if you pick different ones, update `CORS_ORIGINS`, `SEAL_URL`,
`CONSOLE_URL` in the Render dashboard:

- `https://veritas-seal.vercel.app`
- `https://veritas-console.vercel.app`
- `https://veritas-global-backend.onrender.com`

## 1. Neon
1. Create a project, open the SQL editor, run `CREATE EXTENSION IF NOT EXISTS vector;`
2. Copy the **direct** connection string (host *without* `-pooler`) — asyncpg breaks under PgBouncer.
3. You need three URLs (the app creates the `veritas_app` role itself on first boot):
   - `DATABASE_URL` = `postgresql+asyncpg://<owner>:<pw>@<host>/<db>`
   - `DATABASE_URL_SYNC` = `postgresql://<owner>:<pw>@<host>/<db>`
   - `DATABASE_URL_APP` = `postgresql+asyncpg://veritas_app:<DB_APP_PASSWORD>@<host>/<db>`

## 2. Render (backend)
Dashboard → **New → Blueprint** → pick the repo. Fill the `sync: false` variables:

| Variable | Value |
|---|---|
| `SECRET_KEY` | `openssl rand -base64 48` |
| `DATABASE_URL`, `DATABASE_URL_SYNC`, `DATABASE_URL_APP` | from step 1 |
| `DB_APP_PASSWORD` | `openssl rand -base64 24` (same password as in `DATABASE_URL_APP`) |
| `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY` | free keys — optional |
| `CLOUDINARY_URL` | optional (evidence upload to cases) |
| `RESEND_API_KEY` | optional — email over HTTPS |

Render injects `$PORT`; the Dockerfile binds to it. Health check: `/health`.
Never commit secrets — set them in the dashboard only.

## 3. Vercel (two projects)
Import the repo twice. For each: set **Root Directory** (`seal` / `police-console`), keep defaults
([vercel.json](seal/vercel.json) is picked up), and add environment variables **before** the first build:

| Project | Variables |
|---|---|
| seal | `NEXT_PUBLIC_API_URL=https://veritas-global-backend.onrender.com` |
| police-console | `NEXT_PUBLIC_API_URL=…same…`, `NEXT_PUBLIC_WS_URL=wss://veritas-global-backend.onrender.com` |

Preview deployments named `veritas-*.vercel.app` are already allowed by `CORS_ORIGIN_REGEX`.

## 4. Keep Render awake (free)
Set the GitHub repository **variable** `BACKEND_URL` (Settings → Secrets and variables → Actions → Variables)
to your Render URL; [keepalive.yml](.github/workflows/keepalive.yml) pings `/health` every 10 minutes.
(UptimeRobot / cron-job.org work equally well.) The frontends also show a "waking up" banner during cold start.

## 5. Verify
- `curl https://<render-url>/health` → `{"status":"ok",…}` (first call after idle takes ~30–60 s).
- `GET /api/v1/system/status` lists which free services are wired up (AI, embeddings, storage, email) — no secrets.
- Open the seal portal → pick a country → seal a file; only the hash leaves the browser.
- Open the console → log in → live pipeline events appear over the WebSocket.
- `/verify` on the seal portal verifies a downloaded proof bundle offline.

## Demo accounts
`SEED_DEMO_USERS=false` in production. For a judge-facing demo, temporarily set it to `true`, let Render
restart once, then set it back (accounts: see [backend/scripts/seed.py](backend/scripts/seed.py)).

## Optional: Gmail SMTP fallback
Set `SMTP_ENABLED=true`, `SMTP_USER=heisenbugteam@gmail.com`, `SMTP_PASSWORD=<app password>`.

## Local development
`cp .env.example .env && docker compose up --build` (see [README.md](README.md)).

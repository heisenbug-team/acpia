# VERITAS Global — Singapore Hackathon Master Blueprint
### *Verified Evidence · Reliable Investigation · Trusted Adjudication System*
> **"Truth coheres. Fabrication doesn't. We don't decide who's lying — we make lying visible."**

**Team:** Heisenbug (`heisenbugteam@gmail.com`)  
**Repository:** `acpia` → Rebranded & Upgraded to **VERITAS Global**  
**Target Event:** Singapore Hackathon (Tentative: January)  
**Deployment Model:** 100% Free-Tier Cloud Architecture (GitHub + Vercel + Render + Neon + Free AI/Crypto APIs)

---

## Table of Contents
1. [Executive Summary & The Singapore Winning Thesis](#1-executive-summary--the-singapore-winning-thesis)
2. [Deep Audit of Current Codebase (`d:\SRCAS HACKATHON\acpia`)](#2-deep-audit-of-current-codebase)
3. [Global Product Enhancements (Beyond India → Every Country)](#3-global-product-enhancements-beyond-india--every-country)
4. [100% Free-Tier Architecture & Zero-Cost Services Stack](#4-100-free-tier-architecture--zero-cost-services-stack)
5. [Real-Time Feature & Forensic Upgrades (Production-Grade, Not a Prototype)](#5-real-time-feature--forensic-upgrades)
6. [Security, Privacy & Scalability Hardening](#6-security-privacy--scalability-hardening)
7. [Easy GitHub + Vercel + Render Deployment Guide](#7-easy-github--vercel--render-deployment-guide)
8. [Team Structure, Equal Contribution & Cross-Training Plan](#8-team-structure-equal-contribution--cross-training-plan)
9. [Project Governance, Backup & Google Drive SOP (`heisenbugteam@gmail.com`)](#9-project-governance-backup--google-drive-sop)
10. [Day-by-Day Execution Schedule (Nov 30 → Dec 4/5 Demo → Dec 15 Delivery → Jan Hackathon)](#10-day-by-day-execution-schedule)
11. [Individual Technical Review Survival Guide (Second Week of December)](#11-individual-technical-review-survival-guide)
12. [3-Minute Singapore Live Demo Script](#12-3-minute-singapore-live-demo-script)

---

## 1. Executive Summary & The Singapore Winning Thesis

### Why the Old Framing Loses vs. Why VERITAS Global Wins
Originally built as **ACPIA** (an India-only child-protection reporting tool tied to `BSA §63`, `POCSO`, `1098`, and Tamil/English text), the codebase already evolved mid-way into **VERITAS** — a **Disputed Digital Evidence Platform** built around **Blind Dual Submission**, **Hash-Chained Append-Only Custody**, and a **Two-Score Separation Model** (Integrity vs. Authenticity).

However, in its current state, it still contains India-hardcoded legal citations, India-only helplines, Tamil-only NLP detection, UTC-assuming timestamp parsers, and unhardened hackathon shortcuts (`allow_origin_regex=".*"`, port mismatches, mixed `ACPIA`/`VERITAS` naming).

### The Singapore-Ready Positioning
Singapore is a global hub for **FinTech, LegalTech, Digital Trust, Smart Nation, and Cross-Border Dispute Resolution** (MAS, SPF Anti-Scam Command, IMDA Digital Trust, SIAC arbitration, PDPC). Judges in Singapore evaluate:
1. **Global & Cross-Border Applicability** — Does it work across jurisdictions, languages, timezones, and currencies?
2. **Real-Time Production Engineering** — Is it a real, live-deployed, multi-tenant, tamper-evident system, or a static UI wrapper around ChatGPT?
3. **Trust, Safety & Human-in-the-Loop Governance** — Does the AI avoid hallucinating verdicts? Does the architecture prevent insider tampering?

**VERITAS Global solves all three with one cohesive platform across four real-world verticals:**
| Module | Domain | Example Cross-Border Dispute | Core Engine Capability |
|---|---|---|---|
| **GUARD** | Child & Vulnerable Safety | Online grooming across WhatsApp/Telegram/Discord | Behavioural escalation trajectory + code-mixed language drift + zero-storage CSAM hash sealing |
| **FAIR** | Workplace, Harassment & Defamation | Fabricated screenshot accusation vs. genuine device logs | **Blind Dual Submission** (`VER-XXXX-C` vs `VER-XXXX-R`) + cross-party contradiction detection |
| **TRACE** | Financial Fraud, Scams & Payment Disputes *(New)* | Cross-border PayNow/SWIFT/UPI/crypto impersonation & fake receipt claims | Multi-currency normalization (`SGD`, `USD`, `EUR`, `INR`, etc.) + receipt metadata & timeline coherence |
| **CIVIC** | Marketplace, Rental & Consumer Escrow *(New)* | Cross-border e-commerce / rental deposit scam claims | Chat export + payment proof correlation + RFC 3161 independent timestamps |

> **One-Sentence Pitch:**  
> *"Anyone can fake a screenshot in 30 seconds. VERITAS lets both sides seal their digital evidence blind, locks both with cryptographic timestamps, and uses impartial AI + forensic checks to surface where accounts cohere—or contradict reality—without ever letting AI act as judge."*

---

## 2. Deep Audit of Current Codebase

Before building anything new, every team member must understand what **already exists** in `d:\SRCAS HACKATHON\acpia` and what **must be fixed or upgraded**.

### 2.1 What Is Already Built & Strong
* **Backend (`backend/app/`):**
  * **FastAPI + Async SQLAlchemy + PostgreSQL (`pgvector`)**: Clean microservice API (`main.py`) with routers for `auth`, `seal`, `inbound`, `cases`, `evidence`, `leads`, `stream`, `reports`, and `veritas`.
  * **Database-Enforced Immutability (`database.py`, `core/custody.py`)**: Uses a separate least-privilege runtime role (`veritas_app`) that has `UPDATE` and `DELETE` revoked on `custody_log` at the PostgreSQL level, plus `pg_advisory_xact_lock` to serialize concurrent writes and prevent hash-chain forks.
  * **Blind Dual Submission (`api/v1/veritas.py`, `api/v1/seal.py`, `models/dispute.py`)**: Issues separate `VER-XXXX-XXXX-C` (Complainant) and `VER-XXXX-XXXX-R` (Respondent) codes. Neither side can query the other's submissions.
  * **Two-Score Separation (`agents/authenticity.py`)**: Integrity is binary (`SHA-256` + custody chain). Authenticity is a list of non-judgmental indicators, each paired with an explicit `caveat` (innocent explanation).
  * **5-Agent Pipeline (`pipeline.py`)**:
    1. `artifact.py`: EXIF extraction (`piexif`), OCR/vision triage (`openrouter.py`), Gemini embeddings (`embeddings.py`).
    2. `authenticity.py`: Metadata vs. claimed-date checks.
    3. `narrative.py`: Behavioural stage trajectory + language drift.
    4. `link.py`: Cross-identity stylometry & entity graph edges (`Node`/`Edge` + `Lead`).
    5. `contradiction.py`: Cross-party activity window conflicts & identical-SHA256 collisions.
  * **Real-Time WebSocket Bus (`core/events.py`, `api/v1/stream.py`)**: Streams `pipeline.started`, `artifact.processed`, `authenticity.assessed`, `link.proposed`, `lead.created`, `contradiction.found`, and `pipeline.complete`.
  * **Auditor Isolation (`auditor/page.tsx`, `veritas.py`)**: Read-only verification of genesis-to-head hash chain and human confirm/reject ratios without exposing raw evidence payloads.
* **Two Next.js 14 Frontends (`seal/` and `police-console/`):**
  * `seal/`: Public zero-knowledge client-side SHA-256 hashing (`crypto-js`), guided reporting (`/guide`, `/seal`, `/dispute`, `/track`, `/certificate`, `/pair/[token]`, `/preserve`, `/support`).
  * `police-console/`: Investigator, Supervisor, and Auditor console with `cytoscape` Knowledge Graph, `recharts` Escalation Timeline, Contradiction Board, QR Pairing Panel, and PDF certificate download.
* **Free-Tier Deployment Foundation (`DEPLOYMENT.md`, `render.yaml`):**
  * Already migrated away from paid Azure (`infra/azure-provision-data-tier.sh` is unused) toward **Vercel** + **Render Free Docker** + **Neon** + **OpenRouter (`:free`)** + **Gemini** + **Cloudinary**.

### 2.2 Verified Gaps & Bugs to Fix Immediately
| Area | Exact Location | Current Issue | Required Fix |
|---|---|---|---|
| **India-Only Legal Citations** | `seal/app/page.tsx`, `backend/app/api/v1/reports.py` | Hardcoded `"Government of India"`, `"Ministry of Home Affairs"`, `"POCSO Act"`, `"Bharatiya Sakshya Adhiniyam (BSA) §63"` | Build a **Jurisdiction Profile Engine** supporting **Singapore (Evidence Act §35 & §116A)**, **EU (eIDAS / GDPR)**, **US (FRE 901/902(13)-(14))**, **UK**, **India (BSA §63)**, and **Global ISO/IEC 27037**. |
| **India-Only Helplines** | `seal/app/support/page.tsx` | Hardcoded `1098`, `1930`, `cybercrime.gov.in`, `NCPCR`, `NALSA 15100` | Dynamic **Country-Aware Emergency & Legal Support Directory** (SG: `999`, `1799` Anti-Scam, `1800-777-0000` SOS/CPS; US/UK/EU/AU/IN/Global). |
| **Language & Prompt Bias** | `backend/app/lang/detect.py`, `narrative.py` | Prompt literally says `"Input is conversational text from India... Tamil/Tanglish"` | Expand to **Global Multi-Language + Code-Mixed Detection** (English, Mandarin Chinese, Malay, Tamil, Singlish, Hindi, Spanish, Arabic) + UI i18n switcher. |
| **Timezone Blindness** | `backend/app/agents/narrative.py` (`L55`), `contradiction.py` | `.replace(tzinfo=timezone.utc)` assumes exported chat timestamps are UTC! | Capture **source timezone (IANA)** on upload/seal, normalize all timestamps to **UTC**, display in **user's local timezone**, and account for timezone offsets in contradiction checks. |
| **No Multi-Currency Support** | Entire codebase | No structured financial/currency extraction or FX normalization | Add **ISO 4217 currency parser & normalizer** (`SGD`, `USD`, `EUR`, `GBP`, `MYR`, `INR`, `AUD`, `JPY`) for TRACE fraud/extortion disputes. |
| **Weak Authenticity Forensics** | `backend/app/agents/authenticity.py` | Only checks missing EXIF + date gaps | Add **Error Level Analysis (ELA)** via `Pillow`, **editing software signatures** (Photoshop/Canva/GIMP/Snapseed), **PNG/JPEG structural anomalies**, and **screenshot resolution profiling**. |
| **Narrow Chat Parser** | `backend/app/agents/narrative.py` (`L39`) | Only parses one WhatsApp text regex | Add multi-format parsers: WhatsApp (iOS/Android/12h/24h/EU dates), Telegram JSON, Discord JSON, Email `.eml`, CSV transaction logs. |
| **CORS Security Hole** | `backend/app/main.py` (`L64`) | `allow_origin_regex=".*"` with `allow_credentials=True` bypasses `CORS_ORIGINS` | Remove wildcard regex; enforce strict `CORS_ORIGINS` + Vercel preview domain regex (`^https://.*\.vercel\.app$`). |
| **Localhost / Port Drift** | `police-console/app/auditor/page.tsx` (`L5`) vs `config.py` (`L16`) | `48802` fallback vs `47802` backend default; `acpia.tinobritty.me` & `noreply@acpia.gov.in` hardcoded in `render.yaml` | Standardize env vars (`NEXT_PUBLIC_API_URL`), unify local dev ports, and clean all branding to **VERITAS Global** (`heisenbugteam@gmail.com`). |
| **No Independent Time Anchor** | `core/custody.py` | Relies solely on server `datetime.now(timezone.utc)` | Integrate **FreeTSA (`https://freetsa.org/tsr`) RFC 3161** cryptographic timestamping + **Ed25519 signed downloadable verification bundles**. |
| **No Automated Tests / CI** | `backend/` | `pytest` listed in `pyproject.toml`, but no `tests/` suite or GitHub Actions CI | Build full `pytest` suite + GitHub Actions CI pipeline running on every PR. |
| **Email Delivery Risk on Render Free** | `backend/app/services/email.py` | Gmail SMTP port 587 may be throttled/blocked on PaaS containers | Support dual-provider free email: **Resend Free Tier (HTTPS API, 3,000/mo)** primary + **Gmail SMTP (`heisenbugteam@gmail.com`)** fallback. |

---

## 3. Global Product Enhancements (Beyond India → Every Country)

To compete against international teams in Singapore, every layer of VERITAS must operate natively for **any country, any timezone, any currency, and any language**.

### 3.1 Country-Wise Legal & Compliance Adapter Engine
Create `backend/app/core/jurisdictions.py` and a **Country Selector** in the header of both `seal` and `police-console` (persisted in `localStorage` + auto-suggested via `Intl.DateTimeFormat().resolvedOptions().timeZone` or `navigator.language`, with manual override).

Each jurisdiction profile controls:
1. **Admissibility Certificate Template (`reports.py`)**:
   * **🇸🇬 Singapore (`SG`)**: *Evidence Act (Cap. 97) §35 & §116A — Electronic Record Integrity & Chain-of-Custody Attestation* + *PDPA Privacy Notice*.
   * **🇺🇸 United States (`US`)**: *Federal Rules of Evidence (FRE) Rule 901 & 902(13)–(14) — Certified Electronic Process & Hash Verification*.
   * **🇪🇺 European Union (`EU`)**: *eIDAS Regulation (EU 910/2014) Electronic Timestamp & GDPR Art. 5/32 Data Minimization Attestation*.
   * **🇬🇧 United Kingdom (`UK`)**: *Civil Evidence Act 1995 & PACE Code of Practice Digital Continuity Certificate*.
   * **🇮🇳 India (`IN`)**: *Bharatiya Sakshya Adhiniyam (BSA), 2023 — Section 63(4) Certificate*.
   * **🌐 International (`GLOBAL`)**: *ISO/IEC 27037:2012 Digital Evidence Identification, Collection, Acquisition & Preservation Standard*.
2. **Data Retention & Privacy Mode**:
   * Explicit zero-storage mode for unlawful media (`body_stored=False`), PII redaction before LLM calls, and configurable retention policy metadata per jurisdiction.
3. **Emergency & Support Directory (`seal/app/support/page.tsx`)**:
   * Dynamically renders local official hotlines based on selected country (e.g., for Singapore: **999** SPF Emergency, **1799** ScamShield / Anti-Scam Helpline, **1800-777-0000** Child Protective Service, **1767** SOS, **Tinkle Friend 1800-274-4788**).

### 3.2 Full Localization (i18n) & Global Code-Mixed NLP
* **Frontend i18n (Zero Paid Services):** Lightweight typed JSON translation dictionaries in `seal/lib/i18n/` and `police-console/lib/i18n/` supporting:
  * **English (`en`)** — Default global
  * **Simplified Chinese (`zh-SG` / `zh`)** — Essential for Singapore
  * **Bahasa Melayu (`ms`)** — Official Singapore / ASEAN language
  * **Tamil (`ta`)** — Official Singapore + India language
  * **Spanish (`es`)** or **Hindi (`hi`)** — Broadens global reach
* **Backend NLP (`backend/app/lang/detect.py`):**
  * Replace India-only `TANGLISH_LEXICON` bias with **Unicode script detection + multi-locale code-mix profiling**:
    * Latin, CJK (`\u4E00-\u9FFF`), Tamil (`\u0B80-\u0BFF`), Devanagari (`\u0900-\u097F`), Arabic (`\u0600-\u06FF`).
    * Code-mixed lexicons for **Singlish** (`lah`, `leh`, `lor`, `meh`, `sia`, `walao`, `can anot`, `paiseh`), **Tanglish**, and **Hinglish**.
  * Update `narrative.py`'s `STAGE_SYSTEM_PROMPT` to handle **any global language/dialect** and support **4 module taxonomies** (`GUARD` grooming stages, `FAIR` coercion/harassment stages, `TRACE` social-engineering/scam stages, `CIVIC` breach-of-trust stages).

### 3.3 Cross-Border Timezone & Clock-Skew Engine
In global disputes, Party A may be in **Singapore (`Asia/Singapore`, UTC+8)** and Party B in **London (`Europe/London`, UTC+0)** or **Mumbai (`Asia/Kolkata`, UTC+5:30)**.
* **Rule 1 (Canonical UTC Storage):** Every timestamp (`sealed_at`, `claimed_when`, parsed chat `sent_at`, EXIF `datetime`) is stored in Postgres as `TIMESTAMPTZ` in UTC.
* **Rule 2 (Source Timezone Capture):** During evidence upload or chat export parsing, capture `source_timezone` (e.g., `Asia/Singapore`) and convert local chat export timestamps accurately using Python's built-in `zoneinfo.ZoneInfo` (zero external paid APIs!).
* **Rule 3 (Timezone-Aware Contradiction Caveats):** In `contradiction.py`, record both UTC and local representations, and flag possible **offset shifts** (e.g., exact 2.5h, 5.5h, 8h shift between claimed timestamp and device export) as a lower-confidence *timezone-mismatch candidate* rather than a false high-severity conflict.
* **Rule 4 (UI Display):** Format all timestamps on the frontend in **both** the Investigator's local timezone and canonical **UTC** (`2026-12-04 14:30 SGT / 06:30 UTC`).

### 3.4 Multi-Currency & Cross-Border Financial Normalization (TRACE Module)
* **Currency Extraction (`backend/app/core/currency.py`):** Regex + ISO 4217 detector supporting `SGD / S$`, `USD / $`, `EUR / €`, `GBP / £`, `INR / ₹`, `MYR / RM`, `AUD / A$`, `JPY / ¥`, `USDT / BTC / ETH` references.
* **Free Live/Static FX Conversion:** Fetch daily reference rates from the **100% free, no-API-key Frankfurter API (`https://api.frankfurter.app/latest`)** (European Central Bank rates, cached in memory/DB for 24h, with a built-in fallback table if offline).
* **Cross-Claim Financial Contradiction:** If Complainant claims *"Transferred S\$5,000 on Dec 1"* and Respondent submits bank/PayNow CSV showing *"S\$500 refund"* or zero matching transaction in that currency/window, the Contradiction Engine surfaces a structured **Amount / Currency Conflict** with FX-normalized comparison.

### 3.5 Global Scalability Architecture (Even on Free Tiers)
* **Database Indexing & `pgvector` HNSW:** Add composite indexes on `(case_id, submitter_role)`, `(case_id, created_at)`, `dispute_codes(code)`, and an HNSW index on `evidence(embedding)` for fast semantic similarity search as cases scale.
* **Bounded Async Concurrency & Rate Limiting:** Keep `asyncio.Semaphore(3)` + exponential backoff with jitter for free LLM APIs; persist pipeline job state (`pending`, `running`, `completed`, `failed`) in Postgres so a Render container restart never silently loses track of a pipeline run.
* **Stateless Horizontal Frontends:** Both `seal` and `police-console` run on Vercel's global Edge/CDN network, ensuring sub-100ms UI loads in Singapore, India, Europe, and the US simultaneously.
* **Client-Side Offloading:** SHA-256 hashing and initial EXIF/image preview happen in the user's browser (`Web Crypto API`), meaning zero server bandwidth is consumed for unsubmitted or hash-only evidence.

### 3.6 Global Tenancy Architecture — One Platform, Every Country's Console
Citizens choose a country on `seal`; **officers work under exactly one country on `police-console`**. Jurisdiction is the tenant.

```
Citizen (any country) ──seal──► picks country (auto-detected, overridable)
        │  report tagged jurisdiction_code = "SG" | "IN" | "US" | "GB" | … 
        ▼
 Backend (single deployment, single DB, row-level jurisdiction scoping)
   inbound queue  ──► only officers accredited for that country see it
   case           ──► created under the officer's own jurisdiction (forced server-side)
   certificate    ──► that country's legal template (SG Evidence Act, FRE 902, BSA §63, …)
        ▲
Officer (any country) ──console──► login = username + password + country
        JWT carries { role, jur }; server rejects a country the account isn't accredited for
```

| Actor | `users.jurisdiction_code` | Sees |
|---|---|---|
| National investigator / supervisor / auditor | `SG`, `IN`, `US`, `GB`, … | Own country's reports and cases, plus cases formally *referred* to it |
| Cross-border desk | `GLOBAL` | All countries (international cooperation, Interpol-style liaison) |
| Platform admin | any | All countries |

* **Enforcement is central, not per-page:** `core/tenancy.py` + `enforce_case_tenancy()` in `get_current_user` check every route carrying `case_id` (or a child id: lead, evidence, conversation, contradiction, co-sign), the WebSocket stream, PDF/bundle exports, and the inbound queue.
* **Cross-border referral (mutual legal assistance):** a supervisor calls `POST /api/v1/cases/{id}/refer {to_jurisdiction, reason}`; the target country is added to `cases.shared_with` and the referral is written to the hash-chained custody ledger.
* **Console UX:** country picker on login; national officers get a locked 🔒 country badge (no switching), their agency and legal framework in the sidebar; only the cross-border desk gets the country switcher. Case/dispute creation is forced to the officer's country.
* **Onboarding a new country:** (1) its profile already exists in `jurisdictions.py` (~249 ISO entries), (2) create its officers with `jurisdiction_code` and `agency`, (3) done — no deploy, no new infrastructure.
* **Demo accounts (`SEED_DEMO_USERS=true` only):** `investigator1`/`supervisor1`/`auditor1` (SG), `investigator_in`/`supervisor_in` (IN), `investigator_us` (US), `investigator_gb` (GB), `global1` (cross-border desk), `admin`; password `password123`.

---

## 4. 100% Free-Tier Architecture & Zero-Cost Services Stack

**Strict Rule:** Zero credit-card charges, zero paid SaaS subscriptions, everything deployable cleanly from **GitHub + Vercel + Free PaaS**.

| Layer | Free Service | Free Tier Limits | Why It Fits & Production Notes |
|---|---|---|---|
| **Source Control & CI/CD** | **GitHub** (Team Org or Shared Repo) | Unlimited public/private repos, **2,000 CI minutes/month** | Triggers auto-deploys to Vercel & Render on push to `main`; runs `pytest` + `next build` + `ruff` on PRs. |
| **Frontend 1 (`seal`)** | **Vercel Hobby** | Unlimited deployments, 100GB bandwidth/mo, Global CDN | Set Root Directory = `seal`. Global Edge delivery in Singapore & worldwide. |
| **Frontend 2 (`police-console`)** | **Vercel Hobby** (2nd project, same repo) | Same | Set Root Directory = `police-console`. Separate project, zero interference. |
| **Backend API (`backend`)** | **Render Free Web Service** (Docker) | 512MB RAM, 750 free hours/mo, Docker + WebSockets | Runs `tesseract-ocr`, `exiftool`, FastAPI, and live WebSockets. *(Backup: **Hugging Face Spaces Free Docker** gives **16GB RAM & 2 vCPU** with no 15-min sleep if memory gets tight!)* |
| **Cold-Start Prevention** | **UptimeRobot Free** or **cron-job.org Free** | 5-min or 10-min HTTP ping to `/health` | Keeps Render awake during live demos and judge testing (stays well within 750 hrs/mo!). |
| **Database + Vector DB** | **Neon Serverless Postgres** (`pgvector`) | 0.5 GB storage, branching, built-in `pgvector` | Use **direct** connection string (not `-pooler`) for `asyncpg`. Supports least-privilege `veritas_app` role. |
| **Evidence File Storage** | **Cloudinary Free** *(or Cloudflare R2 Free)* | Cloudinary: 25GB storage + 25GB bandwidth/mo | Render free tier has ephemeral disk; all raw evidence uploads go straight to Cloudinary. |
| **AI Text & Vision** | **OpenRouter `:free` Chain** + **Groq Free Tier** | Rate-limited free endpoints (no card needed) | Multi-model fallback chain + Groq Llama-3.3-70B free tier for ultra-fast (<1s) narrative/contradiction JSON triage. |
| **AI Embeddings** | **Google AI Studio (`gemini-embedding-001`)** | 1,500 requests/day free | Powers semantic cross-evidence similarity & Knowledge Graph clustering. |
| **Trusted Timestamping** | **FreeTSA (`https://freetsa.org/tsr`)** | Unlimited free RFC 3161 TSA tokens | Cryptographic proof that a SHA-256 hash existed at an exact UTC time, verifiable independently of VERITAS. |
| **FX Exchange Rates** | **Frankfurter API (`api.frankfurter.app`)** | Unlimited free, no API key | ECB daily currency conversion for the TRACE financial dispute module. |
| **Transactional Email** | **Resend Free Tier** + **Gmail SMTP (`heisenbugteam@gmail.com`)** | Resend: 3,000 emails/mo (HTTPS API); Gmail: 500/day | Resend works over HTTPS (port 443), avoiding PaaS SMTP port blocks; Gmail SMTP remains a zero-config fallback. |

---

## 5. Real-Time Feature & Forensic Upgrades

To prove this is a **complete real-time product** rather than a basic prototype, implement these high-impact upgrades on top of the existing engine:

### 5.1 Real-Time Investigation & Blind Dual-Submission Live Stream
* **Live Dispute Telemetry (`stream.py`):** Emit WebSocket events not only during `run_pipeline()`, but also the instant:
  * Complainant seals initial evidence (`dispute.complainant_sealed`)
  * Respondent submits counter-evidence (`dispute.respondent_sealed`)
  * Both sides lock (`dispute.commitment_locked` → triggers automatic pipeline run!)
  * Investigator/Supervisor confirms or dismisses a lead/contradiction (`lead.updated`, `contradiction.updated`)
* **Frontend Live Toasts & Auto-Refresh:** `police-console` updates the Contradiction Board, Knowledge Graph, and Escalation Timeline live without manual page reloads.

### 5.2 Real Forensic Authenticity Engine (`backend/app/agents/authenticity.py`)
Currently only checks EXIF presence and date gaps. Upgrade with **100% free local CPU forensics**:
1. **Error Level Analysis (ELA) via `Pillow`:** Re-save submitted JPEG/PNG at 90% quality in memory, compute pixel-wise difference heatmap & max/mean residual score. Flag localized splice anomalies (with an explicit caveat that social-media recompression can also cause localized artifacts). Serve the ELA heatmap image directly in `police-console`!
2. **Software & Editor Signature Scan:** Parse EXIF `Software`, `ProcessingSoftware`, PNG `tEXt`/`iTXt` chunks, and XMP headers for `Adobe Photoshop`, `Canva`, `GIMP`, `Snapseed`, `PicsArt`, `Figma`, `WhatsAppFake` signatures.
3. **Resolution & Aspect-Ratio Profiling:** Check whether a claimed "mobile screenshot" matches standard device viewport dimensions or shows non-standard cropping/stretching.
4. **Client-Side Pre-Triage in `seal/`:** Compute SHA-256 + extract basic EXIF preview **in-browser** before submission so users immediately see what metadata is (or isn't) present.

### 5.3 RFC 3161 Trusted Timestamping & Ed25519 Offline Verification
Judges will ask: *"How do I know you didn't backdate the server clock?"*
* **Solution 1 — FreeTSA RFC 3161 Anchoring:** When a case or evidence item is sealed, asynchronously request a signed RFC 3161 Timestamp Response (`.tsr`) from `https://freetsa.org/tsr` for the custody entry's SHA-256 `entry_hash` and store the `.tsr` token on the `CustodyLog` / `SealedReport`.
* **Solution 2 — Ed25519 Signed Verification Bundle + Public `/verify` Page:** Sign every exported Jurisdiction Certificate PDF & JSON proof bundle with an Ed25519 private key (`cryptography` library) and provide a public **`/verify`** page on `seal` where *any judge, court, or auditor* can drop the downloaded file + JSON proof to verify integrity **100% offline in the browser** without trusting the VERITAS backend!

### 5.4 Multi-Format Ingestion & Deeper Contradiction Engine
* **Multi-Platform Chat & Log Parsers (`narrative.py`):**
  * WhatsApp `.txt` (iOS `[DD/MM/YY, HH:MM:SS AM]`, Android `DD/MM/YYYY, HH:MM -`, US `MM/DD/YY`)
  * Telegram Desktop JSON export (`result.json`)
  * Discord / Slack JSON exports
  * Email `.eml` headers (`Date`, `From`, `To`, `Message-ID`, `DKIM-Signature` presence check!)
  * Payment / Bank / PayNow / UPI CSV exports (for **TRACE** module)
* **5 Impartial Contradiction Detectors (`contradiction.py`):**
  1. `device_activity_conflict`: Claimed event falls outside respondent's complete device export windows (timezone-normalized).
  2. `cross_party_sequence_diff`: Same conversation submitted by both sides — detects **missing, inserted, or edited messages** between Party A's export and Party B's export!
  3. `financial_claim_mismatch`: Claimed transfer amount/currency/timestamp conflicts with submitted payment/bank log.
  4. `shared_artifact_across_sides`: Byte-identical SHA-256 submitted by opposite parties.
  5. `ai_semantic_contradiction` *(via free OpenRouter/Groq JSON)*: Compares Party A's statement claims against Party B's statement claims (e.g., *"I was in Singapore"* vs *"We met in person in Kuala Lumpur"*), strictly outputting structured claims + caveats, never verdicts.

---

## 6. Security, Privacy & Scalability Hardening

1. **Fix CORS (`backend/app/main.py`):** Remove `allow_origin_regex=".*"`. Configure explicit `CORS_ORIGINS` env var for production Vercel domains plus an optional `CORS_ORIGIN_REGEX` scoped strictly to `^https://veritas-.*\.vercel\.app$` for preview builds.
2. **PII Redaction Before Free External AI Calls (`backend/app/agents/openrouter.py`):** Before sending any text snippet to OpenRouter/Groq/Gemini, run a lightweight regex scrubber replacing phone numbers, emails, national IDs (NRIC/SSN/Aadhaar), and credit-card numbers with `[PHONE_1]`, `[EMAIL_1]`, `[ID_1]` — huge win for **Singapore PDPA & EU GDPR**!
3. **Strict Blind Isolation Tests:** Automated tests proving that a Complainant token/code can *never* read Respondent artifacts, statements, or metadata, and an Auditor token can *never* read raw evidence payloads or Cloudinary URLs.
4. **Input Validation & Upload Guardrails:** Enforce MIME magic-byte checks, max file size limits, ZIP-bomb protection (`MAX_UNZIP_BYTES` in `evidence.py`), and HTML/PDF sanitization (`pdf_safe.py`).
5. **Graceful Cold-Start UX:** On Vercel frontends, ping `/health` immediately on mount; if Render is waking from sleep, show a clean status banner (*"Connecting to Forensic Engine — cold start ~25s on free tier"*) with automatic retry instead of throwing a raw network error.

---

## 7. Easy GitHub + Vercel + Render Deployment Guide

### 7.1 Repository & Branching Workflow (Zero Friction for 3 Members)
* **Single Monorepo on GitHub:** `heisenbug-team/veritas-global` (or existing repo transferred/forked cleanly).
* **Branch Protection on `main`:**
  * Nobody pushes directly to `main`.
  * Every feature goes through a short-lived branch (`feat/jurisdiction-engine`, `feat/ela-forensics`, `feat/i18n-ui`) → Pull Request → GitHub Actions CI (`pytest` + `next lint` + `next build`) → Peer Review by at least 1 teammate → Merge to `main`.
* **Automatic Zero-Click Deploys:**
  * Pushing/merging to `main` automatically deploys:
    * `seal/` → Vercel Project 1 (`veritas-seal.vercel.app`)
    * `police-console/` → Vercel Project 2 (`veritas-console.vercel.app`)
    * `backend/` → Render Docker Web Service (`veritas-api.onrender.com`)

### 7.2 Environment Variables Checklist (All Free Accounts)
* **Neon (`neon.tech`):** Enable `CREATE EXTENSION IF NOT EXISTS vector;` once in SQL Editor. Copy **direct** (non-`-pooler`) URL for `DATABASE_URL`, `DATABASE_URL_SYNC`, and build `DATABASE_URL_APP` with `DB_APP_ROLE=veritas_app`.
* **Cloudinary (`cloudinary.com`):** Copy `CLOUDINARY_URL`.
* **OpenRouter (`openrouter.ai`) & Groq (`console.groq.com`):** Create free API keys (`OPENROUTER_API_KEY`, `GROQ_API_KEY`).
* **Google AI Studio (`aistudio.google.com/apikey`):** Create `GEMINI_API_KEY`.
* **Resend (`resend.com`) or Gmail App Password (`heisenbugteam@gmail.com`):** Set `RESEND_API_KEY` or `SMTP_USER` + `SMTP_PASSWORD`.
* **Vercel (both projects):** Set `NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com` and `NEXT_PUBLIC_WS_URL=wss://<your-render-service>.onrender.com`.
* **Render (`render.yaml`):** Update `CORS_ORIGINS`, `SEAL_URL`, `CONSOLE_URL`, and `SMTP_FROM=VERITAS Global <heisenbugteam@gmail.com>`.

---

## 8. Team Structure, Equal Contribution & Cross-Training Plan

The December review explicitly tests **all 3 members individually on the ENTIRE application** — not just their own module. To guarantee equal contribution *and* 100% full-stack mastery, use **Vertical Slice Ownership + Mandatory Pair Cross-Review**.

### 8.1 Recommended 3-Member Ownership Split
*(Adjust names once team & passport confirmation is finalized on Dec 1)*

| Member | Primary Vertical Ownership (Build) | Secondary Review Ownership (Must Explain & Test) |
|---|---|---|
| **Member 1 — Platform, Crypto & Deployment Lead** | • Custody Ledger (`custody.py`), DB roles (`database.py`), FreeTSA RFC 3161 + Ed25519 Offline `/verify`<br>• Jurisdiction Legal Engine (`jurisdictions.py` + `reports.py`)<br>• GitHub CI/CD, Vercel + Render + Neon + Resend deployment & UptimeRobot | Reviews **Member 2's** AI/Forensic pipeline & **Member 3's** Frontend i18n/WebSockets |
| **Member 2 — AI, Forensics & Global NLP Lead** | • Authenticity Forensics (Pillow ELA, editor EXIF, resolution profiling)<br>• Global Multi-Lang NLP (`detect.py`, `narrative.py` — SG/ZH/MS/TA/EN/Singlish) & PII redaction<br>• Multi-format parsers + Cross-Party Contradiction Engine + Multi-Currency (`TRACE`) | Reviews **Member 3's** Console visualizations & **Member 1's** Custody/Audit API |
| **Member 3 — Dual-Portal UX, Real-Time & Global i18n Lead** | • `seal/` portal upgrades (i18n switcher, Country Support Directory, Timezone capture, Client-side EXIF/SHA-256 preview, `/verify` UI)<br>• `police-console/` upgrades (Live WebSocket alerts, ELA heatmap viewer, Timezone dual-display, TRACE financial view, Auditor polish)<br>• End-to-end Playwright/smoke testing & Demo deck/script | Reviews **Member 1's** Deployment/DB security & **Member 2's** Contradiction/Authenticity logic |

### 8.2 Mandatory "No Silos" Rules
1. **Cross-PR Review:** No PR merges until a *different* member reads every changed file and approves it.
2. **Weekly Code Walkthroughs (30 mins every 3 days):** Each member live-explains what they built to the other two, line by line.
3. **Rotation on Demo Day:** Every member practices running the full 3-minute demo solo and answering architecture, database, security, and AI questions from scratch.

---

## 9. Project Governance, Backup & Google Drive SOP (`heisenbugteam@gmail.com`)

### Immediate Actions (Nov 30 – Dec 1)
1. **Shared Team Account:** Use `heisenbugteam@gmail.com` as the single master account for:
   * **Google Drive (`VERITAS_Global_Heisenbug`)** with structured folders:
     * `00_Previous_Project_Backups/` *(zipped repo + SQL dumps + `.env.example` from each member)*
     * `01_Architecture_and_Specs/` *(this Master Blueprint, system diagrams, API specs)*
     * `02_Documentation_and_Reports/` *(weekly status logs, testing reports, user manual)*
     * `03_Demo_and_Pitch/` *(slide deck, 3-min demo video recording, sample datasets)*
     * `04_Team_Records/` *(responsibility matrix, passport readiness confirmation, meeting notes)*
   * **GitHub / Vercel / Render / Neon / Cloudinary / Resend / OpenRouter** team registrations (using `heisenbugteam@gmail.com` so no single member holds a bottleneck credential).
2. **Previous Project Backup (Mandatory):**
   * Each of the 3 members archives a complete backup of the previous `acpia` repository (excluding `.venv` / `node_modules` / secrets, or using `git bundle create acpia_backup.bundle --all`), uploads to `00_Previous_Project_Backups/`, and emails the confirmation/archive to the requested submission email.
3. **Team & Passport Lock:**
   * Confirm all 3 members' interest, availability through January, and valid passport status by **Dec 1**. If any member opts out or lacks a passport, finalize replacement immediately so Sprint 1 starts at full 3-person velocity.

---

## 10. Day-by-Day Execution Schedule

| Dates | Milestone / Sprint | Exact Deliverables | Exit Gate |
|---|---|---|---|
| **Nov 30 – Dec 1** | **Phase 0: Governance & Cloud Bootstrap** | • Backup old project files & email as requested<br>• Set up `heisenbugteam@gmail.com` Drive + GitHub repo<br>• Confirm 3-member roster & passports<br>• Provision free Neon DB, Cloudinary, OpenRouter, Groq, Gemini, Resend, Vercel (x2), Render | Live "Hello World" deploy of current repo on Vercel + Render + Neon |
| **Dec 2 – Dec 3** | **Sprint 1A: Global Foundation & Security** | • Rebrand ACPIA → VERITAS Global (`heisenbugteam@gmail.com`)<br>• Fix CORS (`main.py`), port consistency, PII redaction (`openrouter.py`)<br>• Build Jurisdiction Engine (`SG`, `US`, `EU`, `UK`, `IN`, `GLOBAL`) + Country Support page<br>• Implement IANA Timezone normalization + dual-TZ display | Clean PRs merged; all 6 jurisdictions render legal certificates & helplines |
| **Dec 4 – Dec 5** | **🎯 INITIAL WORKING DEMO (ALL 3 MEMBERS)** | • Live WebSocket updates for Blind Dual Submission (`C` seals → `R` seals → auto-lock → pipeline runs)<br>• Frontend i18n switcher (`EN`, `ZH`, `MS`, `TA`) + Singapore demo case seeded<br>• **All 3 members present live working URLs together** | Deployed Vercel + Render demo works end-to-end with zero local dependencies |
| **Dec 6 – Dec 9** | **Sprint 2: Forensic Depth & TRACE Vertical** | • Pillow ELA heatmap + Editor EXIF scan (`authenticity.py`)<br>• FreeTSA RFC 3161 timestamps + Ed25519 offline `/verify` page<br>• Multi-format parsers (WhatsApp/Telegram/Discord/`.eml`/Bank CSV)<br>• Multi-currency (`TRACE`) module + Cross-party message sequence diff (`contradiction.py`) | Real ELA heatmaps, `.tsr` verification, and multi-currency contradiction live in Console |
| **Dec 10 – Dec 12** | **Sprint 3: Testing, CI & Technical Review Prep** | • Write `pytest` suite (custody immutability, blind isolation, TZ/currency math, contradiction rules) + GitHub Actions CI<br>• Full Architecture Diagram, API Docs, Threat Model & README update in Drive<br>• **2nd Week of Dec Technical Review Meeting** (all 3 members drilled individually) | 100% CI green; every member passes mock solo whiteboard & code review |
| **Dec 13 – Dec 15** | **🚀 COMPLETE PROJECT DELIVERY (DEC 15)** | • Load/cold-start check + UptimeRobot ping configured<br>• Full user documentation, video walkthrough backup, clean seeded demo reset script<br>• **Production freeze & final submission** | 100% deployed, documented, tested, and verified on public URLs |
| **Dec 16 – Jan** | **Singapore Hackathon Polish** | • Pitch deck refinement (10 slides), offline fallback dataset, judge Q&A rehearsal | Ready to compete & win in Singapore |

---

## 11. Individual Technical Review Survival Guide (Second Week of December)

In the 30+ team selection review, evaluators will question **each member individually**. Every member of Team Heisenbug must be able to answer these cold:

1. **System Architecture:** *"Walk me through what happens from the millisecond a user clicks 'Seal Evidence' in `seal/` to when an investigator sees a Contradiction in `police-console/`."*
   * Answer path: Browser Web Crypto `SHA-256` → `POST /api/v1/seal/reports` (hash-only if unlawful media) → `DisputeCode` (`-C` / `-R`) isolation → `pg_advisory_xact_lock` + SHA-256 `CustodyLog` append + FreeTSA RFC 3161 token → `run_pipeline()` (`Semaphore(3)`) → 5 agents (`artifact` → `authenticity` + ELA → `narrative` → `link` → `contradiction`) → WebSocket `bus.emit` → `police-console`.
2. **Database & Anti-Tampering:** *"What stops a corrupt admin or developer from editing a record in Postgres?"*
   * Answer path: `database.py` provisions least-privilege `veritas_app` with `REVOKE UPDATE, DELETE ON custody_log`; `custody.py` chains every row's SHA-256 to `prev_hash` (`GENESIS = "0"*64`); `Auditor` role runs `verify_chain()` + verifies FreeTSA RFC 3161 external timestamp without seeing raw evidence content.
3. **AI Safety & Hallucinations:** *"What if the LLM hallucinates that an innocent person is guilty?"*
   * Answer path: **"AI never becomes the evidence and never issues a verdict."** `Lead` and `Contradiction` rows start as `status="proposed"`, always ship with a `caveat` (innocent explanation) and `confidence_ci`, and can only become `confirmed` / `confirmed_material` via a logged human gate (`confirm_contradiction()`), co-signed for sensitive actions.
4. **Global Readiness:** *"How does this handle a dispute between someone in Singapore and someone in London?"*
   * Answer path: Jurisdiction selector switches legal certificate (SG Evidence Act §35/§116A vs UK Civil Evidence Act vs ISO 27037); IANA `ZoneInfo` normalizes both chat exports to UTC before `contradiction.py` compares windows; Frankfurter FX API normalizes `SGD` vs `GBP`; UI supports `EN`/`ZH`/`MS`/`TA` and code-mixed NLP.
5. **Free-Tier Engineering Trade-offs:** *"Why Vercel + Render + Neon instead of one server or Vercel-only?"*
   * Answer path: Vercel hosts both Next.js frontends on global Edge CDN for $0, while FastAPI needs persistent WebSockets and system binaries (`tesseract`, `exiftool`) that serverless functions cannot run—so Render Free Docker runs the API, Neon provides serverless `pgvector` Postgres, Cloudinary stores blobs off Render's ephemeral disk, and OpenRouter/Groq/Gemini provide free-tier AI with bounded concurrency (`Semaphore(3)`) and fallback chains.

---

## 12. 3-Minute Singapore Live Demo Script

* **0:00 – 0:30 (The Hook & Global Problem):** *"In Singapore and globally, cross-border scams, harassment, and workplace disputes start with screenshots—and anyone can fake one in 30 seconds. Existing forensic tools assume evidence is genuine. VERITAS Global assumes nothing."*
* **0:30 – 1:15 (Blind Dual Submission on `seal`):**
  * Switch jurisdiction to **Singapore (`Evidence Act §35 & §116A`)** and show `EN / 中文 / BM / தமிழ்` language support.
  * **Tab 1 (Complainant):** Uploads a fabricated WhatsApp/PayNow screenshot claiming S\$4,500 extortion on Dec 1 at 14:00 SGT (`VER-XXXX-C`). Browser computes SHA-256 locally; FreeTSA anchors timestamp.
  * **Tab 2 (Respondent):** Opens invite code `VER-XXXX-R` — **proves they cannot see Tab 1's claim**. Seals authentic chat export + bank CSV.
* **1:15 – 2:15 (Real-Time Intelligence on `police-console`):**
  * Both locks trigger live WebSocket stream (`pipeline.started` → agents complete in real time).
  * Show **Authenticity Panel**: Pillow ELA heatmap highlights edited region + missing camera EXIF (with innocent caveat!).
  * Show **Contradiction Board**: Cross-party sequence diff + TRACE currency mismatch (`S$4,500` claimed vs `S$0` in verified export) + timezone-normalized window check.
  * Investigator clicks **Confirm Material** (human gate).
* **2:15 – 3:00 (Auditor & Offline Court Verification):**
  * Switch to **Auditor Role**: Shows zero access to raw files, green **Genesis-to-Head Chain Intact**, and exports **Singapore Evidence Act §35 / §116A PDF + Ed25519 JSON Bundle**.
  * Drop bundle into **`/verify`** — verifies **100% offline in browser**.
  * **Close:** *"100% free-tier cloud deployed, cross-border by design, and cryptographically accountable. Thank you."*

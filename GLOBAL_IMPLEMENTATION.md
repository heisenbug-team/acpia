# VERITAS Global — Complete Worldwide Implementation Guide

> **Mission:** Transform VERITAS from a regional/limited-country prototype into a **truly global, location-aware digital evidence & cross-border dispute platform** that operates legally, linguistically, temporally, and financially in **every country and territory worldwide**.

---

## 1. Why Global Implementation Was Built (Beyond Limited Countries)

`VERITAS_SINGAPORE_MASTER_BLUEPRINT.md` originally targeted 6 example profiles (`SG`, `US`, `EU`, `UK`, `IN`, `GLOBAL`). Real cross-border disputes, scams, marketplace fraud, and online safety cases involve participants across **all ~249 ISO 3166-1 countries and territories**.

VERITAS Global now resolves **any user location automatically** and adapts:
1. **Statutory Legal Attestation & PDF Certificates**
2. **National Emergency Contacts, Cybercrime Portals & Child Helplines**
3. **Currency & Live FX Normalization**
4. **IANA Timezone Capture, Canonical UTC Storage & Dual-Timezone Display**
5. **Multilingual UI (`i18n`) & Global Code-Mixed NLP**

---

## 2. Location-Based Global Jurisdiction Engine (`backend/app/core/jurisdictions.py`)

### 2.1 Automatic Location Resolution
The backend exposes:
- `GET /api/v1/jurisdictions` — Full worldwide ISO 3166-1 country/territory directory.
- `GET /api/v1/jurisdictions/resolve?country=AUTO&timezone=...&locale=...` — Resolves user location automatically from:
  1. Explicit country selection (`localStorage` / query param)
  2. Browser IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) mapped via `/usr/share/zoneinfo/zone1970.tab` + built-in IANA-to-ISO lookup
  3. Browser BCP-47 locale (`navigator.language`, e.g., `en-SG`, `zh-CN`, `ms-MY`, `es-MX`)

### 2.2 Global Coverage Architecture (All Countries Supported)
Every ISO 3166-1 country resolves to a complete `JurisdictionProfile`:
- **Curated Statutory & Helpline Profiles:**
  - **Singapore (`SG`)**: *Evidence Act (Cap. 97) §35 & §116A · PDPA* — Emergency `999`, ScamShield `1799`, MSF Child Protective Service `1800-777-0000`, SOS `1767`, Tinkle Friend `1800-274-4788`.
  - **United States (`US`)**: *Federal Rules of Evidence (FRE) 901 & 902(13)–(14)* — `911`, NCMEC CyberTipline, FBI IC3, `988` Crisis Lifeline.
  - **United Kingdom (`GB`)**: *Civil Evidence Act 1995 · PACE Code of Practice · UK GDPR* — `999`, Action Fraud, NSPCC, Childline `0800 1111`.
  - **European Union (`EU` — All 27 Member States Auto-Mapped)**: *eIDAS Regulation (EU 910/2014) · GDPR Art. 5 & 32* — Each EU country (`DE`, `FR`, `ES`, `IT`, `NL`, `SE`, `PL`, etc.) inherits eIDAS/GDPR admissibility + local currency/timezone + `112` / `116000` / `116111`.
  - **India (`IN`)**: *Bharatiya Sakshya Adhiniyam (BSA) 2023 §63(4) · IT Act §65B · DPDP 2023* — `112`, Childline `1098`, Cybercrime `1930`, NALSA `15100`.
  - **Australia (`AU`)**: *Evidence Act 1995 (Cth) §146 · eSafety Commissioner* — `000`, ACSC ReportCyber, Kids Helpline `1800 55 1800`.
  - **Canada (`CA`)**: *Canada Evidence Act §31.1–31.8 · PIPEDA* — `911`, Canadian Anti-Fraud Centre, Cybertip.ca.
  - **Malaysia (`MY`)**: *Evidence Act 1950 §90A · PDPA 2010* — `999`, NSRC Scam `997`, Talian Kasih `15999`.
  - **Japan (`JP`)**: *Code of Civil Procedure · Electronic Signatures Act · APPI* — `110`, `#9110`, `189`.
  - **United Arab Emirates (`AE`)**: *UAE Federal Decree-Law No. 46/2021 · Cybercrime Law 34/2021* — `999`, Dubai Police eCrime `901`, `116111`.
- **Worldwide Country Directory (`WORLD_COUNTRIES` + Regional Frameworks):**
  - Every other country in Asia-Pacific, Europe/EEA, Latin America, Africa, Middle East, Caribbean, and Oceania receives its own country name, ISO currency, IANA timezone, national emergency number, regional legal framework (*ASEAN Guidelines*, *Budapest Convention on Cybercrime*, *AU Malabo Convention*, *UNCITRAL Model Law on Electronic Commerce*, *ISO/IEC 27037:2012*), and global international reporting portals (*Child Helpline International*, *INHOPE/ICMEC*, *INTERPOL Cybercrime*, *econsumer.gov*).

---

## 3. Completed AI, Forensics & Fullstack Deliverables

### 3.1 Pillow ELA Heatmap + Editor EXIF + Resolution Profiling (`backend/app/agents/authenticity.py` & `artifact.py`)
- **Error Level Analysis (ELA):** Re-saves submitted images at 90% JPEG quality in memory (`Pillow` + `numpy`), computes pixel-wise residual stats (`max_diff`, `mean_diff`, `p95_diff`, `hotspot_ratio`), and generates a colorized PNG heatmap (`ela_heatmap_data_url`) paired with an explicit non-judgmental `caveat`.
- **Editor Signature Scan:** Inspects EXIF `Software` / `ProcessingSoftware` / `Artist`, PNG `tEXt`/`iTXt` chunks, and raw XMP headers for `Adobe Photoshop`, `Canva`, `GIMP`, `Snapseed`, `PicsArt`, `Figma`, `Lightroom`, `FakeChat`, etc.
- **Resolution & Aspect-Ratio Profiling:** Checks dimensions against standard device viewports and flags unusual cropping/aspect anomalies with innocent explanations.
- **Frontend (`police-console/app/components/EvidenceTile.tsx` & `cases/[id]/page.tsx`):** Renders toggleable ELA heatmaps, stats, editor tags, resolution badges, and caveats directly from API payloads.

### 3.2 `source_timezone` Ingestion & Timezone-Aware Contradictions (`timezone_utils.py`, `narrative.py`, `contradiction.py`)
- Both `seal/` (`/seal`, `/dispute`, `/certificate`) and `police-console/` (`/cases/[id]`) capture and submit the IANA `source_timezone`.
- Backend validates via `zoneinfo.ZoneInfo` (`tzdata`), normalizes all chat/CSV/email timestamps to canonical UTC `TIMESTAMPTZ`, and returns dual timestamps (`local` + `UTC`).
- `contradiction.py` tests common global UTC offsets (`-12h` to `+14h`, including `+5.5h`, `+8h`, `+9.5h`) to surface **`timezone_mismatch_candidate`** flags with lower severity instead of false high-severity alarms.
- Rendered in `ContradictionBoard.tsx` and `EscalationTimeline.tsx`.

### 3.3 Multi-Currency `TRACE` & 5 Impartial Contradiction Detectors (`currency.py`, `contradiction.py`, `narrative.py`)
- **Multi-Format Ingestion Parsers (`narrative.py`):**
  - WhatsApp `.txt` (iOS, Android, US, ISO dates)
  - Telegram Desktop JSON (`result.json`)
  - Discord JSON exports
  - Email `.eml` (headers + `DKIM-Signature` & `SPF` presence checks)
  - Payment / Bank / PayNow / Wise / UPI `.csv` exports
- **FX Normalization (`currency.py`):**
  - Extracts 30+ fiat & crypto currencies (`SGD`, `USD`, `EUR`, `GBP`, `INR`, `MYR`, `AUD`, `JPY`, `AED`, `USDT`, `BTC`, `ETH`, etc.) and fetches live daily ECB rates from **Frankfurter API (`api.frankfurter.app`)** with 24h caching and built-in offline fallback rates.
- **All 5 Impartial Contradiction Detectors (`contradiction.py`):**
  1. `device_activity_conflict` (timezone-normalized + timezone-mismatch candidate detection)
  2. `cross_party_sequence_diff` (side-by-side comparison detecting missing, inserted, or edited messages between Complainant and Respondent exports)
  3. `financial_claim_mismatch` (FX-normalized claims vs submitted payment/bank CSVs)
  4. `shared_artifact_across_sides` (byte-identical SHA-256 across opposing parties)
  5. `ai_semantic_contradiction` (PII-scrubbed LLM JSON comparison + deterministic heuristic fallback)

### 3.4 4-Module NLP (`GUARD`, `FAIR`, `TRACE`, `CIVIC`) & Global Code-Mixed Language Detection (`lang/detect.py`, `lang/drift.py`)
- **Unicode Script + Code-Mix Lexicon Detection:** English (`EN`), Singlish (`Singlish`), Mandarin Chinese (`ZH`), Malay (`MS`), Tamil / Tanglish (`TA`), Hindi / Hinglish (`HI`), Spanish (`ES`), and Arabic (`AR`).
- **4-Module Stage Taxonomies:** Dynamic stage prompts & schemas for `GUARD` (grooming), `FAIR` (coercion/harassment), `TRACE` (social engineering/payment fraud), and `CIVIC` (marketplace/rental breach).
- **Frontend Wiring:** Module filter pills, module badges, and code-mixed language tags wired in `police-console/app/dashboard/page.tsx`, `police-console/app/cases/page.tsx`, and `EscalationTimeline.tsx`.

### 3.5 Security, Privacy & Independent Verification
- **PII Redaction (`openrouter.py`):** Scrubs emails, phone numbers, NRIC/FIN, SSN, Aadhaar, and card numbers before calling external free-tier LLMs (OpenRouter / Groq).
- **RFC 3161 Trusted Timestamping (`tsa.py`) & Ed25519 Signed Bundles (`signing.py`):** Custody writes & proof bundles anchor via `freetsa.org/tsr` (with offline fallback) and sign canonical JSON proof bundles with Ed25519.
- **100% Offline Verification (`seal/app/verify/page.tsx`):** Judges, courts, or auditors can verify `.veritas-proof.json` bundles and evidence SHA-256 hashes offline via WebCrypto Ed25519.
- **Strict CORS (`main.py`) & Least-Privilege DB Role (`database.py`):** Removed `allow_origin_regex=".*"`; `veritas_app` has `REVOKE UPDATE, DELETE, TRUNCATE ON custody_log`.
- **Dual-Provider Free Email (`email.py`):** Supports Resend Free Tier HTTPS API primary + Gmail SMTP fallback.

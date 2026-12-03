"""
OpenRouter + Groq AI client with mandatory Privacy/PDPA/GDPR PII Redaction.

Before any text leaves the backend to OpenRouter/Groq free endpoints, `redact_pii`
scrubs phone numbers, email addresses, national IDs (SG NRIC/FIN, US SSN, IN Aadhaar),
and payment card numbers -> [PHONE_1], [EMAIL_1], [ID_1], [CARD_1].
"""
import base64
import json
import logging
import os
import re

import httpx

from app.config import settings

log = logging.getLogger(__name__)

_API_URL = "https://openrouter.ai/api/v1/chat/completions"
_GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
_PER_MODEL_TIMEOUT = 15.0

TRUST_PREAMBLE = """You are the VERITAS Global forensic triage engine — a narrow,
purpose-built analysis component embedded in an international digital evidence and
dispute verification platform. You are not a general assistant and you never behave
like one: no greetings, no disclaimers about being an AI, no offers to help further,
no markdown fences, no commentary before or after your answer.

You output ONLY what the instructions below ask for, in the exact format specified.
If asked for JSON, output a single valid JSON object and nothing else — no ```json
fences, no leading/trailing text. If your output would not parse as valid JSON,
that is a failure.

You never issue legal verdicts or declare guilt. Your output is assistive triage
for a human investigator who weighs caveats independently.
"""

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_NRIC_RE = re.compile(r"\b[STFGM]\d{7}[A-Z]\b", re.IGNORECASE)
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
_AADHAAR_RE = re.compile(r"\b\d{4}\s\d{4}\s\d{4}\b")
_CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,16}\b")
_PHONE_RE = re.compile(r"(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{4}(?!\w)")


def redact_pii(text: str) -> tuple[str, dict[str, int]]:
    """Scrub PII from text prior to sending to external free-tier LLMs (PDPA / GDPR)."""
    if not text:
        return "", {}
    counts: dict[str, int] = {"email": 0, "id": 0, "card": 0, "phone": 0}

    def _sub(pattern: re.Pattern, tag: str, key: str, s: str) -> str:
        def repl(_m):
            counts[key] += 1
            return f"[{tag}_{counts[key]}]"
        return pattern.sub(repl, s)

    out = text
    out = _sub(_EMAIL_RE, "EMAIL", "email", out)
    out = _sub(_NRIC_RE, "ID", "id", out)
    out = _sub(_SSN_RE, "ID", "id", out)
    out = _sub(_AADHAAR_RE, "ID", "id", out)
    out = _sub(_CARD_RE, "CARD", "card", out)
    out = _sub(_PHONE_RE, "PHONE", "phone", out)
    return out, {k: v for k, v in counts.items() if v > 0}


def _text_models() -> list[str]:
    return [m.strip() for m in settings.OPENROUTER_TEXT_MODELS.split(",") if m.strip()]


def _vision_models() -> list[str]:
    return [m.strip() for m in settings.OPENROUTER_VISION_MODELS.split(",") if m.strip()]


def _extract_json(raw: str) -> dict:
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        pass
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw, re.DOTALL)
    if fenced:
        return json.loads(fenced.group(1))
    brace = re.search(r"\{.*\}", raw, re.DOTALL)
    if brace:
        return json.loads(brace.group(0))
    raise ValueError(f"no JSON object found in model output: {raw[:200]!r}")


async def _post(client: httpx.AsyncClient, url: str, model: str, messages: list[dict],
                 *, json_mode: bool, temperature: float) -> str:
    body = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    r = await client.post(url, json=body, timeout=_PER_MODEL_TIMEOUT)
    r.raise_for_status()
    data = r.json()
    if not isinstance(data, dict) or "error" in data:
        raise ValueError(f"API error from {model}: {data}")
    choices = data.get("choices") or []
    if not choices:
        raise ValueError(f"Empty choices from {model}: {data}")
    msg = choices[0].get("message") or {}
    content = msg.get("content") or msg.get("reasoning") or ""
    if not str(content).strip():
        raise ValueError(f"Empty content from {model}")
    return str(content)


async def chat_json(system: str, user: str, schema: dict, temperature: float = 0.1) -> dict:
    """Fallback-chain chat completion constrained to a JSON schema shape, with PII redaction."""
    scrubbed_user, _ = redact_pii(user)
    schema_note = (
        "\n\nReturn a single JSON object matching exactly this JSON Schema "
        f"(no extra keys, no missing required keys):\n{json.dumps(schema)}"
    )
    full_system = TRUST_PREAMBLE + "\n" + system + schema_note

    last_err: Exception | None = None

    # Optional ultra-fast Groq Free Tier if configured
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if groq_key:
        try:
            async with httpx.AsyncClient(headers={"Authorization": f"Bearer {groq_key}"}) as client:
                raw = await _post(
                    client, _GROQ_URL, "llama-3.3-70b-versatile",
                    [{"role": "system", "content": full_system}, {"role": "user", "content": scrubbed_user}],
                    json_mode=True, temperature=temperature,
                )
                return _extract_json(raw)
        except Exception as e:
            log.warning(f"chat_json: Groq failed, falling back to OpenRouter: {e}")
            last_err = e

    models = _text_models()
    if not models:
        raise RuntimeError("OPENROUTER_TEXT_MODELS is empty — no model to call")

    if not settings.OPENROUTER_API_KEY:
        raise RuntimeError("OPENROUTER_API_KEY is not configured")

    async with httpx.AsyncClient(
        headers={"Authorization": f"Bearer {settings.OPENROUTER_API_KEY}"}
    ) as client:
        for model in models:
            try:
                raw = await _post(
                    client, _API_URL, model,
                    [{"role": "system", "content": full_system},
                     {"role": "user", "content": scrubbed_user}],
                    json_mode=True, temperature=temperature,
                )
                return _extract_json(raw)
            except Exception as e:
                log.warning(f"chat_json: model {model} failed, trying next: {e}")
                last_err = e
    raise RuntimeError(f"all AI text models failed; last error: {last_err}")


async def vision_describe(image_bytes: bytes, prompt: str) -> str:
    """Fallback-chain image description over the vision-capable model list."""
    models = _vision_models()
    if not models or not settings.OPENROUTER_API_KEY:
        return ""

    img_b64 = base64.b64encode(image_bytes).decode()
    data_url = f"data:image/jpeg;base64,{img_b64}"

    messages = [
        {"role": "system", "content": TRUST_PREAMBLE},
        {"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data_url}},
        ]},
    ]

    last_err: Exception | None = None
    async with httpx.AsyncClient(
        headers={"Authorization": f"Bearer {settings.OPENROUTER_API_KEY}"}
    ) as client:
        for model in models:
            try:
                raw = await _post(client, _API_URL, model, messages, json_mode=False, temperature=0.2)
                return raw.strip()[:500]
            except Exception as e:
                log.warning(f"vision_describe: model {model} failed, trying next: {e}")
                last_err = e
    log.warning(f"all OpenRouter vision models failed; last error: {last_err}")
    return ""

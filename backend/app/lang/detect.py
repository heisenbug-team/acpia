"""
Global Multi-Language & Code-Mixed NLP Detection.

Supports Unicode scripts (Latin, CJK/ZH, Tamil, Devanagari/Hindi, Arabic, Hangul,
Kana, Thai, Cyrillic) and ASEAN/Global code-mixed lexicons (Singlish, Malay/Manglish,
Tanglish, Hinglish, Spanish, English).
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum

TAMIL_BLOCK = re.compile(r"[\u0B80-\u0BFF]")
CJK_BLOCK = re.compile(r"[\u4E00-\u9FFF]")
DEVANAGARI_BLOCK = re.compile(r"[\u0900-\u097F]")
ARABIC_BLOCK = re.compile(r"[\u0600-\u06FF]")
HANGUL_BLOCK = re.compile(r"[\uAC00-\uD7AF]")
KANA_BLOCK = re.compile(r"[\u3040-\u30FF]")
THAI_BLOCK = re.compile(r"[\u0E00-\u0E7F]")

TANGLISH_LEXICON: frozenset[str] = frozenset("""
na la da di dhan than thaan illa ille illai iruku irukku irukka irukken
irukaa pannu panra panren panni pannitu sollu solli sonna sonnen sollala
enna epdi eppadi romba konjam seri sari vanakkam machan machi nee naan
avan ava avanga unga enga yaru enge epo eppo ipo ippo apram aprom appuram
vaa va po poi poitu varen vandhu vantha kuda koodu mattum mudiyala mudiyum
theriyum theriyala venum vendam adhu idhu ithu athu ennaku enaku unaku
kekala kekalai paaru paru paatha nalla kastam ivlo evlo sema pathi mari
maadhiri ozhunga summa yen edhuku ennamo aama amaam illainu nu nga ya
""".split())

SINGLISH_LEXICON: frozenset[str] = frozenset("""
lah leh lor meh sia walao wah anot paiseh chope kiasu kiasi alamak sian
shiok abuden liao hor bo makan tapau kena sabo jialat steady lah
pon tangkiu brosis waitah canla okla donno dun
""".split())

MALAY_LEXICON: frozenset[str] = frozenset("""
tak nak boleh macam jangan awak saya kita kami mereka kenapa bila mana
tolong duit sekarang sudah belum mahu pergi datang bagi tahu betul salah
bayar janji cepat tunggu rumah kerja
""".split())

HINGLISH_LEXICON: frozenset[str] = frozenset("""
hai kya nahi haan bhai yaar karo karna kar batao paisa paise abhi mat
chalo theek accha acha kuch kahan kaise kab kyun mera tera tum aap hum
bhej bhejo jaldi bol bolo suno dekho
""".split())

SPANISH_LEXICON: frozenset[str] = frozenset("""
hola gracias por favor que como donde cuando porque dinero pago enviar
cuenta ahora quiero necesito ayuda pero para con sin muy bien mal
""".split())

ENGLISH_COMMON: frozenset[str] = frozenset("""
the a an and or but if then is are was were be been being have has had
do does did will would can could should i you he she it we they me him
her us them my your his its our their this that these those to of in on
at for with from by about as not no yes ok okay please send money
transfer account time meet today tomorrow
""".split())


class Language(str, Enum):
    TAMIL = "ta"
    TANGLISH = "ta_latn"
    CHINESE = "zh"
    MALAY = "ms"
    SINGLISH = "en_sg"
    HINDI = "hi"
    HINGLISH = "hi_latn"
    SPANISH = "es"
    ARABIC = "ar"
    ENGLISH = "en"
    MIXED = "mixed"
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class LanguageProfile:
    language: Language
    tamil_script_ratio: float
    tanglish_ratio: float
    english_ratio: float
    token_count: int
    cjk_ratio: float = 0.0
    malay_ratio: float = 0.0
    singlish_ratio: float = 0.0
    hinglish_ratio: float = 0.0
    hindi_script_ratio: float = 0.0
    arabic_ratio: float = 0.0
    spanish_ratio: float = 0.0
    language_tags: tuple[str, ...] = ("EN",)

    @property
    def tamil_share(self) -> float:
        """Backward-compatible metric plus general non-English code-mix share."""
        return round(
            min(
                1.0,
                self.tamil_script_ratio
                + self.tanglish_ratio
                + self.cjk_ratio
                + self.malay_ratio
                + self.singlish_ratio
                + self.hinglish_ratio
                + self.hindi_script_ratio
                + self.arabic_ratio
                + self.spanish_ratio,
            ),
            4,
        )

    @property
    def code_mix_share(self) -> float:
        return self.tamil_share


def _tokenize(text: str) -> list[str]:
    # Split CJK/Kana characters individually so Chinese/Japanese tokens count accurately
    tokens = re.findall(
        r"[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F]|[\w\u0B80-\u0BFF\u0900-\u097F\u0600-\u06FF]+",
        text.lower(),
    )
    return tokens


def detect(text: str) -> LanguageProfile:
    tokens = _tokenize(text)
    if not tokens:
        return LanguageProfile(Language.UNKNOWN, 0.0, 0.0, 0.0, 0, language_tags=())

    n = len(tokens)
    tamil_script = sum(1 for t in tokens if TAMIL_BLOCK.search(t))
    cjk = sum(1 for t in tokens if CJK_BLOCK.search(t))
    hindi_script = sum(1 for t in tokens if DEVANAGARI_BLOCK.search(t))
    arabic = sum(1 for t in tokens if ARABIC_BLOCK.search(t))

    tanglish = sum(1 for t in tokens if t in TANGLISH_LEXICON)
    singlish = sum(1 for t in tokens if t in SINGLISH_LEXICON)
    malay = sum(1 for t in tokens if t in MALAY_LEXICON)
    hinglish = sum(1 for t in tokens if t in HINGLISH_LEXICON)
    spanish = sum(1 for t in tokens if t in SPANISH_LEXICON)
    english = sum(1 for t in tokens if t in ENGLISH_COMMON)

    ts = tamil_script / n
    cj = cjk / n
    hs = hindi_script / n
    ar = arabic / n
    tg = tanglish / n
    sg = singlish / n
    ms = malay / n
    hg = hinglish / n
    es = spanish / n
    en = english / n

    tags: list[str] = []
    if en >= 0.12 or (en > 0 and not (ts > 0.5 or cj > 0.5 or hs > 0.5 or ar > 0.5)):
        tags.append("EN")
    if sg >= 0.06:
        tags.append("Singlish")
    if cj >= 0.06:
        tags.append("ZH")
    if ms >= 0.08:
        tags.append("MS")
    if ts >= 0.06:
        tags.append("TA")
    if tg >= 0.08:
        tags.append("Tanglish")
    if hs >= 0.06:
        tags.append("HI")
    if hg >= 0.08:
        tags.append("Hinglish")
    if es >= 0.12:
        tags.append("ES")
    if ar >= 0.06:
        tags.append("AR")
    if not tags:
        tags.append("EN")

    non_en_groups = sum(1 for v in (ts + tg, cj, ms, sg, hs + hg, es, ar) if v >= 0.08)

    if ts > 0.5:
        lang = Language.TAMIL
    elif cj > 0.45:
        lang = Language.CHINESE
    elif hs > 0.45:
        lang = Language.HINDI
    elif ar > 0.45:
        lang = Language.ARABIC
    elif non_en_groups >= 2 or (non_en_groups >= 1 and en >= 0.18 and (ts + tg + cj + ms + sg + hg) >= 0.12):
        lang = Language.MIXED
    elif sg >= 0.10:
        lang = Language.SINGLISH
    elif ms >= 0.14:
        lang = Language.MALAY
    elif tg >= 0.14:
        lang = Language.TANGLISH
    elif hg >= 0.14:
        lang = Language.HINGLISH
    elif es >= 0.20:
        lang = Language.SPANISH
    elif en > 0.10:
        lang = Language.ENGLISH
    else:
        lang = Language.UNKNOWN

    return LanguageProfile(
        language=lang,
        tamil_script_ratio=round(ts, 4),
        tanglish_ratio=round(tg, 4),
        english_ratio=round(en, 4),
        token_count=n,
        cjk_ratio=round(cj, 4),
        malay_ratio=round(ms, 4),
        singlish_ratio=round(sg, 4),
        hinglish_ratio=round(hg, 4),
        hindi_script_ratio=round(hs, 4),
        arabic_ratio=round(ar, 4),
        spanish_ratio=round(es, 4),
        language_tags=tuple(dict.fromkeys(tags)),
    )

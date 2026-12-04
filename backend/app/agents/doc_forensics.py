"""PDF and Word (.docx/.doc) document forensics — 100% free local CPU.

Checks three forensic dimensions required for digital document evidence:
1. Metadata (author, creator/producer software, creation vs modification timestamps, XMP)
2. Edit history (PDF incremental %%EOF updates, ModDate > CreationDate, JavaScript/actions;
   DOCX revision count, editing time, RSID session count, tracked changes w:ins/w:del, comments)
3. Font anomalies (mixed font families, multiple subset prefixes for the same base font,
   inline font overrides, hidden text w:vanish)
"""
from __future__ import annotations

import io
import logging
import re
import zipfile
from datetime import datetime
from xml.etree import ElementTree as ET

log = logging.getLogger(__name__)

_SUSPICIOUS_DOC_TOOLS = (
    "canva",
    "ilovepdf",
    "smallpdf",
    "pdfescape",
    "sejda",
    "foxit",
    "nitro",
    "libreoffice",
    "gimp",
    "photoshop",
    "figma",
    "wps",
    "pdf24",
    "sodapdf",
)

_SUBSET_RE = re.compile(r"^([A-Z]{6})\+(.+)$")


def _parse_pdf_date(raw: str | None) -> datetime | None:
    if not raw:
        return None
    s = str(raw).strip()
    if s.startswith("D:"):
        s = s[2:]
    m = re.match(r"^(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?", s)
    if not m:
        return None
    try:
        vals = [int(x) if x else (1 if idx in (1, 2) else 0) for idx, x in enumerate(m.groups())]
        return datetime(vals[0], vals[1], vals[2], vals[3], vals[4], vals[5])
    except Exception:
        return None


def _collect_pdf_fonts(reader) -> list[dict]:
    """Walk page Font resources to inspect BaseFont names, subtypes, and subset prefixes."""
    seen: dict[tuple[str, str], dict] = {}
    for page_idx, page in enumerate(reader.pages[:30]):
        try:
            resources = page.get("/Resources")
            if resources is None:
                continue
            res_obj = resources.get_object() if hasattr(resources, "get_object") else resources
            fonts = res_obj.get("/Font") if isinstance(res_obj, dict) else None
            if fonts is None:
                continue
            fonts_obj = fonts.get_object() if hasattr(fonts, "get_object") else fonts
            if not isinstance(fonts_obj, dict):
                continue
            for _alias, fref in fonts_obj.items():
                fobj = fref.get_object() if hasattr(fref, "get_object") else fref
                if not isinstance(fobj, dict):
                    continue
                base = str(fobj.get("/BaseFont", "")).lstrip("/")
                subtype = str(fobj.get("/Subtype", "")).lstrip("/")
                encoding = str(fobj.get("/Encoding", "")).lstrip("/")
                if not base:
                    continue
                key = (base, subtype)
                if key not in seen:
                    seen[key] = {
                        "base_font": base,
                        "subtype": subtype,
                        "encoding": encoding or None,
                        "pages": [page_idx + 1],
                    }
                else:
                    if (page_idx + 1) not in seen[key]["pages"]:
                        seen[key]["pages"].append(page_idx + 1)
        except Exception:
            continue
    return list(seen.values())


def analyze_pdf_forensics(content: bytes) -> dict:
    """Analyze PDF metadata, incremental edit history, and font anomalies."""
    if not content:
        return {}

    from pypdf import PdfReader

    eof_count = len(re.findall(rb"%%EOF", content))
    incremental_updates = max(0, eof_count - 1)
    prev_trailers = len(re.findall(rb"/Prev\s+\d+", content))
    has_js = bool(re.search(rb"/(?:JavaScript|JS|OpenAction|AA)\b", content))

    metadata: dict = {}
    pages_count = 0
    encrypted = False
    fonts: list[dict] = []
    extracted_parts: list[str] = []

    try:
        reader = PdfReader(io.BytesIO(content), strict=False)
        encrypted = bool(reader.is_encrypted)
        if encrypted:
            try:
                reader.decrypt("")
            except Exception:
                pass
        pages_count = len(reader.pages)
        raw_meta = reader.metadata or {}
        for k in ("/Title", "/Author", "/Creator", "/Producer", "/CreationDate", "/ModDate", "/Subject"):
            val = raw_meta.get(k)
            if val is not None:
                metadata[k.lstrip("/").lower()] = str(val)[:200]

        # Extract XMP metadata snippet if present
        xmp_m = re.search(rb"<x:xmpmeta.*?</x:xmpmeta>", content, re.DOTALL)
        if xmp_m:
            xmp_text = xmp_m.group(0).decode("utf-8", errors="ignore")
            for tag, key in (
                (r"<xmp:CreatorTool>([^<]+)</xmp:CreatorTool>", "xmp_creator_tool"),
                (r"<pdf:Producer>([^<]+)</pdf:Producer>", "xmp_producer"),
                (r"<xmp:CreateDate>([^<]+)</xmp:CreateDate>", "xmp_create_date"),
                (r"<xmp:ModifyDate>([^<]+)</xmp:ModifyDate>", "xmp_modify_date"),
            ):
                mm = re.search(tag, xmp_text)
                if mm:
                    metadata[key] = mm.group(1).strip()[:160]

        fonts = _collect_pdf_fonts(reader)
        for p in reader.pages[:20]:
            try:
                txt = p.extract_text() or ""
                if txt.strip():
                    extracted_parts.append(txt)
            except Exception:
                continue
    except Exception as e:
        log.warning(f"PDF parse error: {e}")
        return {
            "format": "pdf",
            "parse_error": str(e)[:120],
            "metadata": metadata,
            "suspicious_tools": [],
            "edit_history": {
                "eof_markers": eof_count,
                "incremental_updates": incremental_updates,
                "prev_trailers": prev_trailers,
                "has_active_actions_or_js": has_js,
            },
            "fonts": {"anomalies": []},
            "extracted_text": "",
        }

    # Timestamp divergence check
    c_dt = _parse_pdf_date(metadata.get("creationdate"))
    m_dt = _parse_pdf_date(metadata.get("moddate"))
    mod_after_create_sec = None
    if c_dt and m_dt:
        mod_after_create_sec = int((m_dt - c_dt).total_seconds())

    # Producer / creator tool flags
    tool_str = " ".join(
        str(metadata.get(k, ""))
        for k in ("creator", "producer", "xmp_creator_tool", "xmp_producer")
    ).lower()
    suspicious_tools = [t for t in _SUSPICIOUS_DOC_TOOLS if t in tool_str]

    # Font anomaly detection:
    # 1. Multiple distinct subset prefixes for the same underlying font family (classic text-patch artifact)
    # 2. Many disparate font families on a short document
    subsets_by_family: dict[str, set[str]] = {}
    families: set[str] = set()
    for f in fonts:
        base = f["base_font"]
        m = _SUBSET_RE.match(base)
        if m:
            prefix, fam = m.group(1), m.group(2)
            subsets_by_family.setdefault(fam, set()).add(prefix)
            families.add(fam)
        else:
            families.add(base)

    duplicate_subset_fonts = [
        {"family": fam, "subsets": sorted(prefixes)}
        for fam, prefixes in subsets_by_family.items()
        if len(prefixes) > 1
    ]

    font_anomalies: list[str] = []
    if duplicate_subset_fonts:
        font_anomalies.append(
            "Multiple subset prefixes detected for the same font family: "
            + ", ".join(f"{d['family']} ({len(d['subsets'])} subsets)" for d in duplicate_subset_fonts)
        )
    if pages_count <= 3 and len(families) >= 5:
        font_anomalies.append(
            f"Unusually high font variety ({len(families)} distinct fonts across {pages_count} page(s))."
        )

    return {
        "format": "pdf",
        "pages": pages_count,
        "encrypted": encrypted,
        "metadata": metadata,
        "suspicious_tools": suspicious_tools,
        "edit_history": {
            "eof_markers": eof_count,
            "incremental_updates": incremental_updates,
            "prev_trailers": prev_trailers,
            "mod_after_create_seconds": mod_after_create_sec,
            "has_active_actions_or_js": has_js,
        },
        "fonts": {
            "total_entries": len(fonts),
            "distinct_families": sorted(families)[:25],
            "duplicate_subset_fonts": duplicate_subset_fonts,
            "anomalies": font_anomalies,
        },
        "extracted_text": "\n".join(extracted_parts)[:10000],
    }


def _xml_text(root: ET.Element | None, tag_suffix: str) -> str | None:
    if root is None:
        return None
    for el in root.iter():
        if el.tag.endswith(tag_suffix) and el.text:
            return el.text.strip()
    return None


def _safe_parse_xml(zf: zipfile.ZipFile, member_name: str, max_bytes: int = 5_000_000) -> ET.Element | None:
    """Safely read & parse OOXML XML with zip-bomb byte cap and DOCTYPE/ENTITY rejection."""
    chunks: list[bytes] = []
    total = 0
    with zf.open(member_name) as fp:
        while True:
            chunk = fp.read(65536)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise ValueError(f"XML member {member_name} exceeds safe size cap")
            chunks.append(chunk)
    raw = b"".join(chunks)
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError(f"Rejected XML DOCTYPE/ENTITY declaration in {member_name}")
    return ET.fromstring(raw)


def analyze_docx_forensics(content: bytes) -> dict:
    """Analyze OOXML (.docx) metadata, RSID edit history, tracked changes, and font anomalies."""
    if not content:
        return {}

    try:
        zf = zipfile.ZipFile(io.BytesIO(content))
    except zipfile.BadZipFile:
        # Check for legacy binary OLE2 .doc format
        if content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            ascii_strings = re.findall(rb"[A-Za-z0-9 .:/_-]{6,80}", content[:65536])
            decoded = " ".join(s.decode("ascii", errors="ignore") for s in ascii_strings).lower()
            tools = [t for t in _SUSPICIOUS_DOC_TOOLS if t in decoded]
            return {
                "format": "doc_legacy",
                "metadata": {"container": "OLE2 Compound Binary (.doc)"},
                "suspicious_tools": tools,
                "edit_history": {},
                "fonts": {"anomalies": []},
                "extracted_text": "",
            }
        return {"format": "docx", "parse_error": "Not a valid OOXML/DOCX archive."}

    names = set(zf.namelist())
    metadata: dict = {}

    if "docProps/core.xml" in names:
        try:
            core = _safe_parse_xml(zf, "docProps/core.xml")
            for suffix, key in (
                ("}creator", "creator"),
                ("}lastModifiedBy", "last_modified_by"),
                ("}created", "created"),
                ("}modified", "modified"),
                ("}revision", "revision"),
                ("}title", "title"),
            ):
                val = _xml_text(core, suffix)
                if val:
                    metadata[key] = val[:160]
        except Exception:
            pass

    if "docProps/app.xml" in names:
        try:
            app_xml = _safe_parse_xml(zf, "docProps/app.xml")
            for suffix, key in (
                ("}Application", "application"),
                ("}AppVersion", "app_version"),
                ("}TotalTime", "total_editing_minutes"),
                ("}Pages", "pages"),
                ("}Words", "words"),
            ):
                val = _xml_text(app_xml, suffix)
                if val:
                    metadata[key] = val[:120]
        except Exception:
            pass

    # Edit history: RSIDs, tracked insertions/deletions, comments
    rsids: set[str] = set()
    if "word/settings.xml" in names:
        try:
            settings_xml = _safe_parse_xml(zf, "word/settings.xml")
            for el in (settings_xml.iter() if settings_xml is not None else ()):
                if el.tag.endswith("}rsid"):
                    for v in el.attrib.values():
                        rsids.add(v)
        except Exception:
            pass

    comments_count = 0
    if "word/comments.xml" in names:
        try:
            cxml = _safe_parse_xml(zf, "word/comments.xml")
            comments_count = sum(1 for el in (cxml.iter() if cxml is not None else ()) if el.tag.endswith("}comment"))
        except Exception:
            pass

    declared_fonts: set[str] = set()
    if "word/fontTable.xml" in names:
        try:
            ft_xml = _safe_parse_xml(zf, "word/fontTable.xml")
            for el in (ft_xml.iter() if ft_xml is not None else ()):
                if el.tag.endswith("}font"):
                    for k, v in el.attrib.items():
                        if k.endswith("}name") or k == "name":
                            declared_fonts.add(v)
        except Exception:
            pass

    tracked_ins = 0
    tracked_del = 0
    hidden_runs = 0
    inline_fonts: set[str] = set()
    inline_font_overrides = 0
    extracted_parts: list[str] = []

    if "word/document.xml" in names:
        try:
            doc_xml = _safe_parse_xml(zf, "word/document.xml", max_bytes=10_000_000)
            for el in (doc_xml.iter() if doc_xml is not None else ()):
                for k, v in el.attrib.items():
                    if "rsid" in k.lower():
                        rsids.add(v)
                if el.tag.endswith("}ins"):
                    tracked_ins += 1
                elif el.tag.endswith("}del"):
                    tracked_del += 1
                elif el.tag.endswith("}vanish"):
                    hidden_runs += 1
                elif el.tag.endswith("}rFonts"):
                    inline_font_overrides += 1
                    for k, v in el.attrib.items():
                        if any(k.endswith(s) for s in ("}ascii", "}hAnsi", "}cs", "}eastAsia")):
                            inline_fonts.add(v)
                elif el.tag.endswith("}t") and el.text:
                    extracted_parts.append(el.text)
        except Exception:
            pass

    creator = (metadata.get("creator") or "").strip()
    modifier = (metadata.get("last_modified_by") or "").strip()
    creator_mismatch = bool(creator and modifier and creator.lower() != modifier.lower())

    rev_num = None
    try:
        if "revision" in metadata:
            rev_num = int(metadata["revision"])
    except ValueError:
        pass

    total_mins = None
    try:
        if "total_editing_minutes" in metadata:
            total_mins = int(metadata["total_editing_minutes"])
    except ValueError:
        pass

    font_anomalies: list[str] = []
    if len(inline_fonts) >= 5:
        font_anomalies.append(
            f"Document mixes {len(inline_fonts)} distinct inline font families ({', '.join(sorted(inline_fonts)[:6])})."
        )
    if hidden_runs > 0:
        font_anomalies.append(f"Contains {hidden_runs} hidden text run(s) marked w:vanish.")

    tool_str = str(metadata.get("application", "")).lower()
    suspicious_tools = [t for t in _SUSPICIOUS_DOC_TOOLS if t in tool_str]

    return {
        "format": "docx",
        "metadata": metadata,
        "suspicious_tools": suspicious_tools,
        "edit_history": {
            "revision": rev_num,
            "total_editing_minutes": total_mins,
            "creator_modifier_mismatch": creator_mismatch,
            "rsid_session_count": len(rsids),
            "tracked_insertions": tracked_ins,
            "tracked_deletions": tracked_del,
            "comments_count": comments_count,
        },
        "fonts": {
            "declared_fonts": sorted(declared_fonts)[:20],
            "inline_fonts": sorted(inline_fonts)[:20],
            "inline_font_overrides": inline_font_overrides,
            "hidden_text_runs": hidden_runs,
            "anomalies": font_anomalies,
        },
        "extracted_text": " ".join(extracted_parts)[:10000],
    }


def is_document_artifact(mime_type: str, filename: str) -> bool:
    m = (mime_type or "").lower()
    f = (filename or "").lower()
    return (
        m == "application/pdf"
        or f.endswith(".pdf")
        or m in (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/msword",
        )
        or f.endswith((".docx", ".doc"))
    )


def analyze_document_forensics(content: bytes, mime_type: str, filename: str) -> dict:
    m = (mime_type or "").lower()
    f = (filename or "").lower()
    if m == "application/pdf" or f.endswith(".pdf") or content[:5] == b"%PDF-":
        return analyze_pdf_forensics(content)
    return analyze_docx_forensics(content)

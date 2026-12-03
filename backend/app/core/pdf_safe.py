"""fpdf2's built-in core fonts (Helvetica, Courier) only cover Latin-1.
Global case titles, statutory subtitles, and statements can contain CJK,
Tamil, Devanagari, Arabic, or punctuation like em-dashes (—) that fall outside
Latin-1. Normalize common typography and degrade safely so PDF generation never 500s.
"""


def pdf_safe(text) -> str:
    if text is None:
        return ""
    s = str(text)
    for src, dst in (
        ("\u2014", "-"),  # em dash
        ("\u2013", "-"),  # en dash
        ("\u2022", "*"),  # bullet
        ("\u2192", "->"), # arrow
        ("\u2018", "'"),
        ("\u2019", "'"),
        ("\u201c", '"'),
        ("\u201d", '"'),
    ):
        s = s.replace(src, dst)
    return s.encode("latin-1", errors="replace").decode("latin-1")

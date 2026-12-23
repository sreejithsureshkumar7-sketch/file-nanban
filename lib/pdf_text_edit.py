#!/usr/bin/env python3
"""Proper PDF text replacement for File Nanban by CodeQor.

Reads JSON from stdin: {"pdf": "<base64>", "edits": [
  {"page": 0, "rect": [x0, y0, x1, y1], "newText": "...",
   "fontSize": 12, "color": [r, g, b], "fontName": "Times-Bold", "bold": true}
]}
Rect coordinates are PDF points with top-left origin (PyMuPDF style).
Old text is REMOVED with redaction (not covered), then new text is
inserted at the same place with the closest standard font.
Writes JSON to stdout: {"ok": true, "pdf": "<base64>"} or {"ok": false, "error": "..."}.
Everything happens in memory; no file is stored.
"""
import base64
import json
import sys


def pick_font(font_name, bold, italic):
    name = (font_name or "").lower()
    if bold is None:
        bold = "bold" in name or "black" in name or "semibold" in name
    if italic is None:
        italic = "italic" in name or "oblique" in name
    if any(k in name for k in ("times", "serif", "georgia", "garamond", "roman", "book")):
        return {(False, False): "tiro", (True, False): "tibo",
                (False, True): "tiit", (True, True): "tibi"}[(bold, italic)]
    if any(k in name for k in ("courier", "mono", "consolas", "code")):
        return {(False, False): "cour", (True, False): "cobo",
                (False, True): "coit", (True, True): "cobi"}[(bold, italic)]
    return {(False, False): "helv", (True, False): "hebo",
            (False, True): "heit", (True, True): "hebi"}[(bold, italic)]


def main():
    try:
        import pymupdf
    except ImportError:
        try:
            import fitz as pymupdf  # older name
        except ImportError:
            print(json.dumps({"ok": False, "error": "pymupdf-unavailable"}))
            return 2

    payload = json.load(sys.stdin)
    pdf_bytes = base64.b64decode(payload["pdf"])
    edits = payload.get("edits") or []
    if not edits:
        print(json.dumps({"ok": False, "error": "No edits given."}))
        return 1

    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")

    # Group edits by page; redact first, insert after (redaction would
    # otherwise delete the freshly inserted text if regions overlap).
    by_page = {}
    for edit in edits:
        by_page.setdefault(int(edit["page"]), []).append(edit)

    for page_no, page_edits in by_page.items():
        if page_no < 0 or page_no >= doc.page_count:
            print(json.dumps({"ok": False, "error": f"Page {page_no + 1} does not exist."}))
            return 1
        page = doc[page_no]
        for edit in page_edits:
            rect = pymupdf.Rect(*[float(v) for v in edit["rect"]])
            # Slight padding so glyph edges are fully removed.
            rect = pymupdf.Rect(rect.x0 - 1, rect.y0 - 1, rect.x1 + 1, rect.y1 + 1)
            page.add_redact_annot(rect)
        try:
            # Remove text; keep images/lines where possible.
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE,
                                  graphics=pymupdf.PDF_REDACT_LINEART_NONE)
        except Exception:
            page.apply_redactions()

        for edit in page_edits:
            new_text = str(edit.get("newText") or "")
            if not new_text.strip():
                continue  # pure deletion is a valid edit
            x0, y0, x1, y1 = [float(v) for v in edit["rect"]]
            font_size = float(edit.get("fontSize") or max(8.0, (y1 - y0) * 0.8))
            color = edit.get("color") or [0, 0, 0]
            color = tuple(max(0.0, min(1.0, float(c))) for c in color[:3])
            font = pick_font(edit.get("fontName"), edit.get("bold"), edit.get("italic"))
            # Insert in a box starting at the old position, wide enough for
            # longer replacement text (extends to page edge).
            box = pymupdf.Rect(x0, y0, max(x1, page.rect.width - 36), y0 + font_size * 3.2)
            rc = page.insert_textbox(box, new_text, fontsize=font_size,
                                     fontname=font, color=color)
            if rc < 0:
                # Text did not fit: shrink until it fits (min 6pt).
                size = font_size
                while rc < 0 and size > 6:
                    size -= 1
                    box = pymupdf.Rect(x0, y0, page.rect.width - 36, y0 + size * 4)
                    rc = page.insert_textbox(box, new_text, fontsize=size,
                                             fontname=font, color=color)

    out = doc.tobytes(garbage=4, deflate=True)
    doc.close()
    print(json.dumps({"ok": True, "pdf": base64.b64encode(out).decode()}))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # plain error, no stack to client
        print(json.dumps({"ok": False, "error": str(exc)[:300]}))
        sys.exit(1)

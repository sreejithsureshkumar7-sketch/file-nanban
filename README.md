# File Nanban by CodeQor

One full-stack app for every common file job — for students and everyone.
UI in English + தமிழ் (toggle). Files are processed **on the device**;
the server stores only accounts, saved projects and history. The single
exception is proper PDF text removal (see below), which processes in
server memory and deletes the data immediately.

## Tools (11)
1. **PPT Editor** — create/edit slides (title, bullets, notes, themes,
   add/duplicate/delete/reorder), export real `.pptx`, import `.pptx`
   (slide text becomes editable; complex design/pictures simplify to text).
2. **PDF Editor** — page thumbnails, rotate/delete/reorder/select,
   merge multiple PDFs, split selected pages, watermark + page numbers;
   **proper text replacement** (old text actually removed by redaction,
   new text inserted at the same place with closest font/size/colour —
   never a cover box); extract text per page (editable, OCR fallback for
   scanned pages) to DOCX/TXT/PDF/Document Editor.
3. **Document Editor** — rich text (bold/italic/underline, headings,
   lists, alignment, size, colour), word count, autosave on device,
   import `.docx`/`.txt`, export DOCX/PDF/TXT/HTML.
4. **All Converters** — PDF→DOCX/PPTX(text or page-image slides)/TXT/
   HTML/PNG/JPG · DOCX→PDF/PPTX/TXT/HTML/PNG · PPTX→PDF/DOCX/TXT/PNG/JPG ·
   TXT/MD→PDF/DOCX/PPTX/PNG · HTML→PDF/DOCX/TXT/PNG ·
   Image→PDF/DOCX/PPTX/TXT(OCR)/PNG/JPG/WebP/BMP ·
   XLSX/CSV→PDF/DOCX/TXT/JSON/HTML/CSV/XLSX · JSON→CSV/XLSX.
   Text-based conversions keep words, simplify layout — labelled in the UI.
5. **Image Text Editor** — OCR (English + Tamil, lazy-loaded, progress
   shown) to editable text (copy/TXT/DOCX/PDF/Document Editor); replace
   text **on the image** by rebuilding the background from surrounding
   pixels (inpainting blend, not a white box), sampled colour/size,
   bold/italic, multiple edits, undo, preview = final.
6. **Image to Document** — multiple images → PDF/DOCX/PPTX, page
   size/orientation, reorder.
7. **Document to Image** — type/import `.docx`/`.txt` → PNG pages,
   individual + ZIP.
8. **PDF to Image** — every page to PNG/JPG, quality scale, individual + ZIP.
9. **Image Editor** — crop, rotate/flip, resize, brightness/contrast/
   saturation/grayscale/sepia/blur, text overlay, PNG/JPG/WebP.
10. **Compressor** — image (quality, max width, target-KB), PDF
    (optimise re-save, or picture method clearly labelled), ZIP for many
    files; original vs compressed size + % saved always shown.
11. **Document Scanner** — camera (rear preferred) + photo fallback,
    multi-page, colour/grey/black-and-white cleanup, rotate/crop edges,
    reorder/delete, export PDF/images.

Plus: guest use for all tools; account (scrypt-hashed passwords, session
cookie) to save projects + history; admin stats for `ADMIN_EMAIL`;
PWA manifest + offline shell; Privacy/Terms/About-limits pages in
English + தமிழ்; light/dark themes designed separately.

## Honest limits
- Imported PPTX / text-based conversions simplify design to editable text.
- Proper PDF text edit uses the closest standard font when the original
  font is custom/embedded; graphics touching the removed text region may
  be removed in that small area. It needs PyMuPDF on the server; if
  unavailable the tool says so plainly and never falls back to covering.
- OCR accuracy depends on image clarity, light and font.
- Generated PDFs use a standard font (English). Tamil text is fully kept
  in DOCX/TXT/HTML/image exports.
- PDF "optimise" compression saves little on already-small text PDFs;
  the picture method saves more on scanned PDFs but text becomes picture.
- Camera needs permission + HTTPS (or localhost) and a real phone check.

## Run locally
```bash
npm install
python3 -m venv .venv && .venv/bin/pip install pymupdf   # proper PDF text edit
npm start          # http://127.0.0.1:3000
npm test           # API + Postgres(pg-mem) + generation + browser-logic tests
```
Without `DATABASE_URL` the app uses a local SQLite file (`data/`).
With `DATABASE_URL` (Neon Postgres) data survives host sleep/redeploy.
See `DEPLOY.md`. Design rationale: `DESIGN.md`. Checks: `REAL-WORLD-CHECK.md`.

## Stack
Vanilla Node http server (`server.js`), `lib/db.js` (SQLite/Postgres dual
adapter), `lib/auth.js` (scrypt + hashed session tokens),
`lib/pdf_text_edit.py` (PyMuPDF redaction helper, stdin/stdout, in-memory).
Browser libraries served locally from `node_modules` (no CDN): pdf-lib,
pdf.js, PptxGenJS, JSZip, Mammoth, SheetJS (xlsx), Tesseract.js with
local English+Tamil language data (`public/lang/`).

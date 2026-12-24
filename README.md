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

Plus: guest use for every on-device tool; a free account (scrypt-hashed
passwords, HttpOnly session cookie) saves projects + history and unlocks
proper PDF text edit (login + consent, so server processing cannot be
misused anonymously); admin stats for `ADMIN_EMAIL`;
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
npm test           # API/security + Postgres(pg-mem) + generation + browser-logic + design
```
Without `DATABASE_URL` the app uses a local SQLite file (`data/`, zero
setup). With `DATABASE_URL` (Neon Postgres) data survives host
sleep/redeploy. Schema creation on boot is additive only
(`CREATE TABLE/INDEX IF NOT EXISTS`), safe on the existing live database.
See `DEPLOY.md`. Design rationale: `DESIGN.md`. Checks: `REAL-WORLD-CHECK.md`.
Live: https://file-nanban-codeqor.onrender.com

## Environment variables (names only — values live in Render, never git)
| Name | Purpose |
|---|---|
| `PORT`, `HOST` | Listen address (Render sets `PORT`) |
| `DATABASE_URL` | Neon pooled Postgres string; empty = local SQLite |
| `ADMIN_EMAIL` | First account registered with this email becomes admin |
| `SESSION_DAYS` | Session cookie lifetime (default 30) |
| `COOKIE_SECURE` | `true` in production (HTTPS cookie) |
| `DB_PATH` | Optional local SQLite path |
| `PYTHON_BIN` | Optional Python with PyMuPDF (default `.venv/bin/python`) |

## Architecture (why this stack)
Vanilla Node 22 http — no framework — because the server surface is
small (auth, projects, history, admin, one PDF-edit endpoint, static
files) and every file tool runs in the browser; a framework would add
weight without adding capability. Structure a developer can maintain:

```
server.js                 thin bootstrap: config, DB, router, static, errors
lib/config.js             environment configuration (no secrets in code)
lib/routes/               health, auth, projects, history, admin, pdf-edit
lib/services/             auth (scrypt + session tokens), pdf-text-edit (PyMuPDF)
lib/models/db.js          SQLite/Postgres dual adapter, schema + indexes
lib/middleware/           auth guard, rate limit, security headers/CSP
lib/utils/                HTTP helpers, server-side validation
lib/static.js             app shell + vendor libraries from node_modules
lib/pdf_text_edit.py      PyMuPDF redaction helper (stdin/stdout, in-memory)
public/                   mobile-first PWA (English + தமிழ்), tools, SW
test/                     API/security, Postgres, generation, browser-logic, design
```

Database: `users` (unique email, role check), `sessions` (hashed token,
expiry), `projects` / `history` (per-user, indexed by `user_id`).
All SQL is parameterised. Passwords: scrypt + per-user salt, timing-safe
compare. Sessions: HttpOnly SameSite=Lax cookie, Secure in production,
only the token hash stored. Login/register and PDF-edit are rate-limited
per IP. Security headers + CSP on every response; camera allowed only
same-origin for the scanner.

## API routes
| Method | Route | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | – | `{ok, app, version, db, time}` |
| POST | `/api/auth/register` | – | 201; 400 validation; 409 duplicate email; 429 rate limit |
| POST | `/api/auth/login` | – | 200 + session cookie; 401 wrong credentials |
| POST | `/api/auth/logout` | cookie | clears session |
| GET | `/api/auth/me` | cookie | `{user}` or `{user: null}` |
| GET/POST | `/api/projects` | user | list (no data) / create 201; 413 over 2 MB |
| GET/PUT/DELETE | `/api/projects/:id` | owner | other user's project = 404 |
| GET/POST/DELETE | `/api/history` | user | list / add 201 / clear |
| GET | `/api/admin/stats` | admin | 403 for normal users |
| GET | `/api/tools/pdf-text-edit/status` | – | PyMuPDF availability |
| POST | `/api/tools/pdf-text-edit` | user + consent | 401 guest, 400 no consent/invalid, 413 too large, 429, 503 unavailable |

Every API response is JSON: success `{ok:true, ...}`, error
`{ok:false, error:"plain message"}` with a correct status code.

Browser libraries are served locally from `node_modules` (no CDN):
pdf-lib, pdf.js, PptxGenJS, JSZip, Mammoth, SheetJS (xlsx), Tesseract.js
with English+Tamil OCR data from npm packages (lazy-loaded).

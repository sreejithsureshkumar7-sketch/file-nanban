# File Nanban — Real-World Check

Date: 2026-12-23 (local build, before any publish/deploy).
Method note, honestly: no headless browser was available in this
environment, so checks combine (a) automated tests, (b) running the real
browser code in Node with DOM stubs, (c) live server + curl, (d) realistic
generated sample files, (e) OCR + PyMuPDF executed for real. A final phone
check by Sreejith is still required for camera/touch/install feel — not
claimed here.

## Automated tests — 27/27 pass (`npm test`)
- API (12): health, shell pages, every vendor library 200, register
  validation/duplicate, ADMIN_EMAIL→admin, login/me, projects
  save/load/update/delete + ownership isolation, history add/list/clear,
  admin guard, logout, PDF-text-edit status.
- Browser logic (7): the actual `public/*.js` converter code run in Node —
  TXT→DOCX/PDF/PPTX/HTML/PNG, DOCX→TXT/PDF round-trip, XLSX→JSON/CSV/
  HTML/DOCX/PDF + JSON→CSV, PPTX→TXT/DOCX/PDF, PDF→TXT/DOCX/PPTX/HTML,
  BMP magic bytes, inpaint gradient reconstruction (not a white box).
- Generation (6): pdf-lib `%PDF`, PptxGenJS `PK` + slide XML, xlsx
  write/read + CSV, JSZip DOCX structure, **proper PDF text edit
  acceptance** (below), endpoint validation.
- Postgres via pg-mem (2): health reports postgres; register + project +
  history round-trip on the Neon dialect.

## Proper PDF text edit — acceptance test (explicit)
Sample PDF generated with text "Hello OldName welcome to college".
Endpoint called with the exact rect of "OldName", new text "NewName".
Extracted text of the output: contains "Hello", "welcome", "NewName";
does **not** contain "OldName". Old text is removed by PyMuPDF redaction,
not covered. PASS. PyMuPDF verified locally in `.venv` (installed and
executed); Dockerfile installs it for deployment; if missing, the API
returns 503 with a plain message and the UI disables apply — no silent
cover-box fallback.

## Image text edit — blend proof
Inpaint test on a red→blue gradient with a black text block: after
replacement the centre is a mid blend, left stays redder than right
(gradient preserved), and it is not white. PASS (automated).
OCR executed for real with local language data on a generated text image:
English read exactly "File Nanban OCR Test / Madha College 2026";
English+Tamil worker also loads and reads. PASS.

## Realistic samples generated & used
- 5-page study-notes PDF (headings + body text) — extraction/conversion base.
- Phone-photo-sized JPG 4032×3024 (232 KB) — image tool/compressor input shape.
- Scanned-style document JPG (grey surround, white page) — scanner shape.
- CSV marks table + XLSX workbook — spreadsheet conversions verified above.
- DOCX with heading + paragraph — round-trip verified.
- PPTX with titled bullet slide — extraction verified.

## Live server checks (curl)
- `/api/health` 200 `{ok:true, db:"sqlite"}`; home + all 5 JS files,
  CSS, SW, manifest, icon: 200.
- All vendor libraries 200 with real sizes (pdf-lib 525 KB, pdf.js
  320 KB + worker 1.09 MB, PptxGenJS 478 KB, JSZip 98 KB, Mammoth
  405 KB, xlsx 882 KB, Tesseract 67 KB + worker 124 KB + core 3.94 MB,
  pdf.js standard font, eng/tam OCR data 1.98 MB / 1.33 MB).
  Libraries lazy-load per tool, so first paint stays light.
- `/api/tools/pdf-text-edit/status` → `{"available":true}` locally.
- Wrong file to text-edit endpoint → plain 400 error, file unchanged.
- Guest `/api/projects` → 401 "Please log in first." (tools still guest-usable).
- Missing file 404; path traversal attempt 404.
- Oversized project/history bodies capped (2.5 MB API, 2 MB project,
  20 MB PDF text edit) with plain error messages.

## Language / layout / states
- No romanized-Tamil (Tanglish) strings in UI (grep check); every screen
  carries English + தமிழ் pairs; toggle re-renders chrome + current tool.
- Mobile layout by construction + CSS audit: tool grid 2 cols on phone
  (3 ≥720px, 4 ≥1020px), bottom nav <820px, top nav ≥820px, 44px+
  targets, wrapping toolbars, `overflow-x` table wrapper, no fixed-width
  elements wider than viewport. (Visual phone confirmation still owed.)
- Offline: service worker caches shell + used libraries; API never
  cached; offline bar explains state.
- Dark theme tokens designed separately; WCAG AA ratios in DESIGN.md.
- Guest vs logged-in: tools open for guests; save/history prompt login
  with explanation; admin stats admin-only (403 tested).

## Fixes made during this check
1. PPTX import now reads via `arrayBuffer()` (works for File/Blob everywhere).
2. pdf.js worker/standard-font/cMap URLs set only on http(s), and the
   server now serves `standard_fonts/` + `cmaps/` for correct rendering.
3. Default slide theme changed to professional blue; UI gradient hero and
   purple chrome removed (see DESIGN.md colour system).
4. Mammoth browser build used in tests to match the served build.

## Still owed (cannot verify here)
- Sreejith phone check: camera scanner, touch drag-select on PDF/image,
  OCR on a real photo, PWA install, Tamil rendering on his phone.
- Live Neon + Render deploy (needs his approval + accounts).
- Very large files (100+ page PDF, 50 MB photo) on a low-end phone —
  tools cap scan images at 2200px and warn via progress, but real-device
  memory behaviour is unproven.

## Update 2026-12-24 — live + full-stack prompt audit
- LIVE at https://file-nanban-codeqor.onrender.com (Neon Postgres,
  health verified). Phone screenshot showed giant blue icons: root cause
  was stale cached CSS mixed with new HTML. Fixed at the root — sized
  inline SVGs, critical sidebar CSS, network-first service worker,
  versioned assets, no-cache HTML/CSS/JS. Cache is now v5.
- Backend refactored to routes/services/models/middleware/utils with a
  thin server.js; validation, status codes (400/401/403/404/405/409/
  413/429/503), security headers + CSP, separate rate-limit buckets,
  login+consent required for server PDF processing, DB indexes added
  (additive schema only, safe on the live database).
- Tests now 37/37 (`npm test`): + security headers, 404/405/traversal,
  validation, stored-XSS data handling, auth rate limit 429, PDF-edit
  guest 401 / no-consent rejection. Proper-edit acceptance still passes
  (old text removed, new text present).
- Still honestly pending: Sreejith's phone verdict on the design,
  camera scanner + OCR on a real photo, first ADMIN_EMAIL register.

# Deploy File Nanban by CodeQor (Neon + Render, free route)

LIVE since 2026-12-24: https://file-nanban-codeqor.onrender.com
(health verified, `db:"postgres"`). Pushes to `main` auto-deploy on
Render. The steps below are the original setup record + redeploy guide.
One difference: **Docker runtime** (the included `Dockerfile`) so PyMuPDF
is present for proper PDF text removal. On a plain Node runtime that one
tool reports "not available" honestly; everything else still works.

## Steps
1. **GitHub**: create a new public repo (e.g. `file-nanban`) and push this
   project (never commit `.env`, `data/`, `.venv/`, `node_modules/` —
   `.gitignore` already covers them).
2. **Neon**: create a NEW Neon project for File Nanban (do not reuse
   another app's database). Copy the **pooled** connection string.
3. **Render**: New → Blueprint → select the repo. `render.yaml` creates
   web service **file-nanban-codeqor** (Docker, free plan,
   health check `/api/health`).
4. In Render → Environment, set (only there, never in chat/GitHub):
   - `DATABASE_URL` = Neon pooled connection string
   - `ADMIN_EMAIL` = Sreejith's email (first register with it = admin)
5. Deploy, open `https://file-nanban-codeqor.onrender.com`, check
   `/api/health` shows `"db":"postgres"`.
6. Register with `ADMIN_EMAIL` first, confirm Admin statistics opens.
7. Phone check (only Sreejith can confirm): camera scanner permission,
   OCR on a real photo, PDF text tap-to-edit, install PWA, Tamil toggle,
   dark mode.

## Notes
- Free Render sleeps when idle; first open may take ~1 minute. Data is in
  Neon, so accounts/projects/history survive sleep and redeploys.
- Uploaded files are processed in the browser. Proper PDF text edit is
  the only server file processing: in memory, deleted immediately,
  20 MB limit, consent checkbox in the UI.
- OCR language data (English+Tamil) comes from npm packages
  (`@tesseract.js-data/eng`, `@tesseract.js-data/tam`), served at
  `/lang/*.traineddata.gz`, lazy-loaded only when OCR is first used.
- Proper PDF text edit requires login + consent checkbox; the PDF is
  processed in memory and never stored (20 MB limit, rate-limited).

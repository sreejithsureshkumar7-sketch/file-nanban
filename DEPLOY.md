# Deploy File Nanban by CodeQor (Neon + Render, free route)

Not deployed yet. Owner approval required; Sreejith deploys himself,
same route as OfferCheck / SevaiReady / Uyir Nanban / Padippu Nanban.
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
- OCR language data (English+Tamil, ~3.2 MB) ships in `public/lang/` and
  lazy-loads only when OCR is first used.

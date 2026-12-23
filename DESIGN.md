# File Nanban by CodeQor — Design Analysis & System

Built like a product a developer/designer would ship: analysed against how
real file tools work, one colour system with a reason for every colour, no
decorative "AI look". Patterns only were studied — no branding, assets or
copy from any existing product.

## 1. What real file tools teach (pattern analysis)

**iLovePDF / Smallpdf pattern — tool grid + dropzone.**
Users arrive with one job ("compress this PDF"), not to browse. The home
screen is therefore a grid of clearly named tools, each one tap from work.
Inside a tool the flow is always: **drop/choose file → options → process →
download**. File Nanban follows exactly this: 11 tool cards on home, every
tool opens with a large dropzone (tap-to-browse + drag-and-drop), options
are visible before processing, and the download button is the single
primary action. No tool needs more than 3 obvious steps.

**Adobe Acrobat pattern — editor toolbar + page rail.**
For editing (PDF pages, slides), professionals expect the document in the
centre, pages/slides as thumbnails on the side, and actions grouped above.
The PDF Editor shows a page-thumbnail grid with per-page actions
(move/rotate/delete/select) and tabs separating *Pages*, *Edit text
properly* and *Extract text* — three different jobs that must not be mixed.
The PPT Editor uses a slide rail + preview + editor panel.

**Google Docs / Drive pattern — documents you own.**
Saved work is a simple list (name, type, updated time, open/delete), the
editor has a familiar formatting toolbar, and autosave is stated in plain
words ("Autosaved on this device"). Projects and History follow this list
pattern; the Document Editor toolbar mirrors Docs order (B/I/U, headings,
lists, alignment, size, colour).

**Canva pattern — side controls, live preview.**
For visual tools (image editor, scanner, image text), controls sit beside
a live preview and every change is visible immediately. Sliders show their
value; the preview *is* the final image, so there is no surprise at
download.

### Information architecture
- **Home** = tool grid (the product). Account value (recent projects /
  activity) is below the grid, never blocking the tools.
- **Converters** is its own hub because "convert X to Y" is the most common
  real-world job: *I have a… → choose file → I want a… → convert*. Every
  pair is listed; text-based conversions are labelled before converting.
- **Bottom nav (phone):** Home, Convert, Projects, History, More — the five
  places a returning user goes. Desktop uses a top bar with the same items.
- Guest-first: every tool works without login. An account only adds saved
  projects + history. People will not register before seeing a tool work.

### User flow per tool (3 steps or fewer)
1. Choose/drop file(s) — validated immediately with a friendly error.
2. See options + preview; adjust.
3. One primary button → download, with sizes/result stated, and the tool
   stays ready to do another file.

## 2. Colour system (chosen like a professional)

One primary, a neutral grey scale, semantic colours, and **familiar
file-type category tints** — the colours users already associate with file
types from years of Office/PDF use. Category colour appears only as a small
icon chip tint, never as rainbow cards or gradients.

| Token | Light | Dark | Why |
|---|---|---|---|
| Primary | `#175CD3` (hover `#1849A9`) | `#1570EF` button (hover `#175CD3`) / `#84ADFF` links | Trustworthy product blue; primary actions only |
| Text | `#101828` | `#F2F4F7` | Near-black/near-white, not pure |
| Muted text | `#475467` | `#98A2B3` | Secondary labels, still AA |
| Background | `#F9FAFB` | `#0C111D` | Quiet neutral so documents stand out |
| Surface | `#FFFFFF` | `#161B26` | Cards/panels |
| Border | `#D0D5DD` | `#2E3648` | Structure via borders, not heavy shadows |
| Success | `#067647` | `#32D583` | "Smaller by X%", done states |
| Warning | `#B54708` | `#FDB022` | Consent/limit notices |
| Error | `#B42318` | `#F97066` | Failures, delete |
| PDF category | `#B42318` on `#FEF3F2` | `#FECDCA` on `#3A1D1A` | Familiar PDF red family |
| Document category | `#175CD3` on `#EFF8FF` | `#B2DDFF` on `#102A43` | Familiar Word blue family |
| PPT category | `#B54708` on `#FFFAEB` | `#FEDF89` on `#3A2A10` | Familiar PowerPoint orange family |
| Spreadsheet | `#067647` on `#ECFDF3` | `#A6F4C5` on `#0E2E22` | Familiar Excel green family |
| Image category | `#6941C6` on `#F4F3FF` | `#D9D6FE` on `#2A2145` | Restrained violet for media |
| Utility category | `#363F72` on `#EEF4FF` | `#C7D2FE` on `#1E2440` | Slate/indigo for scanner/compressor |

Slide themes inside the PPT editor are *content* choices for the user's
presentation (blue default, plus violet/teal/light/dark/rose/green) — they
are not the app's UI palette.

### WCAG AA contrast (computed, both themes)
All text pairs pass AA (4.5:1 or better):
- Light text on background 16.98:1, on surface 17.75:1
- Light muted on surface 7.69:1, on background 7.36:1
- White on primary button 5.99:1, hover 8.19:1
- Category icon pairs: PDF 6.05:1, Document 5.57:1, PPT 5.20:1,
  Spreadsheet 5.40:1, Image 6.02:1, Utility 9.01:1
- Error on white 6.57:1, Success on white 5.69:1
- Dark text on background 17.12:1, on surface 15.64:1
- Dark muted on surface 6.69:1, on background 7.32:1
- White on dark primary button 4.57:1, dark link on surface 7.71:1
- Dark category pairs 10.2–10.8:1

## 3. Anti "AI-look" rules applied
None of: purple/blue gradients, gradient blobs/glows, glassmorphism, emoji
icons, over-rounded corners everywhere, buzzword hero, fake stats or
testimonials, lorem ipsum, mixed icon styles, floating unaligned cards.
Instead:
- 4/8px spacing scale; one radius scale (8px controls, 12px cards).
- Subtle 1px borders over shadows (one soft shadow token).
- One SVG line-icon set, single 1.8 stroke width, round caps.
- Typography: Inter/system stack with "Noto Sans Tamil" fallback so Tamil
  renders properly; clear hierarchy (tool title, section, body, muted).
- Real labels in English + தமிழ் on every screen; numbers shown are real
  (page counts, file sizes, % saved) — nothing decorative.
- Dark mode designed with its own tokens, not inverted light mode.
- `prefers-reduced-motion` respected; focus-visible rings; 44px+ touch
  targets; grids collapse 4→3→2 columns so phones never scroll sideways.

## 4. UX states (every tool)
Empty state with one clear upload action; drag-and-drop + tap-to-browse;
file-type validation with friendly English/தமிழ் error; processing state
on the button (spinner + label) and progress bar for OCR/conversion;
success toast + result line with filename/size, tool ready for another
file; error recovery (message says what to do next, file unchanged);
disabled states until input is valid; offline bar + cached shell;
guest vs logged-in states stated plainly.

## 5. Honesty in the UI
Limits are written where the user decides, not hidden: text-based
conversions say layout simplifies; proper PDF text edit explains font
matching and the one-time server consent; OCR says accuracy depends on
clarity; compressor always shows before/after sizes even when the saving
is small or zero.

## 6. Tool screens
1. PPT Editor — slide rail (mini previews), editor (title, bullets one per
   line, notes), add/duplicate/delete/move, theme swatches, export .pptx,
   import .pptx (text extracted, design simplified — stated).
2. PDF Editor — tabs: Pages (thumbnails, rotate/delete/move/select,
   merge, split, watermark, page numbers), Edit text properly (tap text
   or drag region, old text removed by redaction, closest font), Extract
   text (per-page editable text, OCR fallback for scanned pages).
3. Document Editor — formatting toolbar, word count, autosave on device,
   import .docx/.txt, export DOCX/PDF/TXT/HTML.
4. All Converters — from/to picker covering PDF/DOCX/PPTX/TXT/HTML/
   Image/XLSX/CSV/JSON pairs, honest notes per pair.
5. Image Text Editor — OCR (English+Tamil) to editable text; replace text
   on the image with background reconstruction (inpainting), sampled
   colour/size, undo, preview = final.
6. Image to Document — multi-image, reorder, page size/orientation,
   PDF/DOCX/PPTX.
7. Document to Image — type/import, rendered PNG pages, single + ZIP.
8. PDF to Image — scale + PNG/JPG, previews, single + ZIP.
9. Image Editor — crop, rotate/flip, resize, colour sliders, text
   overlay, PNG/JPG/WebP.
10. Compressor — Image (quality/max width/target KB), PDF (optimise or
    picture method, labelled), ZIP; before/after + % saved always.
11. Document Scanner — camera (rear preferred) + photo fallback,
    multi-page tray, colour/grey/black-and-white cleanup, rotate/crop,
    reorder/delete, PDF/images export.

## 7. Developer-made audit (2026-12-23, second pass)

Re-audited against real file-tool products (iLovePDF/Smallpdf utility
pattern) after the owner set the standard: developer-made, not AI-made.
The first build was already close — verified clean: no gradients, glow,
glassmorphism, emoji icons, buzzword hero or fake stats anywhere in
`public/`; one SVG line-icon set (1.8 stroke); file-type colours only as
small icon-chip tints; flat surfaces with 1px borders and one soft
shadow token. Remaining AI-look / consistency items found and fixed:

1. **Old purple palette leftovers** (from before the blue system):
   image-text selection box `rgba(109,40,217,.15)`, PDF watermark in
   violet, document-editor default text colour and Document-to-Image
   body/page-number colours in purple-black/lavender-grey, slide-picture
   renders in lavender text, and a lavender PWA splash background.
   All now use the blue/neutral tokens (`#101828`, `#667085`, `#D1E9FF`,
   slate-grey watermark, `#F9FAFB` splash).
2. **Dark-mode AA breaks**: links/bottom-nav used the button blue on
   dark surfaces (3.77:1) and primary-button hover used the light link
   blue behind white text (2.23:1). Split into `--link` (dark `#84ADFF`,
   7.71:1 on surface) and `--primary-hover` (dark `#175CD3`, white text
   5.99:1). Focus rings now use `--link` in both themes.
3. **Second CTA colour**: an unused green `.btn-accent` (white on dark
   green was 1.91:1) removed — one primary action colour only; green
   stays semantic (success/privacy shield). Dead `.kbd-note`/`.error-box`
   CSS removed with it.
4. **Radius/spacing/type drift** vs the stated system: 9/10/14px radii,
   pill filter chips, 13/14/18px spacing and ~10 near-duplicate font
   sizes normalised to the documented scale — 8px controls / 12px cards
   (pills only for badges + progress bar), 4/8px spacing steps, type
   .75/.875/1/1.25rem with display clamps for titles. Duplicate
   patch-on-patch rules (`.hero`, tool-card icon/hover) consolidated.
5. **Touch target**: PDF/image thumbnail action buttons were 40px;
   now 44px minimum like every other control.
6. **Warning colour** was three different ambers (offline bar, `.warn`
   border, `--warn` token); now one `--warn-bg`/`--warn-text` pair
   (AA both themes: 5.20:1 light, 10.62:1 dark).

Guarded by `test/design.test.js` (no gradients/glow/emoji, no purple
leftovers, radius scale, 44px targets, dark tokens, 11 tool cards).
Slide themes remain user content choices, not UI palette. No tool,
feature, privacy behaviour or backend changed in this pass.

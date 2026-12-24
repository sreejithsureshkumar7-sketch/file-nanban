# File Nanban — Design

Owner's UI/UX prompt audit, 2026-12-24. He judged the first design
"not developer-made", a product redesign shipped, then he pasted his
full senior-designer prompt. This document is the audit of the current
UI against every step of that prompt, with the gaps fixed in the same
pass. Design/UX only: all 11 tools, converters, proper PDF/image text
edit, auth/projects/history/admin, English+தமிழ் and PWA unchanged.

Project: File Nanban by CodeQor — PPT/PDF/document editing, all file
conversions, image editing, compression, scanning, proper PDF/image
text editing, files on-device. Users: students and common people in
Tamil Nadu, mostly on phones. Mobile-first PWA, desktop sidebar.
UI language: English + Tamil (தமிழ்) only, no Tanglish.

## Step 1 — Real-world research (3 products, patterns taken)

- **iLovePDF** — home is a plain grouped list of tool names with
  one-line descriptions, search on top, no hero inside the tool;
  tool page = one big drop area, options, one red primary action,
  result/download panel. Taken: grouped tool list + search, dropzone
  first, single primary action, red used only for action/brand.
- **Smallpdf** — quiet neutral surfaces, one accent, format names
  carry the meaning (PDF/DOCX/PPTX labels), honest one-line limits,
  dense 13–14px type. Taken: neutral palette, file-type labels as
  meaning (not decoration), plain-language notes, medium weights.
- **Adobe Acrobat web** — slim grouped left rail with quiet active
  state, compact grey editor toolbar over a neutral grey canvas,
  account at the bottom of the rail. Taken: sidebar groups
  (Edit/Convert/Image/Scan), toolbar-over-canvas editors, account/
  projects/history pinned low. Google Drive informed list-row
  density and the mobile list + bottom-nav pattern.

Patterns copied, not logos or exact looks.

## Step 2 — Colour like a developer (theme-based, 60-30-10)

60% warm neutral background, 30% white/grey surfaces, 10% document
red + small file-type meaning labels. ONE primary (document red),
neutrals, semantic status only. File-type colours appear ONLY as a
small text label on tool rows (PDF/DOCX/PPTX) and a dot on converter
chips — never card fills, never rainbow rows.

| CSS variable | Light | Dark | Where / why |
|---|---|---|---|
| `--bg` | `#FAFAF9` | `#171717` | 60% page background; warm near-white / neutral charcoal (never blue-tinted) |
| `--surface` | `#FFFFFF` | `#1F1F1F` | 30% panels, lists, inputs |
| `--surface2` | `#F4F4F2` | `#262626` | Sidebar, toolbars, hover |
| `--text` | `#1A1A18` | `#F2F2F0` | Ink body text |
| `--muted` | `#5C5C57` | `#B8B8B2` | Descriptions (still AA, never light-grey-on-white) |
| `--border` | `#E3E3DE` | `#333330` | 1px dividers |
| `--accent` (primary) | `#B3261E` | `#C93A32` btn / `#F0938B` link | 10%: logo, primary buttons, active nav, focus — the PDF/document colour users already know |
| `--ft-pdf` | `#B3261E` | `#F0938B` | PDF label/dot only |
| `--ft-word` | `#185ABD` | `#8AB8F0` | Word/DOCX label/dot only (muted Office blue) |
| `--ft-ppt` | `#A63D00` | `#F2A65A` | PPT/PPTX label/dot only (muted Office orange) |
| `--ft-sheet` | `#0E6B38` | `#7BD88F` | Excel/XLSX/CSV dot only (muted Office green) |
| `--ok` / `--warn` / `--danger` | `#067647` / `#B54708` / `#B3261E` | `#32D583` / `#FDB022` / `#F97066` | Status only |

WCAG AA computed: light text 16.7–17.4:1, muted 6.3–6.7:1,
white-on-accent 6.5:1, file-type labels on white PDF 6.5 / Word 6.5 /
PPT 6.4 / Excel 6.6. Dark text 14.5–16.0:1, muted 8.2–9.0:1,
white-on-accent 5.1:1, links 7.9:1, file-type labels on surface
7.3–9.5:1. All body text ≥ 4.5:1, readable in sunlight.

## Step 3 — Design system

One font stack (system + "Noto Sans Tamil" fallback). Type scale
12 labels / 13 descriptions / 14 UI base / 15 tool names / 16 section
/ 20 page titles; weights 400/500/600 only. Spacing 4/8/12/16/24/32.
Radius: 8px cards/panels (`--radius`), 6px buttons/inputs/chips
(`--radius-s`), 4px only inside thumbs/labels. 1px borders, flat,
shadow only on the toast. Buttons: primary solid red, secondary
white/grey border, danger red text-button — all 44px tall
(`--tap`), same height everywhere. Icons: one inline SVG line set,
stroke 1.8, monochrome; never emoji. Components (sidebar, bottom
nav, tool row, card, dropzone, chip, field, notice, empty state,
toast) defined once in styles.css and reused; repeated inline
styles moved to classes (remaining inline styles are dynamic slide
theme colours = user content).

## Step 4 — Layout like a real product

Opens straight on All tools + search. One primary action per screen
(mobile: sticky above bottom nav). Grouped list/sidebar, no
colourful card grid. Real content only, no fake stats. States:
loading (spinner + text; busy buttons), empty (search no-results,
projects/history/home empty states with next action), error (toast +
inline form error on auth + retry panels on home/projects/history/
admin — previously those screens could sit on "Loading…" after a
failed request; fixed), success (toast + result panel + download).
Mobile-first audited at 360px: bottom nav, sidebar ≥1024px, tap
targets ≥44px everywhere (buttons, chips, inputs, nav rows, thumb
actions, swatches, back link, footer links; editor toolbar buttons
40px wide × 44px tall), no fixed content width over 328px, account
name truncates instead of overflowing the top bar, Tamil labels fit
(short Tamil words, wrapping rows, 13px descriptions).

## Step 5 — Banned list audit

No purple-blue gradients, gradient text, glow, glass, neon, emoji
icons, 3D cartoons, blobs, rainbow cards/buttons, pill-everything,
huge shadows, hero+3-cards+testimonials, or buzzwords
(Revolutionary/Seamless/Cutting-edge/Empower) — grepped clean and
guarded by tests.

## Step 6 — Build

CSS variables for colour/spacing/radius/tap size; no random inline
styles; every button wired (routes + handlers audited, no `href="#"`,
no placeholder pages); form labels in English+தமிழ் with validation
(required, email type, password ≥6 with hint + inline error);
focus-visible ring; aria-labels on icon-only buttons, aria-pressed
on converter chips, progressbar roles, alt/aria-hidden on icons.

## Step 7 — Self-check

- Real shipped product look? Yes: list + sidebar + dropzone utility,
  like iLovePDF/Acrobat; no template blocks remain.
- One primary + meaning labels only? Yes; no rainbow/gradient/glow/
  emoji (test-guarded).
- Main action obvious in 2 seconds? Home = search + tool list;
  tool page = dropzone + one primary button.
- Every button works, states present? Yes (see Step 4/6).
- Mobile 360px, Tamil fits, sunlight contrast? CSS-audited at
  360px, AA ratios above; no headless browser in this environment,
  so the owner's phone check is still the visual proof.

## Guardrails (test/design.test.js)

No gradients/glow/glass/emoji/buzzwords; no template blue or pastel
category tokens; no hero/tool-grid/card-grid classes; weights ≤600;
radius scale only; shadow only toast; sidebar groups + search + tool
list; all 11 routes; `--tap:44px` and 44px control heights;
file-type label tokens present and limited to labels/dots; no fixed
width >328px in CSS; manifest theme matches accent. Slide themes
and export-canvas colours are user content, excluded from palette
scans. Service-worker cache is versioned (v5, network-first shell) so phones update.

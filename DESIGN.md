# File Nanban — Design

Redesigned 2026-12-24 after the owner saw the live app and said it did
not look developer-designed. He was right: v1 used a generic template
system (Untitled-UI blue `#175CD3`, hero section, pastel category icon
chips, 2–4 column card grid, 700/800 weights, blue-tinted dark mode).
This version is a utilitarian product UI. Design-only change: all 11
tools, converters, proper PDF/image text edit, auth/projects/history/
admin, English+தமிழ் and PWA behaviour are unchanged.

## 1. What real file tools do (analysis)

Patterns observed in iLovePDF, Smallpdf, Adobe Acrobat web and Google
Drive — patterns only, no branding or assets copied:

- **No landing page.** The app opens on the tools. iLovePDF/Smallpdf
  home = a plain list of tool names with one-line descriptions;
  marketing copy lives on separate pages. A hero inside a tool app is
  a template tell.
- **Grouped navigation, always visible.** Acrobat web and Drive keep a
  slim left sidebar with grouped destinations; the current tool is
  highlighted with a quiet background + accent marker, not a filled
  pill. Account/history sit at the bottom of the rail.
- **Monochrome icons.** Real tools use one ink/grey line-icon set.
  Colour appears only where it carries meaning (status, primary
  action), never as pastel decoration behind every icon.
- **One accent, used sparingly.** Smallpdf red, Acrobat red: logo,
  primary action, active state, focus. Everything else is neutral
  grey. Rainbow category colours read as a template kit.
- **Tool page = dropzone first.** Big dashed drop area, accepted
  types stated, options in a plain panel, one obvious primary action,
  then a result panel with download. Editors put a compact grey
  toolbar over a neutral grey canvas (Acrobat/Docs), small icon
  buttons — not floating cards.
- **Dense, quiet type.** 13–14px UI text, medium weights, small grey
  uppercase section labels. Oversized titles and 800-weight labels
  are landing-page habits.
- **Mobile = list + bottom nav.** Rows (icon, name, one-line
  description, chevron) scan faster than a 2-column card grid and
  keep 11 tools reachable without marketing blocks in between.

## 2. Colour system

Chosen for a document tool, the way Acrobat/Smallpdf choose: document
red is the colour users already associate with PDF/files, and it is
the only saturated colour in the interface.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FAFAF9` | `#171717` | Page background (warm near-white / neutral charcoal, never blue-tinted) |
| `--surface` | `#FFFFFF` | `#1F1F1F` | Panels, list, inputs |
| `--surface2` | `#F4F4F2` | `#262626` | Sidebar, toolbar, hover fills |
| `--text` | `#1A1A18` | `#F2F2F0` | Ink text |
| `--muted` | `#5C5C57` | `#B8B8B2` | Descriptions, secondary text |
| `--border` | `#E3E3DE` | `#333330` | 1px dividers/borders |
| `--accent` | `#B3261E` | `#C93A32` (button) / `#F0938B` (links) | Logo, primary buttons, active nav, focus ring |
| `--ok` / `--warn` | `#067647` / `#B54708` | `#32D583` / `#FDB022` | Status only |

Rules: icons are monochrome ink/grey; no category colours; no
gradients, glow or glass; flat surfaces with 1px borders and 6px
radius; the only shadow in the app is on the toast (a floating
element). Generated content (slide themes, document heading colour,
canvas backgrounds in exports) is user content and is not part of the
UI palette.

### WCAG AA contrast (computed)

Light: text on bg 16.7:1, text on surface 17.4:1, muted on surface
6.7:1, muted on sidebar 6.3:1, white on accent button 6.5:1, accent
link on surface 6.5:1, ok 5.7:1, warn 5.4:1.
Dark: text on bg 16.0:1, text on surface 14.5:1, muted on bg 9.0:1,
muted on surface 8.2:1, white on accent button 5.1:1, link on bg
7.9:1, ok 8.5:1, warn 8.9:1, danger 5.9:1. All ≥ 4.5:1.

## 3. Typography & spacing

System font stack (`system-ui … "Noto Sans Tamil"` fallback so Tamil
renders in a proper Tamil face). Sizes: 12 (labels), 13 (descriptions,
secondary), 14 (UI base), 15 (tool names), 16 (brand/section),
20 (page titles). Weights 400/500/600 only — nothing heavier.
Spacing in 4/8px steps; radius 6px everywhere (4px inside thumbs/
toolbar buttons); borders 1px.

## 4. Layout

- **Desktop ≥1024px:** 232px sticky left sidebar (brand, All tools,
  grouped nav — Edit / Convert / Image / Scan — then Projects,
  History, Account pinned at the bottom), slim top bar with
  language/theme/login, main column max 960px.
- **Mobile:** compact top bar (brand, தமிழ்/English, theme, login),
  grouped tool **list** (monochrome icon, name, one-line description,
  chevron; small grey caps section headings), bottom nav
  (Tools / Convert / Scan / Projects / Account).
- **Home:** "All tools" title, one-line privacy note, search box
  filtering the list live, grouped sections, then recent
  projects/activity (or a plain account panel for guests). No hero,
  no marketing copy, no privacy banner.
- **Tool pages:** back link (breadcrumb), 20px title, one-line note,
  one-line privacy note, large dashed dropzone ("Drop file here or
  browse" + accepted types; no size limit is claimed because none is
  enforced — files are processed on-device), options in a plain
  bordered panel, file/thumbnail rows with remove actions, result
  panel with download. On mobile the row carrying the primary action
  sticks above the bottom nav.
- **Editors:** compact grey toolbar (36px icon buttons) over a white
  page / neutral grey canvas stage, like Acrobat/Docs.

## 5. Controls

Buttons 40px (36px small): primary solid accent, secondary white with
grey border, danger is a red text-button. Chips are neutral; the
active chip is ink-filled, not accent-filled. Inputs 40px, 6px
radius, accent focus ring. Touch targets ≥36px in toolbars, ≥40px
elsewhere, tool rows 56px. Dark mode is neutral charcoal with the
same red accent adjusted for AA. Reduced-motion is respected.

## 6. Icons

One inline SVG line set, single stroke width (1.8), monochrome
`currentColor`. No emoji anywhere in the UI.

## 7. Guardrails (enforced by test/design.test.js)

No gradients/glow/glass/emoji; no template blue (`#175CD3` family) or
pastel category tokens in UI code; no hero/tool-grid/card-grid
classes; weights ≤600 in CSS; radius only 6px/4px/999px/50%/0;
box-shadow only via the toast token; sidebar groups + search + tool
list present; all 11 tool routes present; manifest theme matches the
accent. Slide themes and export-canvas colours are user content and
are excluded from the palette scan.

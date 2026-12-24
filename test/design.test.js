'use strict';
/* Design scan: File Nanban must look like a real file-tool product
   (iLovePDF/Smallpdf/Acrobat-style utility), not a template/AI look.
   See DESIGN.md §7. Static checks over public/ only — slide themes
   and export-canvas colours are user content, not UI palette. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const pub = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');
const uiFiles = ['index.html', 'styles.css', 'app.js', 'lib-fn.js',
  'tools-editors.js', 'tools-convert.js', 'tools-hub.js', 'manifest.webmanifest'];

test('design: no gradients, glow, glass or emoji in the UI', () => {
  for (const f of uiFiles) {
    const s = read(f);
    assert.doesNotMatch(s, /linear-gradient|radial-gradient|conic-gradient/i, f);
    assert.doesNotMatch(s, /backdrop-filter|text-shadow|drop-shadow/i, f);
    // Pictographs/emoji (arrows & bullets in text are fine).
    assert.doesNotMatch(s, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u, f);
  }
  const css = read('styles.css');
  // Only the toast (floating element) may cast a shadow.
  for (const m of css.matchAll(/box-shadow:([^;}]+)/g)) {
    assert.ok(['var(--shadow)', 'inset 2px 0 0 var(--accent)'].includes(m[1].trim()),
      `unexpected shadow: ${m[1]}`);
  }
});

test('design: no template blue, pastel category chips or landing-page blocks', () => {
  const banned = ['#175cd3', '#1570ef', '#84adff', '#eff8ff', '#f4f3ff',
    '#6941c6', '#363f72', '--cat-', 'cat-pdf', 'cat-doc', 'cat-ppt',
    'cat-image', 'cat-tool', 'cat-convert', 'class="hero"', 'tool-grid',
    'tool-card', 'privacy-strip', '#6d28d9', '#7c3aed', '#8b5cf6'];
  for (const f of uiFiles) {
    const s = read(f).toLowerCase();
    for (const token of banned) assert.ok(!s.includes(token), `${f} still has ${token}`);
  }
  // One document-red accent; PWA theme/background match the tokens.
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.theme_color.toLowerCase(), '#b3261e');
  assert.equal(manifest.background_color.toLowerCase(), '#fafaf9');
  assert.match(read('index.html'), /name="theme-color" content="#B3261E"/);
});

test('design: quiet type (weights <=600), 8/6px radius scale, neutral dark mode', () => {
  const css = read('styles.css');
  assert.doesNotMatch(css, /font-weight:(700|800|900|bold)/);
  for (const f of uiFiles) {
    assert.doesNotMatch(read(f), /font-weight:(700|800|900)/, f);
  }
  for (const m of css.matchAll(/border-radius:([^;}]+)/g)) {
    for (const part of m[1].trim().split(/\s+/)) {
      assert.ok(['var(--radius)', 'var(--radius-s)', '4px', '999px', '50%', '0'].includes(part),
        `off-scale radius: ${m[1]}`);
    }
  }
  assert.match(css, /--radius:8px;--radius-s:6px/);
  // Dark mode is neutral charcoal, accent adjusted for AA — never blue.
  assert.match(css, /html\[data-theme="dark"\]\{[^}]*--bg:#171717/);
  assert.match(css, /html\[data-theme="dark"\]\{[^}]*--accent:#C93A32/);
  assert.match(css, /html\[data-theme="dark"\]\{[^}]*--link:#F0938B/);
  // Primary button is the accent; danger is a text-button.
  assert.match(css, /\.btn-primary\{background:var\(--accent\)/);
  assert.match(css, /\.btn-danger\{background:transparent;border-color:transparent/);
});

test('design: sidebar groups, search and grouped tool list; all 11 tools present', () => {
  const html = read('index.html');
  assert.match(html, /class="sidebar"/);
  for (const heading of ['Edit', 'Convert', 'Image', 'Scan']) {
    assert.ok(html.includes(`data-en="${heading}"`), `sidebar group ${heading}`);
  }
  const app = read('app.js');
  const routes = ['ppt', 'pdf', 'doc', 'convert', 'imgtext', 'img2doc',
    'doc2img', 'pdf2img', 'image', 'compress', 'scanner'];
  for (const r of routes) {
    assert.ok(app.includes(`['${r}',`), `tool ${r} in list`);
    assert.ok(html.includes(`data-nav="${r}"`), `tool ${r} in sidebar`);
  }
  assert.match(app, /id="toolSearch"/); // live tool search on home
  assert.match(app, /class="tool-list"/);
  assert.match(app, /class="tool-row"/);
  const lib = read('lib-fn.js');
  assert.match(lib, /stroke-width="1\.8"/); // single icon stroke width
  // Mobile sticky primary action bar above the bottom nav.
  assert.match(read('styles.css'), /\.btn-row:has\(> \.btn-primary\)\{position:sticky/);
});

test('design: owner prompt — 44px targets, file-type meaning colours, no buzzwords, 360px fit', () => {
  const css = read('styles.css');
  // One tap-target token, 44px minimum, used by every control family.
  assert.match(css, /--tap:44px/);
  for (const sel of ['.btn{', '.btn-small{', '.chip{', '.lang-btn,.icon-btn{',
    '.side-nav a{', '.back-link{', '.swatch{']) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    assert.match(css.slice(i, i + 260), /var\(--tap\)/, `${sel} must use --tap`);
  }
  assert.doesNotMatch(css, /min-height:(3[0-9]|40|42)px/);
  // File-type colours exist ONLY as meaning labels/dots.
  for (const token of ['--ft-pdf:#B3261E', '--ft-word:#185ABD',
    '--ft-ppt:#A63D00', '--ft-sheet:#0E6B38']) {
    assert.ok(css.includes(token), token);
  }
  assert.match(css, /\.ftag\{/);
  assert.match(css, /\.ft-dot\{/);
  assert.match(read('app.js'), /class="ftag /);
  assert.match(read('tools-hub.js'), /ft-dot/);
  // No file-type colour as a background fill anywhere.
  assert.doesNotMatch(css, /background:var\(--ft-/);
  // Banned buzzwords (owner prompt Step 5).
  for (const f of uiFiles) {
    assert.doesNotMatch(read(f),
      /revolutionary|seamless|cutting-edge|empower your/i, f);
  }
  // 360px phone: no fixed content width wider than 328px (360 - padding).
  for (const m of css.matchAll(/(?:^|[^-])width:(\d+)px/g)) {
    assert.ok(Number(m[1]) <= 328, `fixed width ${m[1]}px breaks 360px`);
  }
  for (const m of css.matchAll(/[;{]\s*min-width:(\d+)px/g)) {
    assert.ok(Number(m[1]) <= 328, `min-width ${m[1]}px breaks 360px`);
  }
  // Radius system: 8px cards, 6px controls.
  assert.match(css, /--radius:8px;--radius-s:6px/);
  // Error/empty states + inline form error present (Step 4).
  const app = read('app.js');
  for (const token of ['empty-state', 'homeRetry', 'projectRetry',
    'historyRetry', 'adminRetry', 'authError']) {
    assert.ok(app.includes(token), token);
  }
  // Icon-only buttons carry aria-labels; no dead placeholder links.
  for (const f of uiFiles) assert.ok(!read(f).includes('href="#"'), f);
  assert.match(read('tools-convert.js'), /aria-label="Move left"/);
  assert.match(read('tools-editors.js'), /aria-label="Bold"/);
});

test('no giant-icon regression: sized SVGs, critical sidebar CSS, network-first shell', () => {
  const html = read('index.html');
  const svgs = html.match(/<svg [^>]*>/g) || [];
  assert.ok(svgs.length >= 20, 'sidebar/bottom-nav icons present');
  for (const tag of svgs) assert.match(tag, /width="\d+" height="\d+"/, `icon has fixed size: ${tag}`);
  assert.match(html, /\.sidebar\{display:none\}/, 'critical CSS hides desktop sidebar on mobile');
  assert.match(html, /styles\.css\?v=\d+/, 'stylesheet is versioned');
  const sw = read('sw.js');
  assert.match(sw, /file-nanban-v5/, 'cache version bumped');
  assert.match(sw, /Network first/, 'shell is network-first, never stale-mixed');
});

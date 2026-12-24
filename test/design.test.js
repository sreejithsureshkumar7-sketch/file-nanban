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

test('design: quiet type (weights <=600), 6px radius scale, neutral dark mode', () => {
  const css = read('styles.css');
  assert.doesNotMatch(css, /font-weight:(700|800|900|bold)/);
  for (const f of uiFiles) {
    assert.doesNotMatch(read(f), /font-weight:(700|800|900)/, f);
  }
  for (const m of css.matchAll(/border-radius:([^;}]+)/g)) {
    for (const part of m[1].trim().split(/\s+/)) {
      assert.ok(['var(--radius)', '4px', '999px', '50%', '0'].includes(part),
        `off-scale radius: ${m[1]}`);
    }
  }
  assert.match(css, /--radius:6px/);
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

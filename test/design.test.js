'use strict';
/* Design scan: File Nanban must look like a real file-tool product
   (iLovePDF/Smallpdf-style utility), not AI-generated. See DESIGN.md §7.
   Static checks over public/ only — slide themes are user content
   choices and are intentionally not scanned for colour. */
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
  // Only the one soft shadow token may be used.
  for (const m of css.matchAll(/box-shadow:([^;}]+)/g)) {
    assert.equal(m[1].trim(), 'var(--shadow)');
  }
});

test('design: no leftover AI purple palette outside category/content colours', () => {
  const leftovers = ['#6d28d9', '#7c3aed', '#8b5cf6', '#ede9fe', '#f6f5fb',
    '#1c1930', '#8a84ad', '109,40,217', '0.42, 0.16, 0.85'];
  for (const f of uiFiles) {
    const s = read(f).toLowerCase();
    for (const hex of leftovers) assert.ok(!s.includes(hex), `${f} still has ${hex}`);
  }
  // PWA splash background matches the app background token.
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.background_color.toLowerCase(), '#f9fafb');
});

test('design: one radius scale, 44px targets, dark-mode link/hover tokens', () => {
  const css = read('styles.css');
  for (const m of css.matchAll(/border-radius:([^;}]+)/g)) {
    for (const part of m[1].trim().split(/\s+/)) {
      assert.ok(['var(--radius)', 'var(--radius-s)', '999px', '50%', '0'].includes(part),
        `off-scale radius: ${m[1]}`);
    }
  }
  assert.match(css, /\.thumb \.thumb-actions button\{min-width:44px;min-height:44px/);
  // Dark links use the light link token (AA), button hover stays dark
  // enough for white text — never the light link colour as a background.
  assert.match(css, /html\[data-theme="dark"\]\{[^}]*--link:#84ADFF/);
  assert.match(css, /html\[data-theme="dark"\]\{[^}]*--primary-hover:#175CD3/);
  assert.match(css, /\.btn-primary:hover\{background:var\(--primary-hover\)/);
  assert.doesNotMatch(css, /\.btn-accent/); // one primary only, no green CTA
});

test('design: all 11 tools still on the home grid, SVG line icons only', () => {
  const app = read('app.js');
  const routes = ['ppt', 'pdf', 'doc', 'convert', 'imgtext', 'img2doc',
    'doc2img', 'pdf2img', 'image', 'compress', 'scanner'];
  for (const r of routes) assert.ok(app.includes(`['${r}',`), `tool card ${r}`);
  const lib = read('lib-fn.js');
  assert.match(lib, /stroke-width="1\.8"/); // single icon stroke width
});

'use strict';
/* Runs the real browser code (lib-fn + tools-*.js) in Node with minimal
   DOM stubs, proving converter/generation paths produce valid files.
   Canvas is a pixel-array fake; text drawing is a no-op. */
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class FakeCtx {
  constructor(canvas) { this.canvas = canvas; }
  fillRect() {}
  drawImage() {}
  fillText() {}
  strokeText() {}
  save() {} restore() {} translate() {} rotate() {} scale() {}
  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let row = 0; row < h; row++) {
      const srcStart = ((y + row) * this.canvas.width + x) * 4;
      data.set(this.canvas.pixels.subarray(srcStart, srcStart + w * 4), row * w * 4);
    }
    return { data, width: w, height: h };
  }
  putImageData(img, x, y) {
    for (let row = 0; row < img.height; row++) {
      const dstStart = ((y + row) * this.canvas.width + x) * 4;
      this.canvas.pixels.set(img.data.subarray(row * img.width * 4, (row + 1) * img.width * 4), dstStart);
    }
  }
}
class FakeCanvas {
  constructor() { this._w = 300; this._h = 150; this.pixels = new Uint8ClampedArray(300 * 150 * 4); }
  set width(v) { this._w = v; this.pixels = new Uint8ClampedArray(this._w * this._h * 4); }
  get width() { return this._w; }
  set height(v) { this._h = v; this.pixels = new Uint8ClampedArray(this._w * this._h * 4); }
  get height() { return this._h; }
  getContext() { if (!this.ctx) this.ctx = new FakeCtx(this); return this.ctx; }
  toBlob(cb, type) { cb(new Blob([Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==', 'base64')], { type: type || 'image/jpeg' })); }
  toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; }
}

let FN;
before(() => {
  global.window = global;
  global.localStorage = { getItem: () => null, setItem: () => {} };
  global.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  global.document = {
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => {
      if (tag === 'canvas') return new FakeCanvas();
      if (tag === 'div') {
        return {
          set innerHTML(v) { this._html = v; },
          get innerHTML() { return this._html || ''; },
          get textContent() {
            return (this._html || '').replace(/<[^>]+>/g, '');
          },
        };
      }
      return { click() {}, remove() {}, style: {} };
    },
    head: { appendChild: (s) => { if (s.onload) s.onload(); } },
    body: { appendChild: () => {} },
  };
  global.Image = class { };
  global.FileReader = class { };
  global.location = { hash: '', protocol: 'file:' };
  // Real libraries as browser globals (same builds served to the browser).
  global.JSZip = require('jszip');
  global.PDFLib = require('pdf-lib');
  global.PptxGenJS = require('pptxgenjs');
  global.XLSX = require('xlsx');
  global.mammoth = require('mammoth/mammoth.browser.js');
  try { global.pdfjsLib = require('pdfjs-dist/build/pdf.js'); } catch { global.pdfjsLib = null; }

  for (const f of ['lib-fn.js', 'tools-editors.js', 'tools-convert.js', 'tools-hub.js']) {
    const code = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
    vm.runInThisContext(code, { filename: f });
  }
  FN = global.FN;
  assert.ok(FN && FN.convertFile, 'FN loaded');
});

function fakeFile(name, content, type = 'text/plain') {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
  return {
    name, type, size: buf.length,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
    text: async () => buf.toString('utf8'),
  };
}
async function blobHead(blob, n = 4) {
  return Buffer.from(await blob.arrayBuffer()).slice(0, n).toString('latin1');
}

test('browser code: TXT -> DOCX/PDF/PPTX/HTML/PNG produce valid files', async () => {
  const file = fakeFile('notes.txt', 'Exam Notes\n\nPhotosynthesis is important.\nSecond point here.');
  const docx = await FN.convertFile(file, 'txt', 'docx');
  assert.equal(await blobHead(docx.blob, 2), 'PK');
  const zip = await global.JSZip.loadAsync(await docx.blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Photosynthesis/);
  const pdf = await FN.convertFile(file, 'txt', 'pdf');
  assert.equal(await blobHead(pdf.blob), '%PDF');
  const pptx = await FN.convertFile(file, 'txt', 'pptx');
  assert.equal(await blobHead(pptx.blob, 2), 'PK');
  const html = await FN.convertFile(file, 'txt', 'html');
  assert.match(await html.blob.text(), /Photosynthesis/);
  const png = await FN.convertFile(file, 'txt', 'png');
  assert.ok(png.blob.size > 0);
});

test('browser code: DOCX -> TXT/PDF round-trip keeps text', async () => {
  const docxBlob = await FN.makeDocxBlob([
    { type: 'h1', text: 'Chapter One' },
    { type: 'p', text: 'Water boils at 100 degrees.' },
  ], 'Chapter');
  const file = fakeFile('chapter.docx', Buffer.from(await docxBlob.arrayBuffer()));
  const txt = await FN.convertFile(file, 'docx', 'txt');
  assert.match(await txt.blob.text(), /Water boils/);
  const pdf = await FN.convertFile(file, 'docx', 'pdf');
  assert.equal(await blobHead(pdf.blob), '%PDF');
});

test('browser code: XLSX/CSV -> JSON/CSV/XLSX/HTML/DOCX/PDF', async () => {
  const XLSX = global.XLSX;
  const ws = XLSX.utils.aoa_to_sheet([['Name', 'Mark'], ['Anbu', 90], ['Bala', 85]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Marks');
  const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  const file = fakeFile('marks.xlsx', xlsxBuf);
  const json = await FN.convertFile(file, 'sheet', 'json');
  const arr = JSON.parse(await json.blob.text());
  assert.equal(arr[0].Name, 'Anbu');
  assert.equal(Number(arr[0].Mark), 90);
  const csv = await FN.convertFile(file, 'sheet', 'csv');
  assert.match(await csv.blob.text(), /Anbu,90/);
  const html = await FN.convertFile(file, 'sheet', 'html');
  assert.match(await html.blob.text(), /<table>/);
  const docx = await FN.convertFile(file, 'sheet', 'docx');
  assert.equal(await blobHead(docx.blob, 2), 'PK');
  const pdf = await FN.convertFile(file, 'sheet', 'pdf');
  assert.equal(await blobHead(pdf.blob), '%PDF');
  const jsonFile = fakeFile('data.json', JSON.stringify([{ city: 'Chennai', temp: 34 }]));
  const backCsv = await FN.convertFile(jsonFile, 'json', 'csv');
  assert.match(await backCsv.blob.text(), /Chennai,34/);
});

test('browser code: PPTX slides -> TXT/DOCX/PDF/PNG', async () => {
  const pptxBlob = await FN.makePptxBlob([
    { title: 'Solar System', bullets: ['Eight planets', 'Sun is a star'] },
  ], 'blue', 'Science');
  const file = fakeFile('science.pptx', Buffer.from(await pptxBlob.arrayBuffer()));
  // extractPptxSlides needs DOMParser (browser); stub a tiny one for a:t/a:p.
  global.DOMParser = class {
    parseFromString(xml) {
      const paras = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((m) => ({
        getElementsByTagName: () => [...m[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)]
          .map((x) => ({ textContent: x[1] })),
      }));
      return { getElementsByTagName: (tag) => (tag === 'a:p' ? paras : []) };
    }
  };
  const txt = await FN.convertFile(file, 'pptx', 'txt');
  assert.match(await txt.blob.text(), /Solar System/);
  const docx = await FN.convertFile(file, 'pptx', 'docx');
  assert.equal(await blobHead(docx.blob, 2), 'PK');
  const pdf = await FN.convertFile(file, 'pptx', 'pdf');
  assert.equal(await blobHead(pdf.blob), '%PDF');
});

test('browser code: PDF -> TXT/DOCX/PPTX text extraction', async (t) => {
  if (!global.pdfjsLib) { t.skip('pdf.js node build unavailable'); return; }
  const pdfBlob = await FN.makeTextPdfBlob('Gravity pulls objects down.\nSecond line here.', 'Physics');
  const file = fakeFile('physics.pdf', Buffer.from(await pdfBlob.arrayBuffer()), 'application/pdf');
  const txt = await FN.convertFile(file, 'pdf', 'txt');
  assert.match(await txt.blob.text(), /Gravity/);
  const docx = await FN.convertFile(file, 'pdf', 'docx');
  assert.equal(await blobHead(docx.blob, 2), 'PK');
  const pptx = await FN.convertFile(file, 'pdf', 'pptx', { pdfPptxMode: 'text' });
  assert.equal(await blobHead(pptx.blob, 2), 'PK');
  const html = await FN.convertFile(file, 'pdf', 'html');
  assert.match(await html.blob.text(), /Gravity/);
});

test('browser code: BMP encoder writes BM magic', async () => {
  const canvas = FN.makeCanvas(4, 3);
  const blob = FN.canvasToBmpBlob(canvas);
  assert.equal(await blobHead(blob, 2), 'BM');
});

test('browser code: inpaint rebuilds background (no flat white box on gradient)', () => {
  const canvas = FN.makeCanvas(60, 30);
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, 60, 30);
  // Horizontal gradient background red->blue, black "text" block in middle.
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 60; x++) {
      const i = (y * 60 + x) * 4;
      img.data[i] = Math.round(255 * (1 - x / 59));
      img.data[i + 1] = 80;
      img.data[i + 2] = Math.round(255 * (x / 59));
      img.data[i + 3] = 255;
    }
  }
  for (let y = 10; y < 20; y++) {
    for (let x = 20; x < 40; x++) {
      const i = (y * 60 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  FN.inpaintRect(canvas, { x: 20, y: 10, w: 20, h: 10 });
  const after = ctx.getImageData(0, 0, 60, 30).data;
  const centre = (15 * 60 + 30) * 4;
  const left = (15 * 60 + 22) * 4;
  const right = (15 * 60 + 38) * 4;
  // Centre should be a blend (not black, not white), and left/right differ
  // following the gradient — proving reconstruction, not a flat box.
  assert.ok(after[centre] > 60 && after[centre] < 200, `centre R ${after[centre]}`);
  assert.ok(after[left] > after[right] + 30, `gradient kept L${after[left]} R${after[right]}`);
  assert.ok(!(after[centre] === 255 && after[centre + 2] === 255), 'not white box');
});

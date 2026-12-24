'use strict';
// File generation proof: the same libraries the browser uses must produce
// valid files (magic bytes), and proper PDF text edit must REMOVE old text.
process.env.ADMIN_EMAIL = 'admin@test.example';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { createServer } = require('../server');

let server; let base;
before(async () => {
  server = await createServer({ dbPath: ':memory:' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await server.db.close();
});

function pythonBin() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venv = path.join(__dirname, '..', '.venv', 'bin', 'python');
  return fs.existsSync(venv) ? venv : 'python3';
}
function pymupdfOk() {
  const r = spawnSync(pythonBin(), ['-c', 'import pymupdf'], { stdio: 'ignore' });
  return r.status === 0;
}

test('pdf-lib generates a valid PDF (%PDF magic)', async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  page.drawText('File Nanban test', { x: 56, y: 760, size: 16, font });
  const bytes = await pdf.save();
  assert.equal(Buffer.from(bytes.slice(0, 4)).toString(), '%PDF');
});

test('pptxgenjs generates a valid PPTX (PK zip magic + slide xml)', async () => {
  const PptxGenJS = require('pptxgenjs');
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  slide.addText('Hello slides', { x: 1, y: 1, fontSize: 32 });
  const buf = await pptx.write({ outputType: 'nodebuffer' });
  assert.equal(buf.slice(0, 2).toString(), 'PK');
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(buf);
  assert.ok(zip.file('ppt/slides/slide1.xml'), 'slide1.xml exists');
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(xml, /Hello slides/);
});

test('xlsx writes and reads back XLSX + CSV', () => {
  const XLSX = require('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([['Name', 'Mark'], ['Anbu', 90], ['Bala', 85]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const xlsxBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  assert.equal(xlsxBuf.slice(0, 2).toString(), 'PK');
  const back = XLSX.read(xlsxBuf, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(back.Sheets[back.SheetNames[0]], { header: 1 });
  assert.deepEqual(rows[1], ['Anbu', 90]);
  const csv = XLSX.write(wb, { bookType: 'csv', type: 'string' });
  assert.match(csv, /Anbu,90/);
});

test('jszip DOCX package structure is a valid zip with document.xml', async () => {
  const JSZip = require('jszip');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', '<w:document/>');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  assert.equal(buf.slice(0, 2).toString(), 'PK');
});

test('PROPER PDF TEXT EDIT: old text removed, new text present (acceptance)', async (t) => {
  if (!pymupdfOk()) {
    t.skip('PyMuPDF not available in this environment');
    return;
  }
  // 1. Generate a sample PDF with known text.
  const { PDFDocument, StandardFonts } = require('pdf-lib');
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  page.drawText('Hello OldName welcome to college', { x: 56, y: 760, size: 16, font });
  const sample = Buffer.from(await pdf.save());

  // 2. Find the exact rect of "OldName" with PyMuPDF (top-left origin).
  const findScript = `
import pymupdf, sys, json
doc = pymupdf.open(stream=open(sys.argv[1],'rb').read(), filetype='pdf')
rects = doc[0].search_for('OldName')
print(json.dumps([rects[0].x0, rects[0].y0, rects[0].x1, rects[0].y1]))
`;
  const tmpIn = path.join(require('node:os').tmpdir(), 'fn-sample.pdf');
  fs.writeFileSync(tmpIn, sample);
  const rect = JSON.parse(execFileSync(pythonBin(), ['-c', findScript, tmpIn]).toString());

  // 3. Call the real endpoint (login + consent required).
  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Edit Tester', email: 'edit@test.example', password: 'edit-pass-123' }),
  });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const res = await fetch(`${base}/api/tools/pdf-text-edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      consent: true,
      pdf: sample.toString('base64'),
      edits: [{ page: 0, rect, newText: 'NewName', fontSize: 16, color: [0, 0, 0], fontName: 'Helvetica' }],
    }),
  });
  const data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data));
  const edited = Buffer.from(data.pdf, 'base64');
  assert.equal(edited.slice(0, 4).toString(), '%PDF');

  // 4. Extract text from the output: old must be GONE, new must be present.
  const tmpOut = path.join(require('node:os').tmpdir(), 'fn-edited.pdf');
  fs.writeFileSync(tmpOut, edited);
  const extractScript = `
import pymupdf, sys
doc = pymupdf.open(sys.argv[1])
print(doc[0].get_text())
`;
  const text = execFileSync(pythonBin(), ['-c', extractScript, tmpOut]).toString();
  assert.ok(!text.includes('OldName'), `old text must be removed, got: ${text}`);
  assert.ok(text.includes('NewName'), `new text must be present, got: ${text}`);
  assert.ok(text.includes('Hello') && text.includes('welcome'), 'surrounding text kept');
  fs.unlinkSync(tmpIn); fs.unlinkSync(tmpOut);
});

test('pdf text edit endpoint requires login + consent, validates input', async () => {
  const guest = await fetch(`${base}/api/tools/pdf-text-edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ consent: true, pdf: '', edits: [] }),
  });
  assert.equal(guest.status, 401, 'guest cannot use server PDF processing');
  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Consent Tester', email: 'consent@test.example', password: 'consent-pass-123' }),
  });
  const cookie = reg.headers.get('set-cookie').split(';')[0];
  const noConsent = await fetch(`${base}/api/tools/pdf-text-edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ pdf: 'AAAA', edits: [{ page: 0, rect: [0, 0, 10, 10], newText: 'x' }] }),
  });
  assert.ok([400, 503].includes(noConsent.status), 'no consent is rejected');
  const badEdit = await fetch(`${base}/api/tools/pdf-text-edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ consent: true, pdf: 'AAAA', edits: [{ page: -1, rect: [0, 0], newText: 'x' }] }),
  });
  assert.ok([400, 503].includes(badEdit.status), 'invalid edit bounds are rejected');
});

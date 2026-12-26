'use strict';
// Proper PDF text edit routes. Login + explicit consent are required:
// this is the only tool that sends a file to the server, where it is
// processed in memory (PyMuPDF redaction) and never stored.
const { sendJson, readRawBody, HttpError } = require('../utils/http');
const { validatePdfEdit } = require('../utils/validation');
const { requireUser } = require('../middleware/auth');

async function status(ctx) {
  sendJson(ctx.res, 200, { ok: true, available: await ctx.pdfEdit.checkAvailable() });
}

// Free server (512 MB): only a few PDFs can be processed at the same
// time. Extra requests wait in a short queue instead of failing or
// running out of memory; a full queue gets a clear message.
const MAX_CONCURRENT = 2;
const MAX_QUEUE = 4;
let activeEdits = 0;
const editQueue = [];
function acquireEditSlot() {
  if (activeEdits < MAX_CONCURRENT) { activeEdits += 1; return Promise.resolve(0); }
  if (editQueue.length >= MAX_QUEUE) return null; // queue full
  const position = editQueue.length + 1;
  return new Promise((resolve) => editQueue.push(() => resolve(position)));
}
function releaseEditSlot() {
  const next = editQueue.shift();
  if (next) next(); // hand the slot to the next waiting request
  else activeEdits -= 1;
}

async function edit(ctx) {
  const user = await requireUser(ctx); // 401 for guests — no anonymous server processing
  // Per-account limit first (college WiFi shares one IP), IP as backstop.
  if (ctx.limiters.pdfEdit(`user:${user.id}`)
      || ctx.limiters.pdfEditIp(ctx.req.socket.remoteAddress)) {
    throw new HttpError(429,
      'PDF text edit limit reached for now (30 edits in 15 minutes). ' +
      'Please wait a few minutes and try again. Your file was not changed.');
  }
  if (!(await ctx.pdfEdit.checkAvailable())) {
    throw new HttpError(503,
      'Proper PDF text editing is not available on this server right now (PyMuPDF missing). Your file was not changed. Please try again later or ask the admin to enable it.');
  }
  const raw = await readRawBody(ctx.req, ctx.config.maxPdfEditBodyBytes,
    'PDF is too large for text editing (20 MB limit).');
  let body;
  try { body = JSON.parse(raw); }
  catch { throw new HttpError(400, 'Invalid request.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Invalid request.');
  }
  const { pdf, edits } = validatePdfEdit(body);
  const slot = acquireEditSlot();
  if (!slot) {
    throw new HttpError(429,
      'PDF text edit queue is full right now — other users are editing. ' +
      'Please wait 1-2 minutes and try again. Your file was not changed.');
  }
  let result;
  try {
    await slot; // waits here while the queue ahead clears
    result = await ctx.pdfEdit.run({ pdf, edits });
  } finally {
    releaseEditSlot();
  }
  if (!result.ok) {
    if (result.error === 'pymupdf-unavailable') {
      ctx.pdfEdit.markUnavailable();
      throw new HttpError(503,
        'Proper PDF text editing is not available on this server right now. Your file was not changed.');
    }
    throw new HttpError(400, `Could not edit that PDF: ${result.error}`);
  }
  sendJson(ctx.res, 200, { ok: true, pdf: result.pdf });
}

module.exports = [
  { method: 'GET', path: '/api/tools/pdf-text-edit/status', handler: status },
  { method: 'POST', path: '/api/tools/pdf-text-edit', handler: edit },
];

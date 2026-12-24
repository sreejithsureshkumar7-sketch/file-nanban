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

async function edit(ctx) {
  await requireUser(ctx); // 401 for guests — no anonymous server processing
  if (ctx.limiters.pdfEdit(ctx.req.socket.remoteAddress)) {
    throw new HttpError(429, 'Too many tries. Please wait and try again.');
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
  const result = await ctx.pdfEdit.run({ pdf, edits });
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

'use strict';
// HTTP helpers: one consistent JSON shape for every API response.
// Success: { ok: true, ... }   Error: { ok: false, error: "plain message" }

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { ok: false, error: message });
}

function readRawBody(req, limitBytes, tooLargeMessage) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new HttpError(413, tooLargeMessage));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJsonBody(req, limitBytes) {
  const raw = await readRawBody(req, limitBytes, 'Request is too large.');
  if (!raw) return {};
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw new HttpError(400, 'Invalid JSON body.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }
  return parsed;
}

module.exports = { HttpError, sendJson, sendError, readRawBody, readJsonBody };

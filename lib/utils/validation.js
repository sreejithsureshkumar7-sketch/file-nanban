'use strict';
// Server-side validation for every API input — never trust the frontend.
// Each validator returns { value } or throws HttpError(400/413, message).
const { HttpError } = require('./http');
const { PROJECT_KINDS } = require('../models/db');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PROJECT_DATA = 2 * 1024 * 1024;

function bad(message) { throw new HttpError(400, message); }

function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    bad('Please enter a valid email address.');
  }
  return email;
}

function validateRegister(body) {
  const name = String(body.name || '').trim();
  if (!name) bad('Please enter your name.');
  if (name.length > 80) bad('Name is too long (80 characters maximum).');
  const email = cleanEmail(body.email);
  const password = String(body.password || '');
  if (password.length < 6) bad('Password must be at least 6 characters.');
  if (password.length > 200) bad('Password is too long (200 characters maximum).');
  return { name, email, password };
}

function validateLogin(body) {
  const email = cleanEmail(body.email);
  const password = String(body.password || '');
  if (!password) bad('Please enter your password.');
  if (password.length > 200) bad('Password is too long (200 characters maximum).');
  return { email, password };
}

function validateProject(body) {
  const kind = String(body.kind || '');
  if (!PROJECT_KINDS.includes(kind)) bad('Project kind is not valid.');
  const title = String(body.title || '').trim();
  if (!title) bad('Give the project a title.');
  if (title.length > 200) bad('Project title is too long (200 characters maximum).');
  if (body.data === undefined || body.data === null) bad('Project data is missing.');
  const data = typeof body.data === 'string' ? body.data : JSON.stringify(body.data);
  if (data.length > MAX_PROJECT_DATA) {
    throw new HttpError(413,
      'Project is too large to save (2 MB limit). Files themselves are not saved on the server.');
  }
  return { kind, title, data };
}

function validateHistory(body) {
  const tool = String(body.tool || '').trim();
  const action = String(body.action || '').trim();
  if (!tool || !action) bad('History needs a tool and an action.');
  if (tool.length > 60) bad('History tool name is too long.');
  if (action.length > 120) bad('History action is too long.');
  return { tool, action, detail: String(body.detail || '').slice(0, 300) };
}

// Proper PDF text edit payload: base64 PDF + bounded edit list + consent.
// The file is processed in memory and never stored (see services/pdf-text-edit).
function validatePdfEdit(body) {
  if (body.consent !== true) {
    bad('Please tick the consent box first. This tool sends the PDF to the server, processes it in memory, and deletes it immediately.');
  }
  if (typeof body.pdf !== 'string' || !body.pdf) bad('Send the PDF and at least one text edit.');
  // ~20 MB PDF as base64; the raw-body limit is enforced before this too.
  if (body.pdf.length > 28 * 1024 * 1024) {
    throw new HttpError(413, 'PDF is too large for text editing (20 MB limit).');
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(body.pdf.slice(0, 4096))) bad('PDF data is not valid.');
  if (!Array.isArray(body.edits) || !body.edits.length) {
    bad('Send the PDF and at least one text edit.');
  }
  if (body.edits.length > 200) bad('Too many edits in one go (200 limit).');
  const edits = body.edits.map((edit, i) => {
    if (!edit || typeof edit !== 'object') bad(`Edit ${i + 1} is not valid.`);
    const page = Number(edit.page);
    if (!Number.isInteger(page) || page < 0 || page > 5000) bad(`Edit ${i + 1}: page is not valid.`);
    const rect = Array.isArray(edit.rect) ? edit.rect.map(Number) : [];
    if (rect.length !== 4 || rect.some((v) => !Number.isFinite(v) || Math.abs(v) > 10000)) {
      bad(`Edit ${i + 1}: text position is not valid.`);
    }
    const newText = String(edit.newText ?? '');
    if (newText.length > 2000) bad(`Edit ${i + 1}: new text is too long.`);
    const fontSize = edit.fontSize === undefined ? undefined : Number(edit.fontSize);
    if (fontSize !== undefined && (!Number.isFinite(fontSize) || fontSize < 4 || fontSize > 200)) {
      bad(`Edit ${i + 1}: font size is not valid.`);
    }
    const color = Array.isArray(edit.color)
      ? edit.color.slice(0, 3).map((c) => Math.max(0, Math.min(1, Number(c) || 0)))
      : undefined;
    return {
      page, rect, newText, fontSize, color,
      fontName: edit.fontName ? String(edit.fontName).slice(0, 80) : undefined,
      bold: edit.bold === true ? true : edit.bold === false ? false : undefined,
      italic: edit.italic === true ? true : edit.italic === false ? false : undefined,
    };
  });
  return { pdf: body.pdf, edits };
}

module.exports = {
  validateRegister, validateLogin, validateProject, validateHistory, validatePdfEdit,
};
